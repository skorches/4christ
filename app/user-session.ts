import { auth } from "@/auth";

export async function getCurrentUser() {
  // Only signed, encrypted Auth.js session cookies establish identity.
  // Client-supplied ChatGPT/Sites identity headers are deliberately ignored.
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.email) return null;
  return { userId: user.id, email: user.email, displayName: user.name ?? user.email };
}
