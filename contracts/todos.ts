import { z } from "zod";

export const CATEGORIES = ["生活", "家务", "健康", "学习", "工作", "其他"] as const;

const timestamp = z.string().max(40);
const optionalTimestamp = timestamp.optional().or(z.literal(""));

export const todoDraftSchema = z.object({
  title: z.string().trim().min(1, "先写下要做什么吧").max(500),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不正确"),
  category: z.enum(CATEGORIES),
  time: z.string().max(5).regex(/^$|^\d{2}:\d{2}$/, "时间格式不正确"),
  remaining: z.string().max(5000),
});

export const todoSchema = todoDraftSchema.extend({
  id: z.string().min(1).max(100),
  recordId: z.string().max(200).optional(),
  completed: z.boolean(),
  createdAt: timestamp,
  completedAt: optionalTimestamp,
  updatedAt: timestamp,
});

export type Category = (typeof CATEGORIES)[number];
export type TodoDraft = z.infer<typeof todoDraftSchema>;
export type Todo = z.infer<typeof todoSchema>;

export type SyncStatus =
  | "connecting"
  | "synced"
  | "pending"
  | "offline"
  | "error";
