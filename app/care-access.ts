import { getCurrentUser } from "./user-session";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { team } from "@/db/schema";
export const emailList = (value?: string) => (value ?? "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
export async function careIdentity() {
  const user = await getCurrentUser();
  if (!user) return { user, isAdviser: false, isAdmin: false };
  const email = user.email.toLowerCase();
  if (emailList(process.env.ADMIN_EMAILS).includes(email)) return { user, isAdviser: true, isAdmin: true };
  const [entry] = await getDb().select().from(team).where(eq(team.email, email));
  const role = entry?.role ?? (emailList(process.env.ADVISER_EMAILS).includes(email) ? "adviser" : "member");
  return { user, isAdviser: role === "adviser" || role === "admin", isAdmin: role === "admin" };
}
