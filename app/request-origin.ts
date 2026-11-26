export function isSameOrigin(request: Request) {
  // Next.js can normalize loopback hosts internally. Use the configured public
  // origin when available, including when running behind Vercel's proxy.
  const expected = new URL(process.env.AUTH_URL ?? request.url).origin;
  return request.headers.get("origin") === expected;
}
