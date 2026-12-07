import { authRouter } from "./auth-router";
import { accessRouter } from "./access";
import { settingsRouter } from "./settings-router";
import { todoRouter } from "./todo-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  access: accessRouter,
  settings: settingsRouter,
  todos: todoRouter,
});

export type AppRouter = typeof appRouter;
