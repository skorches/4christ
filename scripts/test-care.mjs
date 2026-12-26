import assert from "node:assert/strict";
import { sessionHeaders } from "./test-session.mjs";

const base = process.env.CARE_TEST_URL ?? "http://127.0.0.1:8787";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Integration tests are local-only");
const run = crypto.randomUUID();
const member = { id: `member-${run}`, email: "member@4christ.test" };
const stranger = { id: `stranger-${run}`, email: "stranger@4christ.test" };
const adviser = { id: `adviser-${run}`, email: "adviser@4christ.test" };
const second = { id: `second-${run}`, email: "second@4christ.test" };
const created = [];
let checks = 0;
async function request(user, data, inbox = false) {
  const headers = { "Origin": base, "Content-Type": "application/json", ...await sessionHeaders(user) };
  const res = await fetch(`${base}/api/care?inbox=${inbox}`, { method: data ? "POST" : "GET", headers, body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: res.status, body: await res.json() };
}
async function detail(user, id, inbox = false) {
  const res = await fetch(`${base}/api/care/${encodeURIComponent(id)}?inbox=${inbox}`, { headers: await sessionHeaders(user), signal: AbortSignal.timeout(15000) });
  return { status: res.status, body: await res.json() };
}
function expect(value, expected, label) { assert.equal(value, expected, label); checks++; }
async function create(user, anonymous = true) {
  const res = await request(user, { action: "create", anonymous, name: "Chosen test name", category: "Faith & doubt", title: `Integration test ${run}`, body: "This is a generated test message, with no real personal details." });
  expect(res.status, 201, "A signed-in member can create a conversation");
  created.push({ id: res.body.id, user }); return res.body.id;
}
try {
  const home = await fetch(base, { signal: AbortSignal.timeout(15000) });
  expect(home.status, 200, "Home page is available");
  assert.ok((await home.text()).includes("Welcome, friend")); checks++;
  expect((await request(null)).status, 401, "Missing identity is rejected");
  const spoof = await fetch(`${base}/api/care?inbox=true`, { headers: { "oai-authenticated-user-id": adviser.id, "oai-authenticated-user-email": adviser.email }, signal: AbortSignal.timeout(15000) });
  expect(spoof.status, 401, "Spoofed Sites identity headers cannot authenticate on Vercel");
  const forged = await fetch(`${base}/api/care`, { headers: { Cookie: "authjs.session-token=forged-session" }, signal: AbortSignal.timeout(15000) });
  expect(forged.status, 401, "Unsigned or invalid session cookies cannot authenticate");
  expect((await request(member, null, true)).status, 403, "Members cannot read the adviser inbox");
  expect((await request(member, { action: "create", anonymous: true, title: "x", category: "bad", body: "tiny" })).status, 400, "Invalid submissions are rejected");
  const id = await create(member);
  const own = await request(member);
  expect(own.body.threads.length, 1, "The owner sees their conversation");
  expect(own.body.threads[0].name, null, "Anonymous sharing discards the submitted name");
  expect(own.body.threads[0].version, 0, "New conversations start at version zero");
  expect(own.body.threads[0].lastMessage.role, "member", "Inbox summaries include the most recent message");
  expect(Object.hasOwn(own.body.threads[0], "messages"), false, "Inbox summaries do not include full message history");
  expect(own.body.nextCursor, null, "A final inbox page has no next cursor");
  expect((await detail(null, id)).status, 401, "Message history requires sign-in");
  expect((await detail(stranger, id)).status, 403, "Other members cannot open private message history");
  expect((await detail(member, id, true)).status, 403, "Members cannot use the adviser detail endpoint");
  const ownDetail = await detail(member, id);
  expect(ownDetail.status, 200, "The owner can open a conversation");
  expect(ownDetail.body.messages.length, 1, "Conversation detail includes its initial message");
  expect(ownDetail.body.nextCursor, null, "A final history page has no older-message cursor");
  expect((await request(stranger)).body.threads.length, 0, "Other members see no private threads");
  for (const action of ["reply", "status", "delete", "claim"]) {
    expect((await request(stranger, { action, id, body: "Attempted test reply", status: "closed", inbox: action === "claim" })).status, 403, `Cross-member ${action} is denied`);
  }
  const inbox = await request(adviser, null, true);
  expect(inbox.status, 200, "Approved advisers can read the inbox");
  const anonymousThread = inbox.body.threads.find(t => t.id === id);
  assert.ok(anonymousThread); checks++;
  const payload = JSON.stringify(anonymousThread);
  for (const hidden of [member.id, member.email, "Chosen test name", "memberId", "assigneeId"]) { assert.ok(!payload.includes(hidden), `Adviser payload excludes ${hidden}`); checks++; }
  const adviserDetail = await detail(adviser, id, true);
  expect(adviserDetail.status, 200, "Approved advisers can open conversation history");
  for (const hidden of [member.id, member.email, "Chosen test name", "memberId", "assigneeId"]) { assert.ok(!JSON.stringify(adviserDetail.body).includes(hidden), `Adviser history excludes ${hidden}`); checks++; }
  expect((await request(adviser, { action: "reply", id, inbox: true, body: "A generated adviser reply." })).status, 409, "Advisers must take a conversation before replying");
  const claims = await Promise.all([request(adviser, { action: "claim", id, inbox: true }), request(second, { action: "claim", id, inbox: true })]);
  assert.deepEqual(claims.map(r => r.status).sort(), [200, 409], "Only one simultaneous claim succeeds"); checks++;
  const owner = claims[0].status === 200 ? adviser : second;
  const other = owner === adviser ? second : adviser;
  expect((await request(other, { action: "reply", id, inbox: true, body: "Another generated reply." })).status, 409, "Another adviser cannot reply to a claimed thread");
  expect((await request(owner, { action: "reply", id, inbox: true, body: "Thank you for sharing. This is only a generated test reply." })).status, 200, "The assigned adviser can reply");
  expect((await request(member)).body.threads[0].status, "replied", "The member sees the adviser reply status");
  expect((await request(member, { action: "reply", id, body: "Thank you, this is a generated follow-up message." })).status, 200, "The member can continue the conversation");
  expect((await request(member, { action: "status", id, status: "closed" })).status, 200, "The member can close a conversation");
  expect((await request(owner, { action: "reply", id, inbox: true, body: "This should be blocked while closed." })).status, 409, "Closed conversations reject new replies");
  expect((await request(member, { action: "status", id, status: "awaiting" })).status, 200, "The member can reopen a conversation");
  const namedId = await create(member, false);
  const namedInbox = await request(adviser, null, true);
  expect(namedInbox.body.threads.find(t => t.id === namedId).name, "Chosen test name", "Named sharing shows only the chosen name");
  const selfId = await create(adviser);
  expect((await request(adviser, { action: "claim", id: selfId, inbox: true })).status, 403, "Advisers cannot handle their own support threads");
  const csrf = await fetch(`${base}/api/care`, { method: "POST", headers: { Origin: "https://unrelated.invalid", "oai-authenticated-user-id": member.id, "oai-authenticated-user-email": member.email }, body: JSON.stringify({ action: "delete", id }), signal: AbortSignal.timeout(15000) });
  expect(csrf.status, 403, "Cross-origin writes are rejected");
} finally {
  for (const { id, user } of created) {
    expect((await request(user, { action: "delete", id })).status, 200, "Test conversations are deleted by their owners");
    assert.ok(!(await request(user)).body.threads.some(t => t.id === id), "Deleted conversations are no longer returned"); checks++;
  }
}
console.log(`Passed ${checks} checks: ownership, adviser access, anonymity, assignment, replies, closure, validation, origin checks, and deletion.`);
