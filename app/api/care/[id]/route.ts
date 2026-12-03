import { and, desc, eq, lt, or } from "drizzle-orm";
import { getDb } from "@/db";
import { threads, messages } from "@/db/schema";
import { careIdentity } from "@/app/care-access";
import {
  careFailure, careJson, decodeCursor, encodeCursor, messageFields,
  pageLimit, readInbox, threadSummary,
} from "@/app/care-api";

export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user, isAdviser } = await careIdentity();
    if (!user) return careJson({ error: "Please sign in to see this conversation." }, 401);
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    const inbox = readInbox(params);
    if (inbox && !isAdviser) return careJson({ error: "This inbox is for approved advisers." }, 403);
    const limit = pageLimit(params, 30);
    const scope = JSON.stringify({ id, inbox });
    const cursor = decodeCursor(params.get("cursor"), "messages", scope);
    const db = getDb();
    const [thread] = await db.select().from(threads).where(eq(threads.id, id));
    if (!thread) return careJson({ error: "Conversation not found." }, 404);
    if (!inbox && thread.memberId !== user.userId) return careJson({ error: "You don't have access to this conversation." }, 403);
    const rows = await db.select(messageFields).from(messages).where(and(
      eq(messages.threadId, id),
      cursor ? or(lt(messages.createdAt, cursor.at), and(eq(messages.createdAt, cursor.at), lt(messages.id, cursor.id))) : undefined,
    )).orderBy(desc(messages.createdAt), desc(messages.id)).limit(limit + 1);
    const page = rows.slice(0, limit);
    const oldest = page.at(-1);
    // For older-history pages, keep the summary's preview tied to the newest message.
    const newest = cursor ? (await db.select(messageFields).from(messages).where(eq(messages.threadId, id)).orderBy(desc(messages.createdAt), desc(messages.id)).limit(1))[0] ?? null : page[0] ?? null;
    return careJson({
      thread: threadSummary(thread, user.userId, newest),
      messages: page.reverse(),
      nextCursor: rows.length > limit && oldest ? encodeCursor({ at: oldest.createdAt, id: oldest.id, kind: "messages", scope }) : null,
    });
  } catch (error) { return careFailure(error, "We couldn't load this conversation. Please try again."); }
}
