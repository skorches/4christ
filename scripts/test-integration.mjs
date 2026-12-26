import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const secret = randomBytes(32).toString("base64url");
const runtime = path.join(cwd, ".test-runtime", `run-${Date.now()}`);
await mkdir(runtime, { recursive: true });
const base = "http://127.0.0.1:3101";
const env = {
  ...process.env,
  AUTH_SECRET: secret, CARE_TEST_AUTH_SECRET: secret,
  AUTH_URL: base, AUTH_TRUST_HOST: "true",
  AUTH_GOOGLE_ID: "local-test-client", AUTH_GOOGLE_SECRET: "local-test-provider-secret",
  TURSO_DATABASE_URL: `file:${path.join(runtime, "test.db").replaceAll("\\", "/")}`,
  TURSO_AUTH_TOKEN: "",
  ADMIN_EMAILS: "admin@4christ.test",
  ADVISER_EMAILS: "adviser@4christ.test,second@4christ.test",
  CARE_TEST_URL: base,
};
// Never permit the integration harness to connect to a production database.
delete env.VERCEL;
async function run(file) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { cwd, env, stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error(`${file} exited with ${code}`)));
  });
}
await run("scripts/migrate.mjs");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3101"], { cwd, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
let logs = "";
server.stdout.on("data", chunk => { logs = (logs + chunk.toString()).slice(-12000); });
server.stderr.on("data", chunk => { logs = (logs + chunk.toString()).slice(-12000); });
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error(`Test server exited: ${logs}`);
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(1000) });
      if (response.status === 200) { ready = true; break; }
    } catch { /* Wait for the production server. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error(`Test server did not become ready: ${logs}`);
  await run("scripts/test-care.mjs");
  await run("scripts/test-admin.mjs");
  await run("scripts/test-regressions.mjs");
  console.log("All integration checks passed using encrypted sessions and a disposable SQLite database.");
} catch (error) {
  console.error(logs); throw error;
} finally { server.kill(); }
