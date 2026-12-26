"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Message = { id: string; role: string; body: string; createdAt: number };
export type ThreadSummary = {
  id: string; title: string; category: string; name: string | null;
  status: string; createdAt: number; updatedAt: number; version: number;
  assigned: boolean; assignedToMe: boolean; isOwn: boolean;
  lastMessage: Message | null;
};
export type ThreadDetail = ThreadSummary & { messages: Message[] };
type ListPage = { threads: ThreadSummary[]; nextCursor: string | null; error?: string };
type DetailPage = { thread: ThreadSummary; messages: Message[]; nextCursor: string | null; error?: string };
type ListState = { key: string; threads: ThreadSummary[]; nextCursor: string | null; pages: number };
type DetailState = { key: string; thread: ThreadDetail; nextCursor: string | null };
type Options = { signedIn: boolean; enabled: boolean; inbox: boolean; filter: string; search: string; selected: string | null; reload: number };
class CareResponseError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function messagesInOrder(messages: Message[]) {
  return [...new Map(messages.map(message => [message.id, message])).values()]
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

async function readResponse<T extends { error?: string }>(response: Response): Promise<T> {
  const data = await response.json() as T;
  if (!response.ok) throw new CareResponseError(data.error || "We couldn't load this conversation. Please try again.", response.status);
  return data;
}

/** Every response is scoped to its inbox/query/thread, including background polls. */
export function useCareData({ signedIn, enabled, inbox, filter, search, selected, reload }: Options) {
  const listKey = JSON.stringify([inbox, filter, search]);
  const detailKey = JSON.stringify([inbox, selected]);
  const active = useRef({ listKey, detailKey, enabled });
  active.current = { listKey, detailKey, enabled };
  const [list, setList] = useState<ListState | null>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const listRef = useRef(list); listRef.current = list;
  const detailRef = useRef(detail); detailRef.current = detail;
  const listRequest = useRef<{ controller: AbortController; generation: number } | null>(null);
  const detailRequest = useRef<{ controller: AbortController; generation: number } | null>(null);
  const generation = useRef(0);
  const [listLoading, setListLoading] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState<string | null>(null);
  const [olderLoading, setOlderLoading] = useState<string | null>(null);
  const [listError, setListError] = useState<{ key: string; message: string } | null>(null);
  const [detailError, setDetailError] = useState<{ key: string; message: string } | null>(null);

  const refreshList = useCallback(async (background = false, append = false) => {
    if (!signedIn || !enabled || active.current.listKey !== listKey) return;
    const existing = listRef.current?.key === listKey ? listRef.current : null;
    if (append && !existing?.nextCursor) return;
    if (background && listRequest.current) return;
    listRequest.current?.controller.abort();
    const controller = new AbortController();
    const request = { controller, generation: ++generation.current };
    listRequest.current = request;
    if (append) setMoreLoading(listKey);
    else if (!background) setListLoading(listKey);
    const isCurrent = () => !controller.signal.aborted && active.current.enabled && active.current.listKey === listKey && listRequest.current === request;
    try {
      let cursor = append ? existing!.nextCursor : null;
      const pages = append ? 1 : existing?.pages ?? 1;
      const received: ThreadSummary[] = [];
      let fetchedPages = 0;
      do {
        const query = new URLSearchParams({ inbox: String(inbox), limit: "20", filter, search });
        if (cursor) query.set("cursor", cursor);
        const page = await readResponse<ListPage>(await fetch(`/api/care?${query}`, { cache: "no-store", signal: controller.signal }));
        received.push(...page.threads); cursor = page.nextCursor; fetchedPages++;
      } while (!append && cursor && fetchedPages < pages);
      if (!isCurrent()) return;
      const threads = [...new Map([...(append ? existing!.threads : []), ...received].map(thread => [thread.id, thread])).values()];
      const next = { key: listKey, threads, nextCursor: cursor, pages: append ? existing!.pages + 1 : fetchedPages };
      listRef.current = next; setList(next); setListError(null);
    } catch (error) {
      if (isCurrent()) {
        if (error instanceof CareResponseError && [401, 403].includes(error.status)) { listRef.current = null; setList(null); }
        setListError({ key: listKey, message: error instanceof Error ? error.message : "Unable to load conversations." });
      }
    } finally {
      if (listRequest.current === request) {
        listRequest.current = null;
        setListLoading(value => value === listKey ? null : value);
        setMoreLoading(value => value === listKey ? null : value);
      }
    }
  }, [enabled, filter, inbox, listKey, search, signedIn]);

  const refreshDetail = useCallback(async (background = false, older = false) => {
    if (!signedIn || !enabled || !selected || active.current.detailKey !== detailKey) return;
    const existing = detailRef.current?.key === detailKey ? detailRef.current : null;
    if (older && !existing?.nextCursor) return;
    if (background && detailRequest.current) return;
    detailRequest.current?.controller.abort();
    const controller = new AbortController();
    const request = { controller, generation: ++generation.current };
    detailRequest.current = request;
    if (older) setOlderLoading(detailKey);
    else if (!background) setDetailLoading(detailKey);
    const isCurrent = () => !controller.signal.aborted && active.current.enabled && active.current.detailKey === detailKey && detailRequest.current === request;
    try {
      let cursor = older ? existing!.nextCursor : null;
      const received: Message[] = [];
      let page: DetailPage;
      const knownIds = new Set(existing?.thread.messages.map(message => message.id));
      // When returning after a long absence, fill the gap back to the known
      // history rather than merging only the newest page and skipping messages.
      do {
        const query = new URLSearchParams({ inbox: String(inbox), limit: "30" });
        if (cursor) query.set("cursor", cursor);
        page = await readResponse<DetailPage>(await fetch(`/api/care/${encodeURIComponent(selected)}?${query}`, { cache: "no-store", signal: controller.signal }));
        received.push(...page.messages); cursor = page.nextCursor;
      } while (!older && existing && cursor && !received.some(message => knownIds.has(message.id)));
      if (!isCurrent()) return;
      const messages = messagesInOrder([...(existing?.thread.messages ?? []), ...received]);
      const nextCursor = older || !existing ? cursor : existing.nextCursor;
      const next = { key: detailKey, thread: { ...page.thread, messages }, nextCursor };
      detailRef.current = next; setDetail(next); setDetailError(null);
      // Update its summary without adding a thread that does not match the
      // active server-side filter or replacing a differently scoped inbox.
      setList(value => value?.key === active.current.listKey ? { ...value, threads: value.threads.map(thread => thread.id === page.thread.id ? page.thread : thread) } : value);
    } catch (error) {
      if (isCurrent()) {
        if (error instanceof CareResponseError && [401, 403, 404].includes(error.status)) { detailRef.current = null; setDetail(null); }
        setDetailError({ key: detailKey, message: error instanceof Error ? error.message : "Unable to load this conversation." });
      }
    } finally {
      if (detailRequest.current === request) {
        detailRequest.current = null;
        setDetailLoading(value => value === detailKey ? null : value);
        setOlderLoading(value => value === detailKey ? null : value);
      }
    }
  }, [detailKey, enabled, inbox, selected, signedIn]);

  useEffect(() => {
    void refreshList();
    return () => { listRequest.current?.controller.abort(); listRequest.current = null; };
  }, [refreshList, reload]);
  useEffect(() => {
    void refreshDetail();
    return () => { detailRequest.current?.controller.abort(); detailRequest.current = null; };
  }, [refreshDetail]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshList(true); void refreshDetail(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshDetail, refreshList]);

  return {
    threads: list?.key === listKey && enabled ? list.threads : [],
    nextCursor: list?.key === listKey ? list.nextCursor : null,
    current: detail?.key === detailKey && enabled ? detail.thread : null,
    olderCursor: detail?.key === detailKey ? detail.nextCursor : null,
    loading: signedIn && enabled && (listLoading === listKey || (list?.key !== listKey && listError?.key !== listKey)),
    loadingThread: !!selected && enabled && (detailLoading === detailKey || (detail?.key !== detailKey && detailError?.key !== detailKey)),
    loadingMore: moreLoading === listKey,
    loadingOlder: olderLoading === detailKey,
    error: detailError?.key === detailKey ? detailError.message : listError?.key === listKey ? listError.message : "",
    refreshList, refreshDetail,
    loadMore: () => refreshList(false, true),
    loadOlder: () => refreshDetail(false, true),
  };
}
