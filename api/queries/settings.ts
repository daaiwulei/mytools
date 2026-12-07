import { eq } from "drizzle-orm";
import { appSettings, todoRecords } from "@db/schema";
import { getDb } from "./connection";

export function getAppSettings() {
  return getDb().query.appSettings.findFirst({ where: eq(appSettings.id, 1) });
}

export async function updateFeishuSettings(values: {
  feishuAppId: string;
  feishuAppSecretEncrypted: string;
  feishuAppToken: string;
  feishuTableId: string | null;
}) {
  await getDb().insert(appSettings).values({ id: 1, ...values })
    .onDuplicateKeyUpdate({ set: values });
}

export function findTodoRecord(localId: string) {
  return getDb().query.todoRecords.findFirst({
    where: eq(todoRecords.localId, localId),
  });
}

export function findTodoRecordByRemoteId(recordId: string) {
  return getDb().query.todoRecords.findFirst({
    where: eq(todoRecords.recordId, recordId),
  });
}

export async function saveTodoRecord(localId: string, recordId: string, remoteUpdatedAt: string) {
  await getDb().insert(todoRecords).values({ localId, recordId, remoteUpdatedAt })
    .onDuplicateKeyUpdate({ set: { recordId, remoteUpdatedAt } });
}

export async function deleteTodoRecord(localId: string) {
  await getDb().delete(todoRecords).where(eq(todoRecords.localId, localId));
}
