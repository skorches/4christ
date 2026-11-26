import { encode } from "next-auth/jwt";

export async function sessionHeaders(user) {
  if (!user) return {};
  const secret = process.env.CARE_TEST_AUTH_SECRET;
  if (!secret) throw new Error("Run these checks with npm test, which creates a disposable local test session secret.");
  const cookie = "authjs.session-token";
  const token = await encode({ secret, salt: cookie, token: { sub: user.id, email: user.email, name: "Integration test user" } });
  return { Cookie: `${cookie}=${token}` };
}
