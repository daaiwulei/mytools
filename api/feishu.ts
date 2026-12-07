import type { Todo } from "@contracts/todos";
import { CATEGORIES } from "@contracts/todos";

// The override is only for local integration tests; production uses Feishu by default.
const API_ROOT = process.env.FEISHU_API_ROOT || "https://open.feishu.cn/open-apis";

export interface FeishuConfig {
  appId: string;
  appSecret: string;
  appToken: string;
  tableId?: string | null;
}

export interface FeishuRecord {
  record_id: string;
  fields: Record<string, unknown>;
}

interface FeishuEnvelope<T> {
  code?: number;
  msg?: string;
  data?: T;
  tenant_access_token?: string;
  expire?: number;
}

export class FeishuError extends Error {
  readonly code?: number;

  constructor(message: string, code?: number) {
    super(message);
    this.name = "FeishuError";
    this.code = code;
  }
}

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

export function clearFeishuTokenCache() {
  tokenCache = null;
}

async function parseResponse<T>(response: Response): Promise<FeishuEnvelope<T>> {
  let body: FeishuEnvelope<T>;
  try {
    body = await response.json() as FeishuEnvelope<T>;
  } catch {
    throw new FeishuError(`飞书返回了无法识别的响应（HTTP ${response.status}）`);
  }
  if (!response.ok || (typeof body.code === "number" && body.code !== 0)) {
    const message = body.msg || `飞书请求失败（HTTP ${response.status}）`;
    throw new FeishuError(`飞书：${message}${body.code ? `（${body.code}）` : ""}`, body.code);
  }
  return body;
}

async function getTenantToken(config: FeishuConfig) {
  const key = `${config.appId}:${config.appSecret}`;
  if (tokenCache && tokenCache.key === key && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }
  const response = await fetch(`${API_ROOT}/auth/v3/tenant_access_token/internal`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ app_id: config.appId, app_secret: config.appSecret }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await parseResponse<never>(response);
  if (!body.tenant_access_token) throw new FeishuError("飞书没有返回访问凭证");
  tokenCache = {
    key,
    token: body.tenant_access_token,
    expiresAt: Date.now() + (body.expire ?? 7200) * 1000,
  };
  return body.tenant_access_token;
}

async function request<T>(config: FeishuConfig, path: string, init: RequestInit = {}) {
  const token = await getTenantToken(config);
  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=utf-8",
      ...init.headers,
    },
    signal: AbortSignal.timeout(20_000),
  });
  return parseResponse<T>(response);
}

export async function createTodoTable(config: FeishuConfig) {
  const body = await request<{ table_id: string }>(config, `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables`, {
    method: "POST",
    body: JSON.stringify({
      table: {
        name: "日常拾光",
        default_view_name: "全部记录",
        fields: [
          { field_name: "记录ID", type: 1 },
          { field_name: "标题", type: 1 },
          { field_name: "日期", type: 1 },
          { field_name: "分类", type: 1 },
          { field_name: "时间", type: 1 },
          { field_name: "还差什么／下一步", type: 1 },
          { field_name: "已完成", type: 7 },
          { field_name: "创建时间", type: 1 },
          { field_name: "完成时间", type: 1 },
          { field_name: "更新时间", type: 1 },
        ],
      },
    }),
  });
  if (!body.data?.table_id) throw new FeishuError("飞书没有返回数据表 ID");
  return body.data.table_id;
}

export async function listFeishuRecords(config: FeishuConfig & { tableId: string }) {
  const records: FeishuRecord[] = [];
  let pageToken = "";
  do {
    const query = new URLSearchParams({ page_size: "500" });
    if (pageToken) query.set("page_token", pageToken);
    const body = await request<{
      items?: FeishuRecord[];
      has_more?: boolean;
      page_token?: string;
    }>(config, `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(config.tableId)}/records?${query}`);
    records.push(...(body.data?.items ?? []));
    pageToken = body.data?.has_more ? body.data.page_token ?? "" : "";
    if (body.data?.has_more && !pageToken) throw new FeishuError("飞书分页响应缺少 page_token");
  } while (pageToken);
  return records;
}

export async function getFeishuRecord(config: FeishuConfig & { tableId: string }, recordId: string) {
  const body = await request<{ record: FeishuRecord }>(config,
    `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(config.tableId)}/records/${encodeURIComponent(recordId)}`,
  );
  if (!body.data?.record) throw new FeishuError("飞书没有返回这条记录");
  return body.data.record;
}

export async function createFeishuRecord(config: FeishuConfig & { tableId: string }, todo: Todo) {
  const body = await request<{ record: FeishuRecord }>(config,
    `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(config.tableId)}/records`,
    { method: "POST", body: JSON.stringify({ fields: toFields(todo) }) },
  );
  if (!body.data?.record?.record_id) throw new FeishuError("飞书没有返回记录 ID");
  return body.data.record;
}

export async function updateFeishuRecord(config: FeishuConfig & { tableId: string }, recordId: string, todo: Todo) {
  const body = await request<{ record: FeishuRecord }>(config,
    `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(config.tableId)}/records/${encodeURIComponent(recordId)}`,
    { method: "PUT", body: JSON.stringify({ fields: toFields(todo) }) },
  );
  return body.data?.record;
}

export async function deleteFeishuRecord(config: FeishuConfig & { tableId: string }, recordId: string) {
  await request<{ deleted?: boolean }>(config,
    `/bitable/v1/apps/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(config.tableId)}/records/${encodeURIComponent(recordId)}`,
    { method: "DELETE" },
  );
}

function toFields(todo: Todo) {
  return {
    "记录ID": todo.id,
    "标题": todo.title,
    "日期": todo.date,
    "分类": todo.category,
    "时间": todo.time,
    "还差什么／下一步": todo.remaining,
    "已完成": todo.completed,
    "创建时间": todo.createdAt,
    "完成时间": todo.completedAt ?? "",
    "更新时间": todo.updatedAt,
  };
}

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(text).join("");
  if (typeof value === "object") {
    const item = value as Record<string, unknown>;
    return text(item.text ?? item.name ?? item.value ?? "");
  }
  return "";
}

export function recordToTodo(record: FeishuRecord): Todo | null {
  const fields = record.fields ?? {};
  const id = text(fields["记录ID"]).trim();
  const title = text(fields["标题"]).trim();
  const date = text(fields["日期"]).trim();
  if (!id || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const createdAt = text(fields["创建时间"]) || new Date().toISOString();
  const completed = fields["已完成"] === true || text(fields["已完成"]) === "true";
  const completedAt = text(fields["完成时间"]) || undefined;
  const rawCategory = text(fields["分类"]) as Todo["category"];
  return {
    id,
    recordId: record.record_id,
    title,
    date,
    category: CATEGORIES.includes(rawCategory) ? rawCategory : "其他",
    time: text(fields["时间"]),
    remaining: text(fields["还差什么／下一步"]),
    completed,
    createdAt,
    completedAt,
    updatedAt: text(fields["更新时间"]) || createdAt,
  };
}
