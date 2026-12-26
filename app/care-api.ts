import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { messages, team, threads } from "@/db/schema";
import { emailList } from "./care-access";

export const careJson = (value: unknown, status = 200) => Response.json(value, {
  status,
  headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
});

export class CareError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function careFailure(error: unknown, fallback: string) {
  if (error instanceof CareError) return careJson({ error: error.message }, error.status);
  return careJson({ error: fallback }, 503);
}

export function readInbox(params: URLSearchParams) {
  const value = params.get("inbox");
  if (value !== null && value !== "true" && value !== "false") throw new CareError("Invalid inbox selection.");
  return value === "true";
}

export function pageLimit(params: URLSearchParams, fallback: number) {
  const raw = params.get("limit");
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) throw new CareError("Page size must be an integer from 1 to 50.");
  const limit = Number(raw);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new CareError("Page size must be an integer from 1 to 50.");
  return limit;
}

type Cursor = { at: number; id: string; kind: "threads" | "messages"; scope: string };

export function encodeCursor(cursor: Cursor) {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null, kind: Cursor["kind"], scope: string): Cursor | null {
  if (!raw) return null;
  try {
    if (raw.length > 2000 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error();
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!parsed || parsed.kind !== kind || parsed.scope !== scope || !Number.isSafeInteger(parsed.at) || parsed.at < 0 || typeof parsed.id !== "string" || parsed.id.length < 1 || parsed.id.length > 128) throw new Error();
    return { at: parsed.at, id: parsed.id, kind, scope };
  } catch { throw new CareError("Invalid pagination cursor. Refresh the conversation list and try again."); }
}

export const messageFields = {
  id: messages.id,
  role: messages.role,
  body: messages.body,
  createdAt: messages.createdAt,
};
export type MessageRecord = { id: string; role: string; body: string; createdAt: number };
export type ThreadRecord = typeof threads.$inferSelect;

export function threadSummary(thread: ThreadRecord, userId: string, lastMessage: MessageRecord | null) {
  // Intentionally exclude account identifiers and hidden member identity.
  return {
    id: thread.id,
    title: thread.title,
    name: thread.name,
    category: thread.category,
    status: thread.status,
    createdAt: thread.createdAt,
    updatedAt: thread.updatedAt,
    version: thread.version,
    assigned: !!thread.assigneeId,
    assignedToMe: thread.assigneeId === userId,
    isOwn: thread.memberId === userId,
    lastMessage,
  };
}

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function databaseLock(error: unknown): boolean {
  const seen = new Set<unknown>();
  let cause = error;
  while (cause && typeof cause === "object" && !seen.has(cause)) {
    seen.add(cause);
    const value = cause as { code?: unknown; cause?: unknown };
    if (typeof value.code === "string" && ["SQLITE_BUSY", "SQLITE_BUSY_SNAPSHOT", "SQLITE_LOCKED", "TRANSACTION_ACTIVE"].includes(value.code)) return true;
    cause = value.cause;
  }
  return false;
}

export async function careWrite<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  // A competing libSQL writer may return BUSY before BEGIN IMMEDIATE succeeds.
  // Retry only that known, rolled-back condition; never retry an unknown commit.
  for (let attempt = 0; ; attempt++) {
    try { return await getDb().transaction(work); }
    catch (error) {
      if (!databaseLock(error)) throw error;
      if (attempt >= 3) throw new CareError("This conversation is being updated. Please refresh and try again.", 409);
      await new Promise(resolve => setTimeout(resolve, 8 * 3 ** attempt));
    }
  }
}

export async function transactionPermissions(tx: Transaction, email: string) {
  const normalized = email.toLowerCase();
  if (emailList(process.env.ADMIN_EMAILS).includes(normalized)) return { isAdmin: true, isAdviser: true };
  const [entry] = await tx.select({ role: team.role }).from(team).where(eq(team.email, normalized));
  const role = entry?.role ?? (emailList(process.env.ADVISER_EMAILS).includes(normalized) ? "adviser" : "member");
  return { isAdmin: role === "admin", isAdviser: role === "admin" || role === "adviser" };
}
