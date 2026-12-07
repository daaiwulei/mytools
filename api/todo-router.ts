import { z } from "zod";
import { todoSchema, type Todo } from "@contracts/todos";
import { createRouter } from "./middleware";
import { protectedQuery } from "./access";
import { requireFeishuConfig } from "./feishu-config";
import {
  createFeishuRecord,
  deleteFeishuRecord,
  getFeishuRecord,
  listFeishuRecords,
  recordToTodo,
  updateFeishuRecord,
} from "./feishu";
import {
  deleteTodoRecord,
  findTodoRecord,
  saveTodoRecord,
} from "./queries/settings";

function time(value: string) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function findRemoteByLocalId(localId: string) {
  const mapping = await findTodoRecord(localId);
  if (mapping) {
    const record = await getFeishuRecord(await requireFeishuConfig(), mapping.recordId);
    return { recordId: mapping.recordId, record };
  }
  const config = await requireFeishuConfig();
  const records = await listFeishuRecords(config);
  const match = records.find((record) => recordToTodo(record)?.id === localId);
  if (match) await saveTodoRecord(localId, match.record_id, recordToTodo(match)?.updatedAt ?? "");
  return match ? { recordId: match.record_id, record: match } : null;
}

export const todoRouter = createRouter({
  list: protectedQuery.query(async () => {
    const config = await requireFeishuConfig();
    const records = await listFeishuRecords(config);
    const byId = new Map<string, Todo>();
    for (const record of records) {
      const todo = recordToTodo(record);
      if (!todo) continue;
      const previous = byId.get(todo.id);
      if (!previous || time(todo.updatedAt) >= time(previous.updatedAt)) byId.set(todo.id, todo);
    }
    const todos = [...byId.values()];
    await Promise.all(todos.map((todo) =>
      saveTodoRecord(todo.id, todo.recordId!, todo.updatedAt)
    ));
    return todos;
  }),

  upsert: protectedQuery
    .input(z.object({ todo: todoSchema }))
    .mutation(async ({ input }) => {
      const todo = input.todo;
      const config = await requireFeishuConfig();
      const existing = await findRemoteByLocalId(todo.id);
      if (existing) {
        const remote = recordToTodo(existing.record);
        if (remote && time(remote.updatedAt) > time(todo.updatedAt)) {
          return { status: "conflict" as const, todo: remote };
        }
        await updateFeishuRecord(config, existing.recordId, todo);
        await saveTodoRecord(todo.id, existing.recordId, todo.updatedAt);
        return { status: "applied" as const, todo: { ...todo, recordId: existing.recordId } };
      }
      const created = await createFeishuRecord(config, todo);
      await saveTodoRecord(todo.id, created.record_id, todo.updatedAt);
      return { status: "applied" as const, todo: { ...todo, recordId: created.record_id } };
    }),

  delete: protectedQuery
    .input(z.object({ id: z.string().min(1).max(100), queuedAt: z.string().max(40) }))
    .mutation(async ({ input }) => {
      const config = await requireFeishuConfig();
      const existing = await findRemoteByLocalId(input.id);
      if (!existing) return { status: "applied" as const, todo: null };
      const remote = recordToTodo(existing.record);
      if (remote && time(remote.updatedAt) > time(input.queuedAt)) {
        return { status: "conflict" as const, todo: remote };
      }
      await deleteFeishuRecord(config, existing.recordId);
      await deleteTodoRecord(input.id);
      return { status: "applied" as const, todo: null };
    }),
});
