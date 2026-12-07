import { createRouter, publicQuery } from "./middleware";
import { getAppSettings } from "./queries/settings";

// This personal deployment intentionally has no access-password gate.
// Feishu credentials remain server-side and encrypted in app_settings.
export const protectedQuery = publicQuery;

export const accessRouter = createRouter({
  status: publicQuery.query(async () => {
    const settings = await getAppSettings();
    return {
      configured: Boolean(
        settings?.feishuAppId &&
        settings.feishuAppSecretEncrypted &&
        settings.feishuAppToken &&
        settings.feishuTableId
      ),
    };
  }),
});
