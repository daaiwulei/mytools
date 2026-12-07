import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter } from "./middleware";
import { protectedQuery } from "./access";
import { clearFeishuTokenCache, createTodoTable, listFeishuRecords } from "./feishu";
import { getAppSettings, updateFeishuSettings } from "./queries/settings";
import { decryptSecret, encryptSecret } from "./secrets";

export const settingsRouter = createRouter({
  get: protectedQuery.query(async () => {
    const settings = await getAppSettings();
    return {
      appId: settings?.feishuAppId ?? "",
      appToken: settings?.feishuAppToken ?? "",
      tableId: settings?.feishuTableId ?? "",
      hasSecret: Boolean(settings?.feishuAppSecretEncrypted),
      configured: Boolean(settings?.feishuAppId && settings.feishuAppSecretEncrypted &&
        settings.feishuAppToken && settings.feishuTableId),
    };
  }),

  save: protectedQuery
    .input(z.object({
      appId: z.string().trim().min(1, "请填写 App ID").max(255),
      appSecret: z.string().trim().max(255),
      appToken: z.string().trim().min(1, "请填写多维表格 App Token").max(255),
    }))
    .mutation(async ({ input }) => {
      const existing = await getAppSettings();
      if (!input.appSecret && !existing?.feishuAppSecretEncrypted) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "首次连接需要填写 App Secret" });
      }
      const encrypted = input.appSecret
        ? encryptSecret(input.appSecret)
        : existing!.feishuAppSecretEncrypted!;
      const appSecret = input.appSecret || decryptSecret(existing!.feishuAppSecretEncrypted!);
      const sameBase = existing?.feishuAppToken === input.appToken;
      let tableId = sameBase ? existing?.feishuTableId ?? null : null;

      await updateFeishuSettings({
        feishuAppId: input.appId,
        feishuAppSecretEncrypted: encrypted,
        feishuAppToken: input.appToken,
        feishuTableId: tableId,
      });
      clearFeishuTokenCache();

      const config = { appId: input.appId, appSecret, appToken: input.appToken };
      try {
        if (!tableId) tableId = await createTodoTable(config);
        await updateFeishuSettings({
          feishuAppId: input.appId,
          feishuAppSecretEncrypted: encrypted,
          feishuAppToken: input.appToken,
          feishuTableId: tableId,
        });
        // A real read verifies both record permission and the saved table id.
        await listFeishuRecords({ ...config, tableId });
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error instanceof Error ? error.message : "飞书连接失败，请检查应用权限和参数",
        });
      }
      return { ok: true, tableId };
    }),
});
