import assert from "node:assert/strict";
import http from "node:http";
import { sessionHeaders } from "./test-session.mjs";
const base = process.env.CARE_TEST_URL ?? "http://127.0.0.1:8787";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Integration tests are local-only");
const run = crypto.randomUUID();
const admin = { id: `admin-${run}`, email: "ADMIN@4christ.test" };
const adviser = { id: `adviser-${run}`, email: "adviser@4christ.test" };
const member = { id: `member-${run}`, email: "member@4christ.test" };
const promoted = { id: `promoted-${run}`, email: `test-${run}@4christ.test` };
const another = { id: `another-${run}`, email: `other-${run}@4christ.test` };
let checks = 0;
const threadIds = [];
async function call(path, user, data, origin = base) {
  const headers = { Origin: origin, "Content-Type": "application/json", ...await sessionHeaders(user) };
  const url = new URL(base + path);
  // Each check intentionally impersonates a different local test identity.
  url.searchParams.set("check", crypto.randomUUID());
  const body = data ? JSON.stringify(data) : undefined;
  if (body) headers["Content-Length"] = Buffer.byteLength(body).toString();
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method: data ? "POST" : "GET", headers, agent: false }, res => {
      let text = ""; res.setEncoding("utf8");
      res.on("data", chunk => { text += chunk; });
      res.on("end", () => { try { resolve({ status: res.statusCode, data: JSON.parse(text) }); } catch (e) { reject(e); } });
    });
    req.setTimeout(15000, () => req.destroy(new Error(`Timeout: ${data ? "POST" : "GET"} ${path}`)));
    req.on("error", reject); req.end(body);
  });
}
function expect(actual, wanted, reason) { assert.equal(actual, wanted, reason); checks++; }
async function role(user, email, value) { return call("/api/admin", user, { email, role: value }); }
async function care(user, action, id, extra = {}) { return call("/api/care", user, { action, id, ...extra }); }
try {
  expect((await call("/api/admin", null)).status, 401, "Anonymous users cannot access admin data");
  for (const user of [member, adviser]) {
    expect((await call("/api/admin", user)).status, 403, "Only admins can load the dashboard");
    expect((await role(user, promoted.email, "admin")).status, 403, "Members and advisers cannot grant themselves admin privileges");
  }
  const initial = await call("/api/admin", admin);
  expect(initial.status, 200, "Admin email matching is case insensitive");
  expect(initial.data.team.find(t => t.email === admin.email.toLowerCase()).protected, true, "Platform admins are protected");
  expect((await role(admin, admin.email, "disabled")).status, 409, "Root admin access cannot be disabled");
  expect((await role(admin, "invalid", "admin")).status, 400, "Invalid email is rejected");
  expect((await role(admin, promoted.email, "owner")).status, 400, "Unknown roles are rejected");
  expect((await call("/api/admin", admin, { email: promoted.email, role: "admin" }, "https://unrelated.invalid")).status, 403, "Cross-origin admin writes are denied");
  expect((await role(admin, promoted.email, "adviser")).status, 200, "Admins can approve advisers");
  expect((await call("/api/care?inbox=true", promoted)).status, 200, "New advisers get inbox access immediately");
  expect((await call("/api/admin", promoted)).status, 403, "Adviser approval does not grant admin access");
  expect((await role(admin, promoted.email, "admin")).status, 200, "Admins can promote another administrator");
  expect((await call("/api/admin", promoted)).status, 200, "Promoted administrators can load the dashboard");
  expect((await role(promoted, another.email, "adviser")).status, 200, "Delegated admins can manage the team");
  expect((await role(promoted, promoted.email, "adviser")).status, 409, "Admins cannot accidentally remove their own access");
  expect((await role(promoted, admin.email, "adviser")).status, 409, "Delegated admins cannot demote platform administrators");
  const created = await care(member, "create", null, { anonymous: true, category: "Faith & doubt", title: `Admin integration ${run}`, body: "Generated test content without any personal information." });
  expect(created.status, 201, "A test member can create an anonymous conversation");
  const id = created.data.id; threadIds.push(id);
  expect((await care(adviser, "claim", id, { inbox: true })).status, 200, "An adviser can take the conversation");
  expect((await care(adviser, "release", id, { inbox: true })).status, 400, "Ordinary advisers do not have admin release controls");
  expect((await care(admin, "reply", id, { inbox: true, body: "A generated reply from an administrator." })).status, 200, "An admin can respond even when another adviser owns the assignment");
  expect((await care(admin, "claim", id, { inbox: true })).status, 200, "An admin can take over an assigned conversation");
  expect((await care(admin, "release", id, { inbox: true })).status, 200, "An admin can release an assignment to the team");
  expect((await care(admin, "status", id, { inbox: true, status: "closed" })).status, 200, "An admin can close any conversation");
  expect((await care(admin, "status", id, { inbox: true, status: "awaiting" })).status, 200, "An admin can reopen any conversation");
  const inbox = await call("/api/care?inbox=true", admin);
  const thread = inbox.data.threads.find(t => t.id === id);
  expect(thread.name, null, "Admin access preserves anonymous names");
  assert.ok(!JSON.stringify(thread).includes(member.email) && !JSON.stringify(thread).includes(member.id)); checks++;
  expect((await care(admin, "delete", id, { inbox: true })).status, 200, "An admin can delete another member's conversation");
  expect((await call("/api/care", member)).data.threads.length, 0, "Admin deletion removes the conversation for its member");
  expect((await role(admin, promoted.email, "disabled")).status, 200, "Admins can revoke delegated administrator permissions");
  expect((await call("/api/admin", promoted)).status, 403, "Revoked admins immediately lose dashboard access");
  expect((await call("/api/care?inbox=true", promoted)).status, 403, "Revoked admins immediately lose inbox access");
  expect((await role(admin, adviser.email, "disabled")).status, 200, "Admins can override a configured adviser approval");
  expect((await call("/api/care?inbox=true", adviser)).status, 403, "Disabled adviser loses inbox access immediately");
} finally {
  await role(admin, adviser.email, "adviser");
  await role(admin, promoted.email, "disabled");
  await role(admin, another.email, "disabled");
  for (const id of threadIds) await care(admin, "delete", id, { inbox: true });
}
console.log(`Passed ${checks} administrator checks: role grants and revocation, root protection, conversation controls, anonymity and authorization.`);
