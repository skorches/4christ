import { and, count, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { getDb } from "@/db";
import { threads, messages } from "@/db/schema";
import { careIdentity } from "@/app/care-access";
import { isSameOrigin } from "@/app/request-origin";
import {
  CareError, careFailure, careJson, careWrite, decodeCursor, encodeCursor,
  pageLimit, readInbox, threadSummary, transactionPermissions,
} from "@/app/care-api";

export const dynamic = "force-dynamic";
const categories = ["Faith & doubt", "Relationships", "Emotional wellbeing", "Family", "Life & purpose", "Something else"];
const filters = ["all", "awaiting", "replied", "closed", "mine", "unassigned"];

export async function GET(request: Request) {
  try {
    const { user, isAdviser } = await careIdentity();
    if (!user) return careJson({ error: "Please sign in to see your conversations." }, 401);
    const params = new URL(request.url).searchParams;
    const inbox = readInbox(params);
    if (inbox && !isAdviser) return careJson({ error: "This inbox is for approved advisers." }, 403);
    const limit = pageLimit(params, 20);
    const filter = params.get("filter") ?? "all";
    if (!filters.includes(filter)) throw new CareError("Invalid conversation filter.");
    const search = (params.get("search") ?? "").trim();
    if (search.length > 200) throw new CareError("Search must be 200 characters or fewer.");
    const scope = JSON.stringify({ inbox, filter, search });
    const cursor = decodeCursor(params.get("cursor"), "threads", scope);
    const pattern = `%${search.replace(/[!%_]/g, "!$&")}%`;
    const latest = alias(messages, "latest_message");
    const latestId = sql<string>`(select ${messages.id} from ${messages}
      where ${messages.threadId} = ${threads.id}
      order by ${messages.createdAt} desc, ${messages.id} desc limit 1)`;
    const rows = await getDb().select({
      thread: threads,
      lastMessage: { id: latest.id, role: latest.role, body: latest.body, createdAt: latest.createdAt },
    }).from(threads).leftJoin(latest, eq(latest.id, latestId)).where(and(
      inbox ? undefined : eq(threads.memberId, user.userId),
      filter === "mine" ? eq(threads.assigneeId, user.userId) : undefined,
      filter === "unassigned" ? isNull(threads.assigneeId) : undefined,
      ["awaiting", "replied", "closed"].includes(filter) ? eq(threads.status, filter) : undefined,
      search ? sql`(${threads.title} like ${pattern} escape '!' or ${threads.category} like ${pattern} escape '!' or coalesce(${threads.name}, 'Anonymous') like ${pattern} escape '!')` : undefined,
      cursor ? or(lt(threads.updatedAt, cursor.at), and(eq(threads.updatedAt, cursor.at), lt(threads.id, cursor.id))) : undefined,
    )).orderBy(desc(threads.updatedAt), desc(threads.id)).limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const last = page.at(-1)?.thread;
    return careJson({
      threads: page.map(row => threadSummary(row.thread, user.userId, row.lastMessage)),
      nextCursor: hasMore && last ? encodeCursor({ at: last.updatedAt, id: last.id, kind: "threads", scope }) : null,
    });
  } catch (error) { return careFailure(error, "We couldn't load your conversations. Please try again."); }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return careJson({ error: "Invalid request origin." }, 403);
    const { user } = await careIdentity();
    if (!user) return careJson({ error: "Please sign in to continue." }, 401);
    if (Number(request.headers.get("content-length") ?? 0) > 40000) return careJson({ error: "This message is too long." }, 413);
    const raw = await request.text();
    if (raw.length > 30000) return careJson({ error: "This message is too long." }, 413);
    let data;
    try { data = JSON.parse(raw); } catch { throw new CareError("Invalid message."); }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new CareError("Invalid message.");
    if (data.version !== undefined && (!Number.isSafeInteger(data.version) || data.version < 0)) throw new CareError("Invalid conversation version.");
    const body = typeof data.body === "string" ? data.body.trim() : "";

    if (data.action === "create") {
      const title = typeof data.title === "string" ? data.title.trim() : "";
      const name = data.anonymous === true ? null : (typeof data.name === "string" ? data.name.trim() : "");
      if (!categories.includes(data.category) || title.length < 3 || title.length > 120 || body.length < 10 || body.length > 6000 || (name !== null && (!name || name.length > 80))) {
        throw new CareError("Add a topic, a short title, your message (10–6,000 characters), and a name if sharing by name.");
      }
      const id = crypto.randomUUID();
      await careWrite(async tx => {
        const now = Date.now();
        const [recent] = await tx.select({ value: count() }).from(threads).where(and(eq(threads.memberId, user.userId), gt(threads.createdAt, now - 3600000)));
        if (recent.value >= 10) throw new CareError("You've started several conversations. Please continue an existing one or try again in an hour.", 429);
        await tx.insert(threads).values({ id, memberId: user.userId, name, category: data.category, title, createdAt: now, updatedAt: now });
        await tx.insert(messages).values({ id: crypto.randomUUID(), threadId: id, role: "member", body, createdAt: now });
      });
      return careJson({ id, version: 0 }, 201);
    }

    if (typeof data.id !== "string") throw new CareError("Choose a conversation.");
    // libSQL's write transaction acquires the writer before the reads below.
    // A close, reassignment, or deletion cannot slip between validation and save.
    const version = await careWrite(async tx => {
      const [thread] = await tx.select().from(threads).where(eq(threads.id, data.id));
      if (!thread) throw new CareError("Conversation not found.", 404);
      const adviserAction = data.inbox === true;
      const permissions = adviserAction ? await transactionPermissions(tx, user.email) : { isAdmin: false, isAdviser: false };
      if (adviserAction ? !permissions.isAdviser : thread.memberId !== user.userId) throw new CareError("You don't have access to this conversation.", 403);
      if (adviserAction && thread.memberId === user.userId && ["claim", "reply"].includes(data.action)) throw new CareError("Your own conversation must be handled by another adviser.", 403);
      if (data.version !== undefined && data.version !== thread.version) throw new CareError("This conversation has changed. Refresh it before trying again; your unsent message is still here.", 409);
      const nextVersion = thread.version + 1;
      const updatedAt = Math.max(Date.now(), thread.updatedAt + 1);
      const changes = { version: nextVersion, updatedAt };

      if (data.action === "claim" && adviserAction) {
        if (!permissions.isAdmin && thread.assigneeId && thread.assigneeId !== user.userId) throw new CareError("Another adviser has taken this conversation. Refresh to see the latest status.", 409);
        await tx.update(threads).set({ ...changes, assigneeId: user.userId }).where(eq(threads.id, thread.id));
      } else if (data.action === "release" && adviserAction && permissions.isAdmin) {
        await tx.update(threads).set({ ...changes, assigneeId: null }).where(eq(threads.id, thread.id));
      } else if (data.action === "reply") {
        if (!body || body.length > 6000) throw new CareError("Write a message of up to 6,000 characters.");
        if (thread.status === "closed") throw new CareError("Reopen this conversation before replying.", 409);
        if (adviserAction && !permissions.isAdmin && thread.assigneeId !== user.userId) throw new CareError("Take this conversation before replying.", 409);
        const [recent] = await tx.select({ value: count() }).from(messages).where(and(eq(messages.threadId, thread.id), gt(messages.createdAt, Date.now() - 60000)));
        if (recent.value >= 20) throw new CareError("Please wait a moment before sending another message.", 429);
        const [last] = await tx.select({ createdAt: messages.createdAt }).from(messages).where(eq(messages.threadId, thread.id)).orderBy(desc(messages.createdAt)).limit(1);
        await tx.insert(messages).values({ id: crypto.randomUUID(), threadId: thread.id, role: adviserAction ? "adviser" : "member", body, createdAt: Math.max(Date.now(), (last?.createdAt ?? 0) + 1) });
        await tx.update(threads).set({ ...changes, status: adviserAction ? "replied" : "awaiting" }).where(eq(threads.id, thread.id));
      } else if (data.action === "status" && ["closed", "awaiting"].includes(data.status)) {
        if (adviserAction && !permissions.isAdmin && thread.assigneeId !== user.userId) throw new CareError("Take this conversation first.", 409);
        await tx.update(threads).set({ ...changes, status: data.status }).where(eq(threads.id, thread.id));
      } else if (data.action === "delete" && (!adviserAction || permissions.isAdmin)) {
        await tx.delete(messages).where(eq(messages.threadId, thread.id));
        await tx.delete(threads).where(eq(threads.id, thread.id));
      } else throw new CareError("Unknown action.");
      return nextVersion;
    });
    return careJson({ ok: true, version });
  } catch (error) { return careFailure(error, "We couldn't save your message. Please try again."); }
}
