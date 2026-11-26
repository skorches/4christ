import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { fileURLToPath } from "node:url";

const url = process.env.TURSO_DATABASE_URL;
if (!url) throw new Error("Set TURSO_DATABASE_URL before running migrations.");
if (process.env.VERCEL && url.startsWith("file:")) throw new Error("Vercel requires a hosted database, not a local SQLite file.");
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
try {
  await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../drizzle/", import.meta.url)) });
  console.log("Database migrations applied.");
} finally { client.close(); }
