import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

let database: LibSQLDatabase<typeof schema> | undefined;
export function getDb() {
  if (database) return database;
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("TURSO_DATABASE_URL is not configured.");
  if (process.env.VERCEL && url.startsWith("file:")) throw new Error("A hosted Turso database is required on Vercel.");
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  database = drizzle(client, { schema });
  return database;
}
