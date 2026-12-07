import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChartColumn, CheckCircle2, Cloud, CloudOff, Plus, RefreshCw, Settings } from 'lucide-react'
import './App.css'
import FeishuSettings from './components/FeishuSettings'
import TaskDialog from './components/TaskDialog'
import { ACCESS_HINT_KEY, GUIDE_KEY } from './data'
import { todayKey } from './dateUtils'
import { useTodos } from './hooks/useTodos'
import { trpc } from './providers/trpc'
import DailyView from './sections/DailyView'
import WeeklyView from './sections/WeeklyView'
import type { Todo, TodoDraft } from './types/todo'

type View = 'daily' | 'weekly'

function TodoApp() {
  const {
    todos, saveTodo, toggleTodo, moveToTomorrow, deleteTodo, clearSamples,
    syncStatus, syncError, pendingCount, syncNow,
  } = useTodos(true)
  const [activeView, setActiveView] = useState<View>('daily')
  const [selectedDate, setSelectedDate] = useState(todayKey())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Todo | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [guideVisible, setGuideVisible] = useState(() => (
    localStorage.getItem(GUIDE_KEY) !== 'hidden' && todos.some((todo) => todo.id.startsWith('sample-'))
  ))

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  function notify(message: string) {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2600)
  }

  function openAdd() {
    setEditingTask(null)
    setDialogOpen(true)
  }

  function openEdit(todo: Todo) {
    setEditingTask(todo)
    setDialogOpen(true)
  }

  function handleSave(draft: TodoDraft, id?: string) {
    saveTodo(draft, id)
    if (activeView === 'daily') setSelectedDate(draft.date)
    notify(id ? '修改已保存' : '已加入每日清单')
  }

  function handleToggle(id: string) {
    const target = todos.find((todo) => todo.id === id)
    toggleTodo(id)
    notify(target?.completed ? '已恢复为待完成' : '完成一件，真好')
  }

  function handleMove(id: string) {
    moveToTomorrow(id)
    notify('已移到明天，可以在日期条里查看')
  }

  function hideGuide() {
    setGuideVisible(false)
    localStorage.setItem(GUIDE_KEY, 'hidden')
  }

  function handleClearSamples() {
    clearSamples()
    hideGuide()
    notify('示例已清空，开始你的记录吧')
  }

  function changeView(view: View) {
    setActiveView(view)
    window.scrollTo(0, 0)
  }

  function goDate(key: string) {
    setSelectedDate(key)
    setActiveView('daily')
    window.scrollTo(0, 0)
  }

  if (settingsOpen) {
    return <FeishuSettings onDone={() => { setSettingsOpen(false); syncNow() }} onBack={() => setSettingsOpen(false)} />
  }

  const syncLabel = syncStatus === 'synced' ? '飞书已同步'
    : syncStatus === 'offline' ? '离线可用'
      : syncStatus === 'error' ? '同步待处理'
        : pendingCount ? `${pendingCount} 项待同步` : '正在同步'

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <header className="app-header">
        <button type="button" className="wordmark" onClick={() => goDate(todayKey())} aria-label="日常拾光，回到今天">
          <span>日常</span><span>拾光</span>
        </button>
        <div className="header-actions">
          <button type="button" className={`sync-note is-${syncStatus}`} onClick={syncNow} title="点击重新同步">
            {syncStatus === 'synced' ? <CheckCircle2 size={13} /> : syncStatus === 'offline' ? <CloudOff size={13} /> : <Cloud size={13} />}
            <span>{syncLabel}</span>
          </button>
          <button type="button" className="icon-button settings-button" onClick={() => setSettingsOpen(true)} aria-label="飞书设置"><Settings size={18} /></button>
          <button type="button" className="add-button" onClick={openAdd}><Plus size={18} /><span>记一件事</span></button>
        </div>
      </header>

      {syncStatus !== 'synced' && (
        <div className={`sync-banner is-${syncStatus}`} role="status">
          <span>
            {syncStatus === 'connecting' && '正在与飞书同步…'}
            {syncStatus === 'pending' && `${pendingCount} 项修改已保存在本机，正在等待同步`}
            {syncStatus === 'offline' && `当前离线，修改会保存在本机${pendingCount ? `（${pendingCount} 项待同步）` : ''}`}
            {syncStatus === 'error' && (syncError || '同步暂未完成，当前显示本机缓存')}
          </span>
          {(syncStatus === 'error' || syncStatus === 'pending') && <button type="button" onClick={syncNow}><RefreshCw size={13} />重试</button>}
        </div>
      )}

      <main id="main-content" className="app-main">
        {activeView === 'daily' ? (
          <DailyView
            selectedDate={selectedDate}
            todos={todos}
            guideVisible={guideVisible}
            onDateChange={setSelectedDate}
            onToggle={handleToggle}
            onEdit={openEdit}
            onMove={handleMove}
            onAdd={openAdd}
            onDismissGuide={hideGuide}
            onClearSamples={handleClearSamples}
          />
        ) : (
          <WeeklyView
            selectedDate={selectedDate}
            todos={todos}
            onWeekChange={setSelectedDate}
            onGoDate={goDate}
            onToggle={handleToggle}
            onEdit={openEdit}
          />
        )}
      </main>

      <footer className="app-footer"><p>把日子记下，不把自己填满。</p></footer>

      <nav className="bottom-nav" aria-label="主要页面">
        <button type="button" className={activeView === 'daily' ? 'is-active' : ''} onClick={() => changeView('daily')} aria-current={activeView === 'daily' ? 'page' : undefined}>
          <CalendarDays size={19} /><span>每日记录</span>
        </button>
        <button type="button" className={activeView === 'weekly' ? 'is-active' : ''} onClick={() => changeView('weekly')} aria-current={activeView === 'weekly' ? 'page' : undefined}>
          <ChartColumn size={19} /><span>每周汇总</span>
        </button>
      </nav>

      {dialogOpen && (
        <TaskDialog
          open={dialogOpen}
          task={editingTask}
          defaultDate={selectedDate}
          onClose={() => setDialogOpen(false)}
          onSave={handleSave}
          onDelete={(id) => { deleteTodo(id); notify('事项已删除') }}
        />
      )}

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  )
}

export default function App() {
  const access = trpc.access.status.useQuery(undefined, { retry: false, refetchOnWindowFocus: false })
  const offlineHint = localStorage.getItem(ACCESS_HINT_KEY) === 'yes'

  useEffect(() => {
    if (access.data?.configured) localStorage.setItem(ACCESS_HINT_KEY, 'yes')
  }, [access.data])

  if (access.isLoading) {
    return <main className="gate-page"><div className="loading-note"><Cloud size={22} />正在打开日常拾光…</div></main>
  }

  if (access.error && offlineHint) return <TodoApp />

  if (access.error) {
    return (
      <main className="gate-page"><section className="gate-card"><h1>暂时打不开</h1><p className="gate-intro">请检查网络连接。曾经使用过这个网页的设备，联网恢复后就能继续使用。</p><button className="primary-button gate-submit" onClick={() => void access.refetch()}>重新连接</button></section></main>
    )
  }

  if (!access.data?.configured) {
    return <FeishuSettings onDone={() => void access.refetch()} />
  }

  return <TodoApp />
}
