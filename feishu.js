(function () {
  'use strict';

  const CATEGORIES = ['生活', '家务', '健康', '学习', '工作', '其他'];

  class FeishuError extends Error {
    constructor(message, code) {
      super(message);
      this.name = 'FeishuError';
      this.code = code;
    }
  }

  function text(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return value.map(text).join('');
    if (typeof value === 'object') return text(value.text ?? value.name ?? value.value ?? '');
    return '';
  }

  function toFields(todo) {
    return {
      '记录ID': todo.id,
      '标题': todo.title,
      '日期': todo.date,
      '分类': todo.category,
      '时间': todo.time || '',
      '还差什么／下一步': todo.remaining || '',
      '已完成': Boolean(todo.completed),
      '创建时间': todo.createdAt,
      '完成时间': todo.completedAt || '',
      '更新时间': todo.updatedAt
    };
  }

  function recordToTodo(record) {
    const fields = record.fields || {};
    const id = text(fields['记录ID']).trim();
    const title = text(fields['标题']).trim();
    const date = text(fields['日期']).trim();
    if (!id || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const createdAt = text(fields['创建时间']) || new Date().toISOString();
    const rawCategory = text(fields['分类']);
    return {
      id,
      recordId: record.record_id,
      title,
      date,
      category: CATEGORIES.includes(rawCategory) ? rawCategory : '其他',
      time: text(fields['时间']),
      remaining: text(fields['还差什么／下一步']),
      completed: fields['已完成'] === true || text(fields['已完成']) === 'true',
      createdAt,
      completedAt: text(fields['完成时间']) || '',
      updatedAt: text(fields['更新时间']) || createdAt
    };
  }

  class FeishuClient {
    constructor(config) {
      this.config = config;
      this.root = (config.apiRoot || '/feishu').replace(/\/$/, '');
      this.token = '';
      this.tokenExpiresAt = 0;
      this.tableId = config.tableId || localStorage.getItem(this.tableStorageKey()) || '';
      this.recordMap = new Map();
    }

    tableStorageKey() {
      return `richang-shiguang.table.${this.config.appToken || 'default'}`;
    }

    async parseResponse(response) {
      let body;
      try {
        body = await response.json();
      } catch (error) {
        throw new FeishuError(`飞书代理没有返回有效数据（HTTP ${response.status}）。请确认 _redirects 已上传，并等待 Netlify 部署完成。`);
      }
      if (!response.ok || (typeof body.code === 'number' && body.code !== 0)) {
        const suffix = body.code ? `（${body.code}）` : '';
        throw new FeishuError(`飞书：${body.msg || `请求失败（HTTP ${response.status}）`}${suffix}`, body.code);
      }
      return body;
    }

    async fetchWithTimeout(url, options, milliseconds) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), milliseconds || 20000);
      try {
        return await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
      } catch (error) {
        if (error.name === 'AbortError') throw new FeishuError('连接飞书超时，请稍后重试');
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }

    async getTenantToken() {
      if (this.token && this.tokenExpiresAt > Date.now() + 60000) return this.token;
      const response = await this.fetchWithTimeout(`${this.root}/auth/v3/tenant_access_token/internal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ app_id: this.config.appId, app_secret: this.config.appSecret })
      }, 15000);
      const body = await this.parseResponse(response);
      if (!body.tenant_access_token) throw new FeishuError('飞书没有返回访问凭证');
      this.token = body.tenant_access_token;
      this.tokenExpiresAt = Date.now() + (body.expire || 7200) * 1000;
      return this.token;
    }

    async request(path, options) {
      const token = await this.getTenantToken();
      const response = await this.fetchWithTimeout(`${this.root}${path}`, {
        ...(options || {}),
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=utf-8',
          ...((options && options.headers) || {})
        }
      });
      return this.parseResponse(response);
    }

    async ensureTable() {
      if (this.tableId) return this.tableId;
      const appToken = encodeURIComponent(this.config.appToken);
      const body = await this.request(`/bitable/v1/apps/${appToken}/tables?page_size=100`);
      const tables = (body.data && body.data.items) || [];
      const existing = tables.find((table) => table.name === '日常拾光');
      if (existing) {
        this.tableId = existing.table_id;
      } else {
        const created = await this.request(`/bitable/v1/apps/${appToken}/tables`, {
          method: 'POST',
          body: JSON.stringify({
            table: {
              name: '日常拾光',
              default_view_name: '全部记录',
              fields: [
                { field_name: '记录ID', type: 1 },
                { field_name: '标题', type: 1 },
                { field_name: '日期', type: 1 },
                { field_name: '分类', type: 1 },
                { field_name: '时间', type: 1 },
                { field_name: '还差什么／下一步', type: 1 },
                { field_name: '已完成', type: 7 },
                { field_name: '创建时间', type: 1 },
                { field_name: '完成时间', type: 1 },
                { field_name: '更新时间', type: 1 }
              ]
            }
          })
        });
        if (!created.data || !created.data.table_id) throw new FeishuError('飞书没有返回数据表 ID');
        this.tableId = created.data.table_id;
      }
      localStorage.setItem(this.tableStorageKey(), this.tableId);
      return this.tableId;
    }

    recordsPath(suffix) {
      const appToken = encodeURIComponent(this.config.appToken);
      const tableId = encodeURIComponent(this.tableId);
      return `/bitable/v1/apps/${appToken}/tables/${tableId}/records${suffix || ''}`;
    }

    async listRecords() {
      await this.ensureTable();
      const records = [];
      let pageToken = '';
      do {
        const query = new URLSearchParams({ page_size: '500' });
        if (pageToken) query.set('page_token', pageToken);
        const body = await this.request(`${this.recordsPath()}?${query}`);
        const data = body.data || {};
        records.push(...(data.items || []));
        pageToken = data.has_more ? (data.page_token || '') : '';
        if (data.has_more && !pageToken) throw new FeishuError('飞书分页响应缺少 page_token');
      } while (pageToken);

      const todos = records.map(recordToTodo).filter(Boolean);
      this.recordMap = new Map(todos.map((todo) => [todo.id, todo]));
      return todos;
    }

    async upsert(todo) {
      await this.ensureTable();
      const known = this.recordMap.get(todo.id);
      const recordId = todo.recordId || (known && known.recordId);
      let saved;
      if (recordId) {
        const body = await this.request(this.recordsPath(`/${encodeURIComponent(recordId)}`), {
          method: 'PUT',
          body: JSON.stringify({ fields: toFields(todo) })
        });
        saved = recordToTodo(body.data && body.data.record ? body.data.record : { record_id: recordId, fields: toFields(todo) });
      } else {
        const body = await this.request(this.recordsPath(), {
          method: 'POST',
          body: JSON.stringify({ fields: toFields(todo) })
        });
        if (!body.data || !body.data.record) throw new FeishuError('飞书没有返回新增记录');
        saved = recordToTodo(body.data.record);
      }
      if (!saved) throw new FeishuError('飞书返回的记录格式不完整');
      this.recordMap.set(saved.id, saved);
      return saved;
    }

    async remove(todoId) {
      await this.ensureTable();
      const known = this.recordMap.get(todoId);
      if (!known || !known.recordId) return;
      await this.request(this.recordsPath(`/${encodeURIComponent(known.recordId)}`), { method: 'DELETE' });
      this.recordMap.delete(todoId);
    }
  }

  window.FeishuClient = FeishuClient;
  window.FeishuError = FeishuError;
})();
