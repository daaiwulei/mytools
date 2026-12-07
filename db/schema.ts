import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  int,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// Only access and Feishu connection settings live in MySQL. Todo content itself
// is stored in Feishu Bitable; todoRecords is just a rebuildable record-id index.
export const appSettings = mysqlTable("app_settings", {
  id: int("id").primaryKey().notNull(),
  passwordHash: text("passwordHash"),
  feishuAppId: varchar("feishuAppId", { length: 255 }),
  feishuAppSecretEncrypted: text("feishuAppSecretEncrypted"),
  feishuAppToken: varchar("feishuAppToken", { length: 255 }),
  feishuTableId: varchar("feishuTableId", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const accessSessions = mysqlTable("access_sessions", {
  tokenHash: varchar("tokenHash", { length: 64 }).primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const todoRecords = mysqlTable("todo_records", {
  localId: varchar("localId", { length: 100 }).primaryKey(),
  recordId: varchar("recordId", { length: 200 }).notNull().unique(),
  remoteUpdatedAt: varchar("remoteUpdatedAt", { length: 40 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AppSettings = typeof appSettings.$inferSelect;
