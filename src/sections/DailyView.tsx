import { useMemo, useState } from 'react'
import { addDays, format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CalendarPlus, ChevronLeft, ChevronRight, ListChecks, Sparkles, X } from 'lucide-react'
import TaskItem from '../components/TaskItem'
import { fromKey, relativeDayLabel, shortDateLabel, toKey, todayKey, weekDates } from '../dateUtils'
import type { Todo } from '../types/todo'

type Filter = 'all' | 'pending' | 'done'

interface DailyViewProps {
  selectedDate: string
  todos: Todo[]
  guideVisible: boolean
  onDateChange: (key: string) => void
  onToggle: (id: string) => void
  onEdit: (todo: Todo) => void
  onMove: (id: string) => void
  onAdd: () => void
  onDismissGuide: () => void
  onClearSamples: () => void
}

export default function DailyView({
  selectedDate,
  todos,
  guideVisible,
  onDateChange,
  onToggle,
  onEdit,
  onMove,
  onAdd,
  onDismissGuide,
  onClearSamples,
}: DailyViewProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const date = fromKey(selectedDate)
  const isToday = selectedDate === todayKey()
  const days = weekDates(selectedDate)
  const dayTodos = useMemo(() => todos
    .filter((todo) => todo.date === selectedDate)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt)),
  [todos, selectedDate])

  const done = dayTodos.filter((todo) => todo.completed).length
  const pending = dayTodos.length - done
  const rate = dayTodos.length ? Math.round((done / dayTodos.length) * 100) : 0
  const filtered = dayTodos.filter((todo) => (
    filter === 'all' || (filter === 'done' ? todo.completed : !todo.completed)
  ))
  const circumference = 2 * Math.PI * 45

  return (
    <div className="view daily-view">
      <section className="daily-hero" aria-labelledby="daily-title">
        <div className="daily-date-block">
          <div className="date-navigation">
            <button type="button" className="icon-button" onClick={() => onDateChange(toKey(addDays(date, -1)))} aria-label="前一天">
              <ChevronLeft size={19} />
            </button>
            <span>{relativeDayLabel(selectedDate)}</span>
            <button type="button" className="icon-button" onClick={() => onDateChange(toKey(addDays(date, 1)))} aria-label="后一天">
              <ChevronRight size={19} />
            </button>
          </div>
          <h1 id="daily-title">{format(date, 'M月d日', { locale: zhCN })}</h1>
          <p>{format(date, 'EEEE', { locale: zhCN })}{!isToday && <> · <button type="button" className="inline-link" onClick={() => onDateChange(todayKey())}>回到今天</button></>}</p>
        </div>

        <div className="progress-summary" aria-label={`完成率 ${rate}%，已完成 ${done} 件，共 ${dayTodos.length} 件`}>
          <svg viewBox="0 0 108 108" role="img" aria-hidden="true">
            <circle className="progress-track" cx="54" cy="54" r="45" />
            <circle
              className="progress-value"
              cx="54"
              cy="54"
              r="45"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - rate / 100)}
            />
          </svg>
          <div className="progress-number"><strong>{rate}</strong><span>%</span></div>
          <p>{done}/{dayTodos.length} 件完成</p>
        </div>
      </section>

      <nav className="week-strip" aria-label="本周日期">
        {days.map((day, index) => {
          const key = toKey(day)
          const count = todos.filter((todo) => todo.date === key).length
          const hasPending = todos.some((todo) => todo.date === key && !todo.completed)
          return (
            <button
              type="button"
              key={key}
              className={key === selectedDate ? 'is-selected' : ''}
              onClick={() => onDateChange(key)}
              aria-current={key === selectedDate ? 'date' : undefined}
              aria-label={`${shortDateLabel(key)}，${count} 件事项`}
            >
              <span>{['一', '二', '三', '四', '五', '六', '日'][index]}</span>
              <strong>{format(day, 'd')}</strong>
              <i className={hasPending ? 'has-pending' : ''} aria-hidden="true" />
            </button>
          )
        })}
      </nav>

      {guideVisible && (
        <aside className="sample-note">
          <Sparkles size={18} aria-hidden="true" />
          <div>
            <strong>先用示例周逛逛</strong>
            <p>可以勾选、展开或修改。清空示例后，就能从零开始记录。</p>
            <button type="button" className="inline-link" onClick={onClearSamples}>清空示例</button>
          </div>
          <button type="button" className="icon-button" onClick={onDismissGuide} aria-label="收起示例说明"><X size={17} /></button>
        </aside>
      )}

      <section className="task-section" aria-labelledby="task-list-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">DAILY NOTES</p>
            <h2 id="task-list-title">每日清单</h2>
          </div>
          <span>{pending ? `还有 ${pending} 件` : dayTodos.length ? '全部完成' : '等你记录'}</span>
        </div>

        <div className="task-filters" role="group" aria-label="筛选事项">
          {([
            ['all', '全部', dayTodos.length],
            ['pending', '待完成', pending],
            ['done', '已完成', done],
          ] as Array<[Filter, string, number]>).map(([value, label, count]) => (
            <button
              type="button"
              key={value}
              className={filter === value ? 'is-active' : ''}
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
            >{label}<span>{count}</span></button>
          ))}
        </div>

        {filtered.length > 0 ? (
          <div className="task-list">
            {filtered.map((todo) => (
              <TaskItem key={todo.id} todo={todo} onToggle={onToggle} onEdit={onEdit} onMove={onMove} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            {dayTodos.length ? <ListChecks size={30} strokeWidth={1.5} /> : <CalendarPlus size={30} strokeWidth={1.5} />}
            <h3>{dayTodos.length ? '这个筛选下没有事项' : '给这一天留一条记录'}</h3>
            <p>{dayTodos.length ? '换个筛选条件，就能看见其他事项。' : '不用安排得很满，从一件真正想做的小事开始。'}</p>
            {dayTodos.length ? (
              <button type="button" className="secondary-button" onClick={() => setFilter('all')}>查看全部</button>
            ) : (
              <button type="button" className="primary-button" onClick={onAdd}>添加第一件事</button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
