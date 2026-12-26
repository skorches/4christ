import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
export const threads = sqliteTable("threads", {
  id: text("id").primaryKey(), memberId: text("member_id").notNull(), name: text("name"),
  category: text("category").notNull(), title: text("title").notNull(),
  status: text("status").notNull().default("awaiting"), assigneeId: text("assignee_id"),
  version: integer("version").notNull().default(0),
  createdAt: integer("created_at").notNull(), updatedAt: integer("updated_at").notNull(),
}, (t) => [
  index("threads_member_idx").on(t.memberId),
  index("threads_member_updated_idx").on(t.memberId, t.updatedAt, t.id),
  index("threads_updated_idx").on(t.updatedAt, t.id),
  index("threads_assignee_updated_idx").on(t.assigneeId, t.updatedAt, t.id),
]);
export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  threadId: text("thread_id").notNull().references(() => threads.id, { onDelete: "cascade" }),
  role: text("role").notNull(), body: text("body").notNull(), createdAt: integer("created_at").notNull(),
}, (t) => [
  index("messages_thread_idx").on(t.threadId),
  index("messages_thread_created_idx").on(t.threadId, t.createdAt, t.id),
]);
export const team = sqliteTable("team", {
  email: text("email").primaryKey(),
  role: text("role").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
