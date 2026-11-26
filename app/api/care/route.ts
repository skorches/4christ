import { and, desc, eq, gt, count, isNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import { threads, messages } from "@/db/schema";
import { careIdentity } from "@/app/care-access";
import { isSameOrigin } from "@/app/request-origin";

const categories = ["Faith & doubt", "Relationships", "Emotional wellbeing", "Family", "Life & purpose", "Something else"];
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } });
export async function GET(request: Request) {
  try {
    const { user, isAdviser } = await careIdentity();
    if (!user) return json({ error: "Please sign in to see your conversations." }, 401);
    const inbox = new URL(request.url).searchParams.get("inbox") === "true";
    if (inbox && !isAdviser) return json({ error: "This inbox is for approved advisers." }, 403);
    const db = getDb();
    const rows = await db.select().from(threads).where(inbox ? undefined : eq(threads.memberId, user.userId)).orderBy(desc(threads.updatedAt)).limit(100);
    // Account identifiers and hidden member identity never reach the adviser browser.
    const result = await Promise.all(rows.map(async t => ({
      id: t.id, name: t.name, category: t.category, title: t.title, status: t.status,
      createdAt: t.createdAt, updatedAt: t.updatedAt,
      assigned: !!t.assigneeId, assignedToMe: t.assigneeId === user.userId,
      isOwn: t.memberId === user.userId,
      messages: await db.select({ id: messages.id, role: messages.role, body: messages.body, createdAt: messages.createdAt }).from(messages).where(eq(messages.threadId, t.id)).orderBy(messages.createdAt, messages.id),
    })));
    return json({ threads: result });
  } catch { return json({ error: "We couldn't load your conversations. Please try again." }, 503); }
}
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    const { user, isAdviser, isAdmin } = await careIdentity();
    if (!user) return json({ error: "Please sign in to continue." }, 401);
    if (Number(request.headers.get("content-length") ?? 0) > 40000) return json({ error: "This message is too long." }, 413);
    const raw = await request.text();
    if (raw.length > 30000) return json({ error: "This message is too long." }, 413);
    let data;
    try { data = JSON.parse(raw); } catch { return json({ error: "Invalid message." }, 400); }
    if (!data || typeof data !== "object") return json({ error: "Invalid message." }, 400);
    const db = getDb();
    const now = Date.now();
    const body = typeof data.body === "string" ? data.body.trim() : "";
    if (data.action === "create") {
      const title = typeof data.title === "string" ? data.title.trim() : "";
      const name = data.anonymous === true ? null : (typeof data.name === "string" ? data.name.trim() : "");
      if (!categories.includes(data.category) || title.length < 3 || title.length > 120 || body.length < 10 || body.length > 6000 || (name !== null && (!name || name.length > 80))) return json({ error: "Add a topic, a short title, your message (10–6,000 characters), and a name if sharing by name." }, 400);
      const [recent] = await db.select({ value: count() }).from(threads).where(and(eq(threads.memberId, user.userId), gt(threads.createdAt, now - 3600000)));
      if (recent.value >= 10) return json({ error: "You've started several conversations. Please continue an existing one or try again in an hour." }, 429);
      const id = crypto.randomUUID();
      await db.batch([
        db.insert(threads).values({ id, memberId: user.userId, name, category: data.category, title, createdAt: now, updatedAt: now }),
        db.insert(messages).values({ id: crypto.randomUUID(), threadId: id, role: "member", body, createdAt: now }),
      ]);
      return json({ id }, 201);
    }
    if (typeof data.id !== "string") return json({ error: "Choose a conversation." }, 400);
    const [thread] = await db.select().from(threads).where(eq(threads.id, data.id));
    if (!thread) return json({ error: "Conversation not found." }, 404);
    const adviserAction = data.inbox === true;
    if (adviserAction ? !isAdviser : thread.memberId !== user.userId) return json({ error: "You don't have access to this conversation." }, 403);
    if (adviserAction && thread.memberId === user.userId && ["claim", "reply"].includes(data.action)) return json({ error: "Your own conversation must be handled by another adviser." }, 403);
    if (data.action === "claim" && adviserAction) {
      const claimed = await db.update(threads).set({ assigneeId: user.userId }).where(and(eq(threads.id, thread.id), isAdmin ? undefined : or(isNull(threads.assigneeId), eq(threads.assigneeId, user.userId)))).returning({ id: threads.id });
      if (!claimed.length) return json({ error: "Another adviser has taken this conversation. Refresh to see the latest status." }, 409);
    } else if (data.action === "release" && adviserAction && isAdmin) {
      await db.update(threads).set({ assigneeId: null }).where(eq(threads.id, thread.id));
    } else if (data.action === "reply") {
      if (!body || body.length > 6000) return json({ error: "Write a message of up to 6,000 characters." }, 400);
      if (thread.status === "closed") return json({ error: "Reopen this conversation before replying." }, 409);
      if (adviserAction && !isAdmin && thread.assigneeId !== user.userId) return json({ error: "Take this conversation before replying." }, 409);
      const [recent] = await db.select({ value: count() }).from(messages).where(and(eq(messages.threadId, thread.id), gt(messages.createdAt, now - 60000)));
      if (recent.value >= 20) return json({ error: "Please wait a moment before sending another message." }, 429);
      await db.batch([
        db.insert(messages).values({ id: crypto.randomUUID(), threadId: thread.id, role: adviserAction ? "adviser" : "member", body, createdAt: now }),
        db.update(threads).set({ status: adviserAction ? "replied" : "awaiting", updatedAt: now }).where(eq(threads.id, thread.id)),
      ]);
    } else if (data.action === "status" && ["closed", "awaiting"].includes(data.status)) {
      if (adviserAction && !isAdmin && thread.assigneeId !== user.userId) return json({ error: "Take this conversation first." }, 409);
      await db.update(threads).set({ status: data.status, updatedAt: now }).where(eq(threads.id, thread.id));
    } else if (data.action === "delete" && (!adviserAction || isAdmin)) {
      await db.batch([db.delete(messages).where(eq(messages.threadId, thread.id)), db.delete(threads).where(eq(threads.id, thread.id))]);
    } else return json({ error: "Unknown action." }, 400);
    return json({ ok: true });
  } catch { return json({ error: "We couldn't save your message. Please try again." }, 503); }
}
