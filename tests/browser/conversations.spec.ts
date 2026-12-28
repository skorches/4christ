import { test, expect, type Page, type Route } from "@playwright/test";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3102";
const stamp = 1800000000000;
function summary(id: string, title: string, inbox = false) {
  return {
    id, title, category: "Faith & doubt", name: null, status: "awaiting",
    createdAt: stamp, updatedAt: stamp, assigned: false, assignedToMe: false,
    isOwn: !inbox, version: 0,
    lastMessage: { id: `message-${id}`, role: "member", body: `Latest message for ${title}`, createdAt: stamp },
  };
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const a = summary("thread-a", "A conversation about faith");
const b = summary("thread-b", "A conversation about family");
const old = summary("thread-old", "An older conversation");
const team = summary("thread-team", "A care team conversation", true);
type MockOptions = {
  list?: (route: Route, url: URL) => Promise<boolean>;
  detail?: (route: Route, url: URL) => Promise<boolean>;
  post?: (route: Route, body: Record<string, unknown>) => Promise<boolean>;
};
async function reply(route: Route, data: unknown, status = 200) {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
}
async function setup(page: Page, options: MockOptions = {}) {
  const secret = process.env.CARE_BROWSER_SECRET;
  if (!secret) throw new Error("Use the Playwright config to generate a disposable test secret.");
  const token = await encode({ secret, salt: "authjs.session-token", token: { sub: "browser-admin", email: "admin@4christ.test", name: "Test administrator" } });
  await page.context().addCookies([{ name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" }]);
  await page.route("**/api/care**", async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      if (await options.post?.(route, body)) return;
      return reply(route, { ok: true });
    }
    if (url.pathname !== "/api/care") {
      if (await options.detail?.(route, url)) return;
      const id = decodeURIComponent(url.pathname.split("/").at(-1)!);
      const thread = [a, b, old, team].find(t => t.id === id);
      if (!thread) return reply(route, { error: "Not found" }, 404);
      return reply(route, { thread, messages: [thread.lastMessage], nextCursor: null });
    }
    if (await options.list?.(route, url)) return;
    return reply(route, { threads: url.searchParams.get("inbox") === "true" ? [team] : [a, b], nextCursor: null });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome, friend" })).toBeVisible();
}
async function openMemberThread(page: Page, title = a.title) {
  await page.getByRole("button", { name: "My conversations", exact: true }).click();
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).click();
  await expect(page.getByLabel("Continue the conversation")).toBeVisible();
}

test("slow adviser requests cannot overwrite the member inbox", async ({ page }) => {
  const requested = deferred(), release = deferred(), finished = deferred();
  await setup(page, { list: async (route, url) => {
    if (url.searchParams.get("inbox") !== "true") return false;
    requested.resolve();
    await release.promise;
    try { await reply(route, { threads: [team], nextCursor: null }); } catch { /* Aborting obsolete requests is correct. */ }
    finally { finished.resolve(); }
    return true;
  } });
  await page.getByRole("button", { name: "Adviser inbox", exact: true }).click();
  await requested.promise;
  await page.getByRole("button", { name: "My conversations", exact: true }).click();
  await expect(page.locator(".thread-list")).toContainText(a.title);
  release.resolve(); await finished.promise;
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.locator(".thread-list")).not.toContainText(team.title);
  await expect(page.locator(".thread-list")).toContainText(a.title);
});

test("reply drafts survive thread changes without browser storage", async ({ page }) => {
  await setup(page); await openMemberThread(page);
  await page.getByLabel("Continue the conversation").fill("An unsent private draft");
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: b.title, exact: true }) }).click();
  await page.getByLabel("Continue the conversation").fill("A different draft");
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: a.title, exact: true }) }).click();
  await expect(page.getByLabel("Continue the conversation")).toHaveValue("An unsent private draft");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await openMemberThread(page);
  await expect(page.getByLabel("Continue the conversation")).toHaveValue("An unsent private draft");
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(storage).not.toContain("private draft");
});

test("finishing an earlier send cannot erase newer draft text", async ({ page }) => {
  const submitted = deferred(), release = deferred();
  let sent: Record<string, unknown> | undefined;
  await setup(page, { post: async (route, body) => {
    if (body.action !== "reply") return false;
    sent = body; submitted.resolve(); await release.promise;
    await reply(route, { ok: true }); return true;
  } });
  await openMemberThread(page);
  const input = page.getByLabel("Continue the conversation");
  await input.fill("The message being sent");
  await page.getByRole("button", { name: "Send reply", exact: true }).click();
  await submitted.promise;
  const editable = await input.isEnabled();
  if (editable) await input.fill("A new thought while the first message sends");
  release.resolve();
  await expect(page.getByRole("button", { name: "Send reply", exact: true })).toBeVisible();
  await expect(input).toHaveValue(editable ? "A new thought while the first message sends" : "");
  expect(sent?.id).toBe(a.id);
  expect(sent?.body).toBe("The message being sent");
  expect(sent?.version).toBe(0);
});

test("failed sends preserve the draft and show the error", async ({ page }) => {
  await setup(page, { post: async (route, body) => {
    if (body.action !== "reply") return false;
    await reply(route, { error: "The conversation changed. Refresh and try again." }, 409); return true;
  } });
  await openMemberThread(page);
  await page.getByLabel("Continue the conversation").fill("Keep this draft if the server rejects it");
  await page.getByRole("button", { name: "Send reply", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "conversation changed" })).toBeVisible();
  await expect(page.getByLabel("Continue the conversation")).toHaveValue("Keep this draft if the server rejects it");
});

test("conversations and messages can load older pages", async ({ page }) => {
  await setup(page, {
    list: async (route, url) => {
      if (url.searchParams.get("inbox") === "true") return false;
      await reply(route, url.searchParams.has("cursor") ? { threads: [old], nextCursor: null } : { threads: [a], nextCursor: "older-conversations" });
      return true;
    },
    detail: async (route, url) => {
      const earlier = url.searchParams.has("cursor");
      await reply(route, { thread: old, messages: [earlier ? { id: "earlier-message", role: "member", body: "An earlier part of the story", createdAt: stamp - 1000 } : old.lastMessage], nextCursor: earlier ? null : "older-messages" });
      return true;
    },
  });
  await page.getByRole("button", { name: "My conversations", exact: true }).click();
  await page.getByRole("button", { name: "Load older conversations", exact: true }).click();
  await expect(page.locator(".thread-list")).toContainText(old.title);
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: old.title, exact: true }) }).click();
  await page.getByRole("button", { name: "Load older messages", exact: true }).click();
  await expect(page.locator(".message p")).toHaveText(["An earlier part of the story", old.lastMessage.body]);
  await page.screenshot({ path: ".test-runtime/conversation-desktop.png", fullPage: true });
});

test("search requests matching conversations from the server", async ({ page }) => {
  let searched = "";
  await setup(page, { list: async (route, url) => {
    searched = url.searchParams.get("search") ?? "";
    await reply(route, { threads: searched === "older" ? [old] : [a], nextCursor: null });
    return true;
  } });
  await page.getByRole("button", { name: "My conversations", exact: true }).click();
  await page.getByLabel("Find a conversation").fill("older");
  await expect(page.locator(".thread-list")).toContainText(old.title);
  expect(searched).toBe("older");
});

test("a completed send does not reset a different selected conversation", async ({ page }) => {
  const submitted = deferred(), release = deferred();
  await setup(page, { post: async (route, body) => {
    if (body.action !== "reply") return false;
    submitted.resolve(); await release.promise; await reply(route, { ok: true }); return true;
  } });
  await openMemberThread(page);
  await page.getByLabel("Continue the conversation").fill("Send this from the first conversation");
  await page.getByRole("button", { name: "Send reply", exact: true }).click();
  await submitted.promise;
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: b.title, exact: true }) }).click();
  await page.getByLabel("Continue the conversation").fill("Keep the second conversation's draft");
  release.resolve();
  await expect(page.locator(".thread-header h2")).toHaveText(b.title);
  await expect(page.getByLabel("Continue the conversation")).toHaveValue("Keep the second conversation's draft");
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: a.title, exact: true }) }).click();
  await expect(page.getByLabel("Continue the conversation")).toHaveValue("");
});

test("background polling preserves older loaded conversation and message pages", async ({ page }) => {
  await page.clock.install();
  let listRequests = 0;
  await setup(page, {
    list: async (route, url) => {
      listRequests++;
      await reply(route, url.searchParams.has("cursor") ? { threads: [old], nextCursor: null } : { threads: [a], nextCursor: "older-list" });
      return true;
    },
    detail: async (route, url) => {
      const older = url.searchParams.has("cursor");
      await reply(route, { thread: old, messages: [older ? { id: "old-history", role: "member", body: "History retained while polling", createdAt: stamp - 1000 } : old.lastMessage], nextCursor: older ? null : "older-history" });
      return true;
    },
  });
  await page.getByRole("button", { name: "My conversations", exact: true }).click();
  await page.getByRole("button", { name: "Load older conversations", exact: true }).click();
  await page.getByRole("button").filter({ has: page.getByRole("heading", { name: old.title, exact: true }) }).click();
  await page.getByRole("button", { name: "Load older messages", exact: true }).click();
  await expect(page.locator(".message p")).toHaveText(["History retained while polling", old.lastMessage.body]);
  const before = listRequests;
  await page.clock.fastForward(31000);
  await expect.poll(() => listRequests).toBeGreaterThanOrEqual(before + 2);
  await expect(page.locator(".thread-list")).toContainText(old.title);
  await expect(page.locator(".message p")).toHaveText(["History retained while polling", old.lastMessage.body]);
});

test("closed mobile navigation is excluded from keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const sidebar = page.locator(".sidebar");
  const toggle = page.getByRole("button", { name: /navigation/i });
  await expect(sidebar).toHaveAttribute("inert", "");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar).not.toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  await expect(sidebar).toHaveAttribute("inert", "");
  await page.screenshot({ path: ".test-runtime/home-mobile.png", fullPage: true });
});

test("mobile readers can return to the filtered list and resume a draft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "My conversations" }).click();
  await page.getByRole("button", { name: "Awaiting reply", exact: true }).click();
  const search = page.getByLabel("Find a conversation");
  await search.fill("faith");
  const row = page.locator(".thread-preview").filter({ hasText: a.title });
  await row.click();
  await expect(page.locator(".thread-list")).toBeHidden();
  await expect(page.locator(".thread-header h2")).toHaveText(a.title);
  const draft = page.getByLabel("Continue the conversation");
  await draft.fill("I want to continue this later.");
  await page.getByRole("button", { name: "Back to conversations" }).click();
  await expect(search).toHaveValue("faith");
  await expect(page.getByRole("button", { name: "Awaiting reply", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeFocused();
  await row.click();
  await expect(draft).toHaveValue("I want to continue this later.");
});

test("closing a topic draft with only a title asks before discarding it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const topic = page.getByRole("button", { name: /^Faith & doubt/ });
  await topic.click();
  await expect(page.getByLabel("Topic")).toHaveValue("Faith & doubt");
  const title = page.getByLabel("Conversation title");
  await title.fill("A question about faith");
  await page.keyboard.press("Escape");
  const keep = page.getByRole("button", { name: "Keep writing" });
  await expect(keep).toBeFocused();
  await keep.click();
  await expect(title).toHaveValue("A question about faith");
  await expect(title).toBeFocused();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(topic).toBeFocused();
});
