import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { sessionHeaders } from "./test-session.mjs";

const base = process.env.CARE_TEST_URL;
const databaseUrl = process.env.TURSO_DATABASE_URL;
assert.ok(base && ["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Regression checks are loopback-only");
assert.ok(databaseUrl?.startsWith("file:"), "Regression fixtures require a disposable local database");
const root = fileURLToPath(new URL("../", import.meta.url));
const databasePath = path.resolve(databaseUrl.slice(5));
const fixtureRoot = path.resolve(root, ".test-runtime") + path.sep;
assert.ok(databasePath.toLowerCase().startsWith(fixtureRoot.toLowerCase()), "Fixture database must stay inside .test-runtime");
assert.ok(process.env.CARE_TEST_AUTH_SECRET, "Run regression checks through npm test");

const db = createClient({ url: databaseUrl });
const run = crypto.randomUUID();
const member = { id: `paging-member-${run}`, email: "paging-member@4christ.test" };
const stranger = { id: `paging-stranger-${run}`, email: "paging-stranger@4christ.test" };
const adviser = { id: `paging-adviser-${run}`, email: "adviser@4christ.test" };
const otherAdviser = { id: `paging-other-adviser-${run}`, email: "second@4christ.test" };
const admin = { id: `paging-admin-${run}`, email: "admin@4christ.test" };
const quotaMember = { id: `quota-member-${run}`, email: "quota-member@4christ.test" };
const createQuotaMember = { id: `create-quota-member-${run}`, email: "create-quota-member@4christ.test" };
const fixtureMembers = [member.id, stranger.id, quotaMember.id, createQuotaMember.id];
let checks = 0;
function expect(actual, wanted, label) { assert.deepEqual(actual, wanted, label); checks++; }
function check(value, label) { assert.ok(value, label); checks++; }
const query = values => new URLSearchParams(Object.entries(values).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString();
async function call(user, endpoint = "/api/care", data) {
  const response = await fetch(base + endpoint, {
    method: data ? "POST" : "GET",
    headers: { Origin: base, "Content-Type": "application/json", ...await sessionHeaders(user) },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json() };
}
async function list(user, params = {}) { return call(user, `/api/care?${query(params)}`); }
async function detail(user, id, params = {}) { return call(user, `/api/care/${encodeURIComponent(id)}?${query(params)}`); }
async function mutate(user, id, action, extra = {}) { return call(user, "/api/care", { id, action, ...extra }); }
async function allSummaries(user, params = {}) {
  const result = []; let cursor; const visited = new Set();
  do {
    const page = await list(user, { ...params, cursor });
    expect(page.status, 200, "Every cursor page loads successfully");
    result.push(...page.body.threads);
    cursor = page.body.nextCursor;
    check(cursor === null || typeof cursor === "string", "The next cursor is opaque text or null");
    if (cursor) { check(!visited.has(cursor), "Pagination does not repeat a cursor"); visited.add(cursor); }
    check(visited.size < 30, "The fixture list reaches a final page");
  } while (cursor);
  return result;
}
function fixtureThread({ id, memberId = member.id, title = "Generated regression conversation", name = null, status = "awaiting", assigneeId = null, createdAt, updatedAt = createdAt }) {
  return { sql: "INSERT INTO threads (id,member_id,name,category,title,status,assignee_id,created_at,updated_at,version) VALUES (?,?,?,?,?,?,?,?,?,0)", args: [id, memberId, name, "Faith & doubt", title, status, assigneeId, createdAt, updatedAt] };
}
function fixtureMessage(id, threadId, role, body, createdAt) {
  return { sql: "INSERT INTO messages (id,thread_id,role,body,created_at) VALUES (?,?,?,?,?)", args: [id, threadId, role, body, createdAt] };
}

const pagingThreads = [];
const historyId = `page-${run}-000`;
const raceId = `race-${run}`;
const quotaId = `quota-${run}`;
const oldTime = Date.now() - 2 * 3600000;
const historyIds = Array.from({ length: 67 }, (_, i) => `history-${run}-${String(i).padStart(3, "0")}`);

try {
  const fixtures = [];
  for (let i = 0; i < 115; i++) {
    const id = `page-${run}-${String(i).padStart(3, "0")}`;
    const status = ["awaiting", "replied", "closed"][i % 3];
    const assigneeId = i % 3 === 0 ? adviser.id : i % 3 === 1 ? otherAdviser.id : null;
    const title = i === 0 ? `Older searchable thread ${run}` : i === 1 ? `Literal % _ marker ${run}` : `Generated page conversation ${run} ${i}`;
    const name = i % 2 === 0 ? null : "Chosen fixture name";
    pagingThreads.push({ id, status, assigneeId, name });
    fixtures.push(fixtureThread({ id, title, name, status, assigneeId, createdAt: oldTime }));
    if (i !== 0) fixtures.push(fixtureMessage(`initial-${id}`, id, "member", `Generated preview ${i}`, oldTime));
  }
  for (let i = 0; i < historyIds.length; i++) {
    fixtures.push(fixtureMessage(historyIds[i], historyId, i % 2 ? "adviser" : "member", `Generated history message ${i}`, oldTime + Math.floor(i / 3)));
  }
  fixtures.push(fixtureThread({ id: `stranger-private-${run}`, memberId: stranger.id, title: `Another member's private thread ${run}`, createdAt: oldTime }));
  fixtures.push(fixtureThread({ id: raceId, title: `Version regression ${run}`, createdAt: oldTime }));
  fixtures.push(fixtureMessage(`initial-${raceId}`, raceId, "member", "Generated mutation fixture", oldTime));
  fixtures.push(fixtureThread({ id: quotaId, memberId: quotaMember.id, title: `Reply quota fixture ${run}`, createdAt: oldTime }));
  for (let i = 0; i < 19; i++) fixtures.push(fixtureMessage(`quota-message-${run}-${i}`, quotaId, "member", "Generated recent quota message", Date.now()));
  for (let i = 0; i < 9; i++) fixtures.push(fixtureThread({ id: `create-quota-${run}-${i}`, memberId: createQuotaMember.id, title: "Generated create quota fixture", createdAt: Date.now() }));
  await db.batch(fixtures, "write");

  const initial = await list(member);
  expect(initial.status, 200, "The default member inbox loads");
  expect(initial.body.threads.length, 20, "The default inbox page is bounded to twenty summaries");
  check(initial.body.nextCursor, "Older conversations have a next cursor");
  expect((await list(member, { cursor: initial.body.nextCursor, filter: "closed" })).status, 400, "A cursor cannot be reused with another inbox filter");
  check(initial.body.threads.every(t => !Object.hasOwn(t, "messages")), "List pages never include complete message histories");

  const pages = await allSummaries(member, { search: run, limit: 17 });
  const expectedIds = [...pagingThreads.map(t => t.id), raceId].sort().reverse();
  expect(pages.map(t => t.id), expectedIds, "All conversations beyond the previous hundred-thread cap remain reachable, including tied timestamps");
  expect(new Set(pages.map(t => t.id)).size, expectedIds.length, "Stable cursor pagination never duplicates a conversation");
  check(!pages.some(t => t.id === `stranger-private-${run}`), "Pagination never includes another member's conversations");
  expect(pages.find(t => t.id === historyId).lastMessage.id, historyIds.at(-1), "Summaries contain only the correct latest-message preview");
  const search = await list(member, { search: `OLDER SEARCHABLE THREAD ${run}` });
  expect(search.body.threads.map(t => t.id), [historyId], "Server search can find an old conversation outside the initial page and ignores case");
  const literalSearch = await list(member, { search: "%" });
  expect(literalSearch.body.threads.map(t => t.id), [`page-${run}-001`], "Search treats SQL wildcard characters as literal text");

  for (const status of ["awaiting", "replied", "closed"]) {
    const filtered = await allSummaries(adviser, { inbox: true, filter: status, search: `Generated page conversation ${run}`, limit: 19 });
    const wanted = pagingThreads.filter((t, i) => i > 1 && t.status === status).map(t => t.id).sort().reverse();
    expect(filtered.map(t => t.id), wanted, `The ${status} filter applies before pagination`);
  }
  for (const filter of ["mine", "unassigned"]) {
    const filtered = await allSummaries(adviser, { inbox: true, filter, search: `Generated page conversation ${run}`, limit: 19 });
    const wanted = pagingThreads.filter((t, i) => i > 1 && (filter === "mine" ? t.assigneeId === adviser.id : !t.assigneeId)).map(t => t.id).sort().reverse();
    expect(filtered.map(t => t.id), wanted, `The ${filter} assignment filter applies before pagination`);
  }

  for (const limit of [0, 51, "1.5", "invalid"]) {
    expect((await list(member, { limit })).status, 400, `Invalid list limit ${limit} is rejected`);
    expect((await detail(member, historyId, { limit })).status, 400, `Invalid history limit ${limit} is rejected`);
  }
  expect((await list(member, { cursor: "not-a-valid-cursor" })).status, 400, "Malformed list cursors are rejected");
  expect((await detail(member, historyId, { cursor: "not-a-valid-cursor" })).status, 400, "Malformed history cursors are rejected");
  expect((await list(member, { filter: "not-a-filter" })).status, 400, "Unknown filters are rejected");
  expect((await detail(stranger, historyId)).status, 403, "A member cannot open another member's history directly");
  expect((await detail(member, historyId, { inbox: true })).status, 403, "Inbox mode cannot elevate an ordinary member");
  expect((await detail(null, historyId)).status, 401, "History pagination requires authentication");

  const latest = await detail(member, historyId);
  expect(latest.status, 200, "The selected conversation history loads");
  expect(latest.body.messages.map(m => m.id), historyIds.slice(-30), "The first history page contains the latest thirty messages in chronological order");
  expect((await detail(member, raceId, { cursor: latest.body.nextCursor })).status, 400, "A history cursor cannot be reused for another conversation");
  expect((await detail(member, historyId, { cursor: initial.body.nextCursor })).status, 400, "An inbox cursor cannot be used as a history cursor");
  const loadedMessages = [...latest.body.messages];
  let historyCursor = latest.body.nextCursor;
  let historyPages = 1;
  while (historyCursor) {
    const older = await detail(member, historyId, { cursor: historyCursor, limit: 30 });
    expect(older.status, 200, "An older history page loads");
    expect(older.body.thread.lastMessage.id, historyIds.at(-1), "Loading old history keeps the newest preview in the thread summary");
    loadedMessages.unshift(...older.body.messages);
    historyCursor = older.body.nextCursor;
    historyPages++;
    check(historyPages < 10, "History pagination reaches its beginning");
  }
  expect(loadedMessages.map(m => m.id), historyIds, "Loading older message pages preserves all messages in order, including tied timestamps");
  expect(new Set(loadedMessages.map(m => m.id)).size, historyIds.length, "Message pages have no duplicate messages");
  const anonymous = await detail(adviser, historyId, { inbox: true });
  expect(anonymous.body.thread.name, null, "Anonymous history stays anonymous to advisers");
  for (const hidden of [member.id, member.email, "memberId", "assigneeId"]) check(!JSON.stringify(anonymous.body).includes(hidden), `List/detail serialization excludes ${hidden}`);

  let current = (await detail(member, raceId)).body;
  const firstVersion = current.thread.version;
  expect((await mutate(member, raceId, "status", { status: "closed", version: firstVersion })).status, 200, "An up-to-date member can close a conversation");
  expect((await mutate(member, raceId, "reply", { body: "This stale reply must not be saved.", version: firstVersion })).status, 409, "A stale reply cannot reopen a closed conversation");
  current = (await detail(member, raceId)).body;
  expect(current.thread.version, firstVersion + 1, "A successful close increments the version once");
  expect(current.messages.length, 1, "The rejected stale reply did not insert a message");
  expect((await mutate(member, raceId, "status", { status: "awaiting", version: current.thread.version })).status, 200, "The latest version can reopen a conversation");
  current = (await detail(member, raceId)).body;
  const claimVersion = current.thread.version;
  expect((await mutate(adviser, raceId, "claim", { inbox: true, version: claimVersion })).status, 200, "An adviser can claim the current version");
  current = (await detail(adviser, raceId, { inbox: true })).body;
  expect(current.thread.version, claimVersion + 1, "Claiming increments the conversation version");
  const assignedVersion = current.thread.version;
  expect((await mutate(admin, raceId, "release", { inbox: true, version: assignedVersion })).status, 200, "An admin can release the current assignment");
  expect((await mutate(adviser, raceId, "reply", { inbox: true, body: "This former assignee reply must be rejected.", version: assignedVersion })).status, 409, "Releasing an assignment invalidates an adviser's stale reply");
  current = (await detail(member, raceId)).body;
  expect(current.thread.version, assignedVersion + 1, "Releasing increments the version");
  expect(current.messages.length, 1, "A former assignee's stale reply adds no message");
  expect((await mutate(adviser, raceId, "claim", { inbox: true, version: current.thread.version })).status, 200, "An adviser can reclaim the released conversation");
  current = (await detail(member, raceId)).body;
  expect((await mutate(admin, raceId, "claim", { inbox: true, version: current.thread.version })).status, 200, "An admin can take over the current assignment");
  expect((await mutate(adviser, raceId, "reply", { inbox: true, body: "An old assignee must not reply after takeover." })).status, 409, "Assignment authorization is rechecked even for a client without an expected version");

  current = (await detail(member, raceId)).body;
  const beforeRaceVersion = current.thread.version;
  const closeReply = await Promise.all([
    mutate(member, raceId, "reply", { body: "Generated concurrent member reply.", version: beforeRaceVersion }),
    mutate(member, raceId, "status", { status: "closed", version: beforeRaceVersion }),
  ]);
  expect(closeReply.map(r => r.status).sort(), [200, 409], "Only one conflicting reply/close action commits from the same version");
  current = (await detail(member, raceId)).body;
  expect(current.thread.version, beforeRaceVersion + 1, "A conflicting action pair changes the version exactly once");
  expect(current.messages.length, closeReply[0].status === 200 ? 2 : 1, "Only a successfully committed reply creates a message");
  expect(current.thread.status, closeReply[1].status === 200 ? "closed" : "awaiting", "The resulting status matches the committed action");
  if (current.thread.status === "closed") {
    expect((await mutate(member, raceId, "status", { status: "awaiting", version: current.thread.version })).status, 200, "Reopen the fixture for an assignment race");
    current = (await detail(member, raceId)).body;
  }
  expect((await mutate(adviser, raceId, "claim", { inbox: true, version: current.thread.version })).status, 409, "An ordinary adviser cannot take over an admin assignment");
  expect((await mutate(admin, raceId, "release", { inbox: true, version: current.thread.version })).status, 200, "An admin can release its assignment");
  current = (await detail(member, raceId)).body;
  expect((await mutate(adviser, raceId, "claim", { inbox: true, version: current.thread.version })).status, 200, "Assign the fixture for the release/reply race");
  current = (await detail(member, raceId)).body;
  const beforeAssignmentVersion = current.thread.version;
  const beforeAssignmentMessages = current.messages.length;
  const releaseReply = await Promise.all([
    mutate(admin, raceId, "release", { inbox: true, version: beforeAssignmentVersion }),
    mutate(adviser, raceId, "reply", { inbox: true, version: beforeAssignmentVersion, body: "Generated concurrent adviser reply." }),
  ]);
  expect(releaseReply.map(r => r.status).sort(), [200, 409], "Only one conflicting release/reply commits from the same assignment version");
  current = (await detail(member, raceId)).body;
  expect(current.thread.version, beforeAssignmentVersion + 1, "A release/reply race increments the version once");
  expect(current.messages.length, beforeAssignmentMessages + (releaseReply[1].status === 200 ? 1 : 0), "A rejected assignment-race reply inserts no message");
  expect(current.thread.assigned, releaseReply[0].status !== 200, "Assignment state matches the winning operation");

  const quotaReplies = await Promise.all(Array.from({ length: 5 }, (_, i) => mutate(quotaMember, quotaId, "reply", { body: `Generated quota race reply ${i}.` })));
  expect(quotaReplies.map(r => r.status).sort(), [200, 429, 429, 429, 429], "Concurrent replies cannot exceed the per-thread message quota");
  const quotaMessages = await db.execute({ sql: "SELECT count(*) AS total FROM messages WHERE thread_id = ?", args: [quotaId] });
  expect(Number(quotaMessages.rows[0].total), 20, "Exactly one quota-race message was stored");
  const quotaCreates = await Promise.all(Array.from({ length: 5 }, (_, i) => call(createQuotaMember, "/api/care", { action: "create", anonymous: true, category: "Faith & doubt", title: `Generated quota race create ${i}`, body: "Generated quota race concern without personal data." })));
  expect(quotaCreates.map(r => r.status).sort(), [201, 429, 429, 429, 429], "Concurrent creation cannot exceed the per-member hourly quota");
  const quotaThreads = await db.execute({ sql: "SELECT count(*) AS total FROM threads WHERE member_id = ?", args: [createQuotaMember.id] });
  expect(Number(quotaThreads.rows[0].total), 10, "Exactly one quota-race conversation was stored");
} finally {
  const placeholders = fixtureMembers.map(() => "?").join(",");
  await db.batch([
    { sql: `DELETE FROM messages WHERE thread_id IN (SELECT id FROM threads WHERE member_id IN (${placeholders}))`, args: fixtureMembers },
    { sql: `DELETE FROM threads WHERE member_id IN (${placeholders})`, args: fixtureMembers },
  ], "write");
  db.close();
}
console.log(`Passed ${checks} regression checks: paginated lists/history, privacy, filters/search, validation, stale versions, concurrent actions and quotas.`);
