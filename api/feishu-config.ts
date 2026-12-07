import { TRPCError } from "@trpc/server";
import { getAppSettings } from "./queries/settings";
import { decryptSecret } from "./secrets";
import type { FeishuConfig } from "./feishu";

export async function requireFeishuConfig(): Promise<FeishuConfig & { tableId: string }> {
  const settings = await getAppSettings();
  if (!settings?.feishuAppId || !settings.feishuAppSecretEncrypted ||
      !settings.feishuAppToken || !settings.feishuTableId) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "还没有完成飞书连接设置" });
  }
  try {
    return {
      appId: settings.feishuAppId,
      appSecret: decryptSecret(settings.feishuAppSecretEncrypted),
      appToken: settings.feishuAppToken,
      tableId: settings.feishuTableId,
    };
  } catch {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "飞书密钥无法读取，请重新保存设置" });
  }
}
