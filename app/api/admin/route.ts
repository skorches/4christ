import { count } from "drizzle-orm";
import { getDb } from "@/db";
import { team, threads } from "@/db/schema";
import { careIdentity, emailList } from "@/app/care-access";
import { isSameOrigin } from "@/app/request-origin";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
export async function GET() {
  try {
    const { user, isAdmin } = await careIdentity();
    if (!user) return json({ error: "Please sign in." }, 401);
    if (!isAdmin) return json({ error: "Admin access is required." }, 403);
    const db = getDb();
    const [entries, counts] = await Promise.all([
      db.select().from(team),
      db.select({ status: threads.status, total: count() }).from(threads).groupBy(threads.status),
    ]);
    const people = new Map<string, { email: string; role: string; protected: boolean; isYou: boolean }>();
    for (const email of emailList(process.env.ADVISER_EMAILS)) people.set(email, { email, role: "adviser", protected: false, isYou: email === user.email.toLowerCase() });
    for (const entry of entries) people.set(entry.email, { email: entry.email, role: entry.role, protected: false, isYou: entry.email === user.email.toLowerCase() });
    for (const email of emailList(process.env.ADMIN_EMAILS)) people.set(email, { email, role: "admin", protected: true, isYou: email === user.email.toLowerCase() });
    return json({ team: [...people.values()].sort((a, b) => a.email.localeCompare(b.email)), counts: Object.fromEntries(counts.map(c => [c.status, c.total])) });
  } catch { return json({ error: "We couldn't load the admin dashboard. Please try again." }, 503); }
}
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 2000) return json({ error: "The request is too large." }, 413);
    const raw = await request.text();
    if (raw.length > 2000) return json({ error: "The request is too large." }, 413);
    if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    const { user, isAdmin } = await careIdentity();
    if (!user) return json({ error: "Please sign in." }, 401);
    if (!isAdmin) return json({ error: "Admin access is required." }, 403);
    let data;
    try { data = JSON.parse(raw); } catch { return json({ error: "Invalid request." }, 400); }
    if (!data || typeof data !== "object") return json({ error: "Invalid request." }, 400);
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["admin", "adviser", "disabled"].includes(data.role)) return json({ error: "Enter a valid email address and team role." }, 400);
    if ((email === user.email.toLowerCase() || emailList(process.env.ADMIN_EMAILS).includes(email)) && data.role !== "admin") return json({ error: "You can't remove your own admin access or change a platform administrator." }, 409);
    await getDb().insert(team).values({ email, role: data.role, updatedAt: Date.now() }).onConflictDoUpdate({ target: team.email, set: { role: data.role, updatedAt: Date.now() } });
    return json({ ok: true });
  } catch { return json({ error: "We couldn't update this team member. Please try again." }, 503); }
}
