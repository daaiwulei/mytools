(function () {
  'use strict';

  const config = window.DAILY_LIGHT_CONFIG || {};
  const configured = Boolean(config.appId && config.appSecret && config.appToken);
  const STORAGE_KEY = 'richang-shiguang.static.todos.v1';
  const LEGACY_STORAGE_KEY = 'richang-shiguang.todos.v1';
  const OUTBOX_KEY = 'richang-shiguang.static.outbox.v1';
  const LEGACY_OUTBOX_KEY = 'richang-shiguang.outbox.v1';
  const MIGRATION_KEY = 'richang-shiguang.static.migrated.v1';
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function toKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function parseKey(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }

  function addDays(key, amount) {
    const date = parseKey(key);
    date.setDate(date.getDate() + amount);
    return toKey(date);
  }

  function startOfWeek(key) {
    const date = parseKey(key);
    const day = date.getDay() || 7;
    date.setDate(date.getDate() - day + 1);
    return toKey(date);
  }

  function weekDates(weekStart) {
    return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  }

  function makeId() {
    return crypto.randomUUID ? crypto.randomUUID() : `todo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[character]);
  }

  function timeValue(value) {
    const parsed = Date.parse(value || '');
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function sampleTodos() {
    const today = toKey(new Date());
    const now = new Date().toISOString();
    return [
      { id: 'sample-water', title: '给家里的绿植浇水', date: today, category: '生活', time: '08:30', remaining: '检查一下盆底有没有积水', completed: true, createdAt: now, completedAt: now, updatedAt: now },
      { id: 'sample-breakfast', title: '准备本周的早餐', date: today, category: '家务', time: '18:00', remaining: '还差燕麦和牛奶，下班路上顺便买', completed: false, createdAt: now, completedAt: '', updatedAt: now },
      { id: 'sample-reading', title: '读完第三章', date: addDays(today, -1), category: '学习', time: '', remaining: '把有启发的两段话抄下来', completed: true, createdAt: now, completedAt: now, updatedAt: now },
      { id: 'sample-balcony', title: '整理阳台', date: today, category: '家务', time: '', remaining: '先清空纸箱，再决定哪些工具留下', completed: false, createdAt: now, completedAt: '', updatedAt: now }
    ];
  }

  function readJson(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function loadTodos() {
    const saved = readJson(STORAGE_KEY, null) || readJson(LEGACY_STORAGE_KEY, null);
    if (!Array.isArray(saved)) return sampleTodos();
    return saved.map((todo) => ({
      ...todo,
      time: todo.time || '',
      remaining: todo.remaining || '',
      completed: Boolean(todo.completed),
      createdAt: todo.createdAt || new Date().toISOString(),
      completedAt: todo.completedAt || '',
      updatedAt: todo.updatedAt || todo.createdAt || new Date().toISOString()
    }));
  }

  function loadOutbox() {
    const saved = readJson(OUTBOX_KEY, null) || readJson(LEGACY_OUTBOX_KEY, null);
    return Array.isArray(saved) ? saved : [];
  }

  const today = toKey(new Date());
  const state = {
    todos: loadTodos(),
    outbox: loadOutbox(),
    selectedDate: today,
    weekStart: startOfWeek(today),
    view: 'daily',
    filter: 'all',
    expanded: new Set(),
    syncing: false,
    syncAgain: false,
    error: '',
    synced: false
  };
  let client = configured ? new window.FeishuClient(config) : null;
  let toastTimer;

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.todos));
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(state.outbox));
  }

  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('is-visible'), 2600);
  }

  function dayTodos(date) {
    return state.todos.filter((todo) => todo.date === date).sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
      return timeValue(a.createdAt) - timeValue(b.createdAt);
    });
  }

  function renderHeader() {
    let label = '本机记录';
    if (!navigator.onLine) label = '离线可用';
    else if (state.syncing) label = '正在同步';
    else if (state.outbox.length) label = `待同步 ${state.outbox.length}`;
    else if (state.error) label = '同步未完成';
    else if (state.synced && configured) label = '飞书已同步';
    $('#sync-label').textContent = label;
    $('#sync-button').classList.toggle('is-spinning', state.syncing);
    $('#sync-button').disabled = state.syncing;
    $('#setup-banner').hidden = configured;
    $('#error-banner').hidden = !state.error;
    $('#error-banner').textContent = state.error ? `${state.error}。当前仍可使用本机记录，恢复后可点击右上角同步。` : '';
  }

  function taskHtml(todo) {
    const id = escapeHtml(todo.id);
    const expanded = state.expanded.has(todo.id);
    const remaining = todo.remaining.trim();
    return `<article class="task-item ${todo.completed ? 'is-complete' : ''}">
      <div class="task-row">
        <button class="check-button" type="button" data-action="toggle" data-id="${id}" aria-pressed="${todo.completed}" aria-label="${todo.completed ? '标记为未完成' : '标记为已完成'}：${escapeHtml(todo.title)}">
          <span class="check-mark"><svg class="icon"><use href="#i-check"/></svg></span>
        </button>
        <button class="task-expand-button" type="button" data-action="details" data-id="${id}" aria-expanded="${expanded}">
          <span class="task-title">${escapeHtml(todo.title)}</span>
          <span class="task-meta"><span>${escapeHtml(todo.category)}</span>${todo.time ? `<span>${escapeHtml(todo.time)}</span>` : ''}${!todo.completed && remaining ? '<span class="needs-step">还有下一步</span>' : ''}</span>
        </button>
        <button class="icon-button edit-task" type="button" data-action="edit" data-id="${id}" aria-label="编辑：${escapeHtml(todo.title)}"><svg class="icon"><use href="#i-edit"/></svg></button>
      </div>
      ${expanded ? `<div class="task-details"><span class="remaining-label">还差什么／下一步</span><p>${escapeHtml(remaining || '没有补充，可以直接完成这件事。')}</p><button class="text-button" type="button" data-action="tomorrow" data-id="${id}">移到明天</button></div>` : ''}
    </article>`;
  }

  function emptyHtml() {
    return `<div class="empty-state"><svg class="icon"><use href="#i-spark"/></svg><h3>这一天还很轻</h3><p>写下一件小事，也写清楚它的下一步。</p><button class="text-button" type="button" data-action="empty-add">记一件事</button></div>`;
  }

  function renderDaily() {
    const all = dayTodos(state.selectedDate);
    const completed = all.filter((todo) => todo.completed).length;
    const pending = all.length - completed;
    const date = parseKey(state.selectedDate);
    const isToday = state.selectedDate === toKey(new Date());
    $('#daily-title').textContent = isToday ? '今天' : `${date.getMonth() + 1}月${date.getDate()}日`;
    $('#daily-subtitle').textContent = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(date);
    $('#day-picker').value = state.selectedDate;
    $('#day-completed').textContent = completed;
    $('#day-total').textContent = `/${all.length}`;
    const rate = all.length ? completed / all.length : 0;
    $('#progress-circle').style.strokeDashoffset = String(301.59 * (1 - rate));
    $('#pending-summary').textContent = pending ? `${pending} 件待完成` : (all.length ? '全部完成了' : '没有待办');
    $('#filter-all-count').textContent = all.length;
    $('#filter-pending-count').textContent = pending;
    $('#filter-completed-count').textContent = completed;

    const currentWeek = startOfWeek(state.selectedDate);
    $('#week-strip').innerHTML = weekDates(currentWeek).map((key) => {
      const day = parseKey(key);
      const items = dayTodos(key);
      const hasPending = items.some((todo) => !todo.completed);
      return `<button type="button" class="${key === state.selectedDate ? 'is-selected' : ''}" data-action="select-day" data-date="${key}" aria-pressed="${key === state.selectedDate}" aria-label="${key}，${items.length} 件事">
        <span>${new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(day).replace('周', '')}</span><strong>${day.getDate()}</strong><i class="${hasPending ? 'has-pending' : ''}"></i>
      </button>`;
    }).join('');

    const filtered = all.filter((todo) => state.filter === 'all' || (state.filter === 'completed' ? todo.completed : !todo.completed));
    $('#task-list').innerHTML = filtered.length ? filtered.map(taskHtml).join('') : emptyHtml();
    const hasSamples = state.todos.some((todo) => todo.id.startsWith('sample-'));
    $('#sample-note').hidden = !hasSamples;
  }

  function renderWeekly() {
    const dates = weekDates(state.weekStart);
    const end = dates[6];
    const items = state.todos.filter((todo) => todo.date >= dates[0] && todo.date <= end);
    const completed = items.filter((todo) => todo.completed).length;
    const pending = items.length - completed;
    const rate = items.length ? Math.round(completed / items.length * 100) : 0;
    const startDate = parseKey(dates[0]);
    const endDate = parseKey(end);
    $('#week-range').textContent = `${startDate.getMonth() + 1}月${startDate.getDate()}日 — ${endDate.getMonth() + 1}月${endDate.getDate()}日`;
    $('#week-rate').textContent = rate;
    $('#week-total').innerHTML = `${items.length}<small>件</small>`;
    $('#week-completed').innerHTML = `${completed}<small>件</small>`;
    $('#week-pending').innerHTML = `${pending}<small>件</small>`;
    $('#week-rate-note').textContent = items.length ? (pending ? `还有 ${pending} 件事，留着下一步就好。` : '这一周的事情都有着落了。') : '这一周还没有记录。';

    $('#week-chart').innerHTML = dates.map((key) => {
      const daily = dayTodos(key);
      const done = daily.filter((todo) => todo.completed).length;
      const ratio = daily.length ? done / daily.length : 0;
      const day = parseKey(key);
      return `<button type="button" data-action="open-day" data-date="${key}" aria-label="查看 ${key}，完成 ${done} 件，共 ${daily.length} 件">
        <span class="bar-value">${done}/${daily.length}</span><span class="bar-track"><i style="transform:scaleY(${ratio})"></i></span><span class="bar-day ${key === toKey(new Date()) ? 'is-today' : ''}">${new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(day)}</span><small>${day.getDate()}日</small>
      </button>`;
    }).join('');

    const nextSteps = items.filter((todo) => !todo.completed).sort((a, b) => a.date.localeCompare(b.date));
    $('#next-steps-count').textContent = `${nextSteps.length} 件`;
    $('#next-steps-list').innerHTML = nextSteps.length ? nextSteps.map((todo) => {
      const id = escapeHtml(todo.id);
      return `<article class="pending-item">
        <button class="check-button small" type="button" data-action="toggle" data-id="${id}" aria-pressed="false" aria-label="完成：${escapeHtml(todo.title)}"><span class="check-mark"><svg class="icon"><use href="#i-check"/></svg></span></button>
        <button class="pending-content" type="button" data-action="edit" data-id="${id}"><span class="pending-date">${escapeHtml(todo.date.slice(5).replace('-', '月'))}日 · ${escapeHtml(todo.category)}</span><strong>${escapeHtml(todo.title)}</strong><p>${escapeHtml(todo.remaining || '没有补充下一步')}</p></button>
        <button class="icon-button pending-open" type="button" data-action="edit" data-id="${id}" aria-label="编辑：${escapeHtml(todo.title)}"><svg class="icon"><use href="#i-right"/></svg></button>
      </article>`;
    }).join('') : `<div class="week-empty"><svg class="icon"><use href="#i-check"/></svg><h3>${items.length ? '没有遗留事项' : '静待生活发生'}</h3><p>${items.length ? '本周记录的事情都完成了。' : '回到每日记录，写下这一周的第一件事。'}</p></div>`;
  }

  function render() {
    renderHeader();
    renderDaily();
    renderWeekly();
  }

  function findTodo(id) {
    return state.todos.find((todo) => todo.id === id);
  }

  function selectDate(key) {
    state.selectedDate = key;
    state.weekStart = startOfWeek(key);
    state.filter = 'all';
    $$('.task-filters button').forEach((button) => {
      const active = button.dataset.filter === 'all';
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    render();
  }

  function switchView(view) {
    state.view = view;
    $('#daily-view').hidden = view !== 'daily';
    $('#weekly-view').hidden = view !== 'weekly';
    $$('.bottom-nav button').forEach((button) => {
      const active = button.dataset.view === view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openDialog(id) {
    const dialog = $('#task-dialog');
    const form = $('#task-form');
    form.reset();
    const todo = id ? findTodo(id) : null;
    $('#todo-id').value = todo ? todo.id : '';
    $('#dialog-title').textContent = todo ? '编辑这件事' : '记一件事';
    $('#todo-title-input').value = todo ? todo.title : '';
    $('#todo-date').value = todo ? todo.date : state.selectedDate;
    $('#todo-time').value = todo ? todo.time : '';
    $('#todo-category').value = todo ? todo.category : '生活';
    $('#todo-remaining').value = todo ? todo.remaining : '';
    $('#delete-task').hidden = !todo;
    if (!dialog.open) dialog.showModal();
    requestAnimationFrame(() => $('#todo-title-input').focus());
  }

  function closeDialog() {
    if ($('#task-dialog').open) $('#task-dialog').close();
  }

  function enqueueUpsert(todo) {
    if (todo.id.startsWith('sample-')) return;
    state.outbox = state.outbox.filter((operation) => (operation.kind === 'upsert' ? operation.todo.id : operation.id) !== todo.id);
    state.outbox.push({ operationId: makeId(), kind: 'upsert', todo, queuedAt: new Date().toISOString() });
  }

  function saveTodo(event) {
    event.preventDefault();
    const title = $('#todo-title-input').value.trim();
    const date = $('#todo-date').value;
    if (!title) {
      $('#todo-title-input').focus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      $('#todo-date').focus();
      return;
    }
    const originalId = $('#todo-id').value;
    const existing = originalId ? findTodo(originalId) : null;
    const isExistingCloudRecord = existing && !existing.id.startsWith('sample-');
    const now = new Date().toISOString();
    const todo = {
      id: isExistingCloudRecord ? existing.id : makeId(),
      recordId: isExistingCloudRecord ? existing.recordId : undefined,
      title,
      date,
      category: $('#todo-category').value,
      time: $('#todo-time').value,
      remaining: $('#todo-remaining').value.trim(),
      completed: isExistingCloudRecord ? existing.completed : false,
      createdAt: isExistingCloudRecord ? existing.createdAt : now,
      completedAt: isExistingCloudRecord ? existing.completedAt : '',
      updatedAt: now
    };
    state.todos = state.todos.filter((item) => item.id !== originalId && item.id !== todo.id).concat(todo);
    enqueueUpsert(todo);
    state.selectedDate = todo.date;
    state.weekStart = startOfWeek(todo.date);
    state.error = '';
    persist();
    closeDialog();
    render();
    toast(configured ? '已保存，正在同步飞书' : '已保存到本机');
    void syncNow(false);
  }

  function toggleTodo(id) {
    const existing = findTodo(id);
    if (!existing) return;
    const now = new Date().toISOString();
    const todo = { ...existing, completed: !existing.completed, completedAt: !existing.completed ? now : '', updatedAt: now };
    state.todos = state.todos.map((item) => item.id === id ? todo : item);
    enqueueUpsert(todo);
    state.error = '';
    persist();
    render();
    void syncNow(false);
  }

  function moveToTomorrow(id) {
    const existing = findTodo(id);
    if (!existing) return;
    const tomorrow = addDays(toKey(new Date()), 1);
    const now = new Date().toISOString();
    const todo = { ...existing, date: tomorrow, completed: false, completedAt: '', updatedAt: now };
    state.todos = state.todos.map((item) => item.id === id ? todo : item);
    state.expanded.delete(id);
    enqueueUpsert(todo);
    state.error = '';
    persist();
    render();
    toast(`已移到明天（${tomorrow.slice(5).replace('-', '月')}日）`);
    void syncNow(false);
  }

  function deleteTodo(id) {
    const existing = findTodo(id);
    if (!existing) return;
    if (!window.confirm(`确定删除“${existing.title}”吗？`)) return;
    state.todos = state.todos.filter((todo) => todo.id !== id);
    const hadPendingOperation = state.outbox.some((operation) => (operation.kind === 'upsert' ? operation.todo.id : operation.id) === id);
    state.outbox = state.outbox.filter((operation) => (operation.kind === 'upsert' ? operation.todo.id : operation.id) !== id);
    if (!existing.id.startsWith('sample-') && (existing.recordId || !hadPendingOperation)) {
      state.outbox.push({ operationId: makeId(), kind: 'delete', id, queuedAt: new Date().toISOString() });
    }
    state.expanded.delete(id);
    state.error = '';
    persist();
    closeDialog();
    render();
    toast('记录已删除');
    void syncNow(false);
  }

  function mergeRemote(remote) {
    const map = new Map(remote.map((todo) => [todo.id, todo]));
    state.outbox.forEach((operation) => {
      if (operation.kind === 'upsert') map.set(operation.todo.id, operation.todo);
      else map.delete(operation.id);
    });
    state.todos.filter((todo) => todo.id.startsWith('sample-')).forEach((sample) => {
      if (!map.has(sample.id)) map.set(sample.id, sample);
    });
    state.todos = Array.from(map.values());
    persist();
  }

  function removeOperation(operationId) {
    state.outbox = state.outbox.filter((operation) => operation.operationId !== operationId);
  }

  async function flushOperation(operation) {
    if (operation.kind === 'upsert') {
      const remote = client.recordMap.get(operation.todo.id);
      if (remote && timeValue(remote.updatedAt) > timeValue(operation.todo.updatedAt)) {
        const hasNewerOperation = state.outbox.some((item) => item.operationId !== operation.operationId && item.kind === 'upsert' && item.todo.id === remote.id);
        if (!hasNewerOperation) {
          state.todos = state.todos.filter((todo) => todo.id !== remote.id).concat(remote);
        }
      } else {
        const saved = await client.upsert({ ...operation.todo, recordId: operation.todo.recordId || (remote && remote.recordId) });
        state.todos = state.todos.map((todo) => {
          if (todo.id !== saved.id) return todo;
          return todo.updatedAt === operation.todo.updatedAt ? saved : { ...todo, recordId: saved.recordId };
        });
        if (!state.todos.some((todo) => todo.id === saved.id)) state.todos.push(saved);
      }
    } else {
      const remote = client.recordMap.get(operation.id);
      const hasNewerUpsert = state.outbox.some((item) => item.operationId !== operation.operationId && item.kind === 'upsert' && item.todo.id === operation.id);
      if (remote && timeValue(remote.updatedAt) > timeValue(operation.queuedAt) && !hasNewerUpsert) {
        state.todos = state.todos.filter((todo) => todo.id !== remote.id).concat(remote);
      } else {
        await client.remove(operation.id);
      }
    }
    removeOperation(operation.operationId);
    persist();
  }

  async function syncNow(manual) {
    if (!configured) {
      if (manual) toast('请先在 config.js 填写三项飞书配置');
      return;
    }
    if (!navigator.onLine) {
      state.error = '当前离线';
      renderHeader();
      if (manual) toast('当前离线，记录已保存在本机');
      return;
    }
    if (state.syncing) {
      state.syncAgain = true;
      return;
    }
    state.syncing = true;
    state.error = '';
    renderHeader();

    try {
      const remote = await client.listRecords();
      if (!localStorage.getItem(MIGRATION_KEY)) {
        const remoteIds = new Set(remote.map((todo) => todo.id));
        const queuedIds = new Set(state.outbox.map((operation) => operation.kind === 'upsert' ? operation.todo.id : operation.id));
        state.todos.filter((todo) => !todo.id.startsWith('sample-') && !todo.recordId && !remoteIds.has(todo.id) && !queuedIds.has(todo.id)).forEach(enqueueUpsert);
        localStorage.setItem(MIGRATION_KEY, 'done');
      }
      mergeRemote(remote);

      const snapshot = [...state.outbox];
      for (const operation of snapshot) {
        if (!navigator.onLine) throw new Error('当前离线');
        const current = state.outbox.find((item) => item.operationId === operation.operationId);
        if (current) await flushOperation(current);
      }

      const refreshed = await client.listRecords();
      mergeRemote(refreshed);
      state.synced = true;
      state.error = '';
      if (manual) toast(state.outbox.length ? '部分记录仍待同步' : '飞书同步完成');
    } catch (error) {
      state.error = error && error.message ? error.message : '暂时无法连接飞书';
      if (manual) toast('同步未完成，本机记录没有丢失');
    } finally {
      state.syncing = false;
      persist();
      render();
      if (state.syncAgain) {
        state.syncAgain = false;
        setTimeout(() => void syncNow(false), 300);
      }
    }
  }

  $('#add-button').addEventListener('click', () => openDialog());
  $('#sync-button').addEventListener('click', () => void syncNow(true));
  $('#close-dialog').addEventListener('click', closeDialog);
  $('#cancel-dialog').addEventListener('click', closeDialog);
  $('#task-form').addEventListener('submit', saveTodo);
  $('#delete-task').addEventListener('click', () => deleteTodo($('#todo-id').value));
  $('#task-dialog').addEventListener('click', (event) => {
    if (event.target === $('#task-dialog')) closeDialog();
  });
  $('#previous-day').addEventListener('click', () => selectDate(addDays(state.selectedDate, -1)));
  $('#next-day').addEventListener('click', () => selectDate(addDays(state.selectedDate, 1)));
  $('#today-button').addEventListener('click', () => selectDate(toKey(new Date())));
  $('#day-picker').addEventListener('change', (event) => {
    if (event.target.value) selectDate(event.target.value);
  });
  $('#previous-week').addEventListener('click', () => {
    state.weekStart = addDays(state.weekStart, -7);
    renderWeekly();
  });
  $('#next-week').addEventListener('click', () => {
    state.weekStart = addDays(state.weekStart, 7);
    renderWeekly();
  });
  $('#this-week-button').addEventListener('click', () => {
    state.weekStart = startOfWeek(toKey(new Date()));
    renderWeekly();
  });
  $('#clear-samples').addEventListener('click', () => {
    state.todos = state.todos.filter((todo) => !todo.id.startsWith('sample-'));
    persist();
    render();
    toast('示例已清除');
  });

  $$('.bottom-nav button').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
  $$('.task-filters button').forEach((button) => button.addEventListener('click', () => {
    state.filter = button.dataset.filter;
    $$('.task-filters button').forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    renderDaily();
  }));

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id, date } = button.dataset;
    if (action === 'toggle') toggleTodo(id);
    else if (action === 'edit') openDialog(id);
    else if (action === 'tomorrow') moveToTomorrow(id);
    else if (action === 'empty-add') openDialog();
    else if (action === 'details') {
      if (state.expanded.has(id)) state.expanded.delete(id);
      else state.expanded.add(id);
      renderDaily();
    } else if (action === 'select-day') selectDate(date);
    else if (action === 'open-day') {
      selectDate(date);
      switchView('daily');
    }
  });

  window.addEventListener('online', () => {
    state.error = '';
    renderHeader();
    void syncNow(false);
  });
  window.addEventListener('offline', () => {
    state.error = '当前离线';
    renderHeader();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && navigator.onLine) void syncNow(false);
  });
  setInterval(() => {
    if (!document.hidden && navigator.onLine && configured) void syncNow(false);
  }, 60000);

  persist();
  render();
  if (configured) setTimeout(() => void syncNow(false), 250);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
})();
