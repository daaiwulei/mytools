import { addDays, format } from 'date-fns'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { fromKey, shortDateLabel, toKey, todayKey, weekDates, weekRangeLabel } from '../dateUtils'
import type { Todo } from '../types/todo'

interface WeeklyViewProps {
  selectedDate: string
  todos: Todo[]
  onWeekChange: (key: string) => void
  onGoDate: (key: string) => void
  onToggle: (id: string) => void
  onEdit: (todo: Todo) => void
}

export default function WeeklyView({ selectedDate, todos, onWeekChange, onGoDate, onToggle, onEdit }: WeeklyViewProps) {
  const days = weekDates(selectedDate)
  const keys = days.map(toKey)
  const weekTodos = todos.filter((todo) => keys.includes(todo.date))
  const done = weekTodos.filter((todo) => todo.completed).length
  const pending = weekTodos.filter((todo) => !todo.completed).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  const rate = weekTodos.length ? Math.round((done / weekTodos.length) * 100) : 0
  const completedDays = days.filter((day) => {
    const items = todos.filter((todo) => todo.date === toKey(day))
    return items.length > 0 && items.every((todo) => todo.completed)
  }).length
  const isCurrentWeek = toKey(days[0]) === toKey(weekDates(todayKey())[0])

  return (
    <div className="view weekly-view">
      <section className="weekly-heading" aria-labelledby="weekly-title">
        <p className="section-kicker">WEEKLY REVIEW</p>
        <h1 id="weekly-title">这一周，<br />哪些事有了着落</h1>
        <div className="week-navigation">
          <button type="button" className="icon-button" onClick={() => onWeekChange(toKey(addDays(fromKey(selectedDate), -7)))} aria-label="上一周"><ChevronLeft size={20} /></button>
          <strong>{weekRangeLabel(selectedDate)}</strong>
          <button type="button" className="icon-button" onClick={() => onWeekChange(toKey(addDays(fromKey(selectedDate), 7)))} aria-label="下一周"><ChevronRight size={20} /></button>
        </div>
        {!isCurrentWeek && <button type="button" className="inline-link back-week" onClick={() => onWeekChange(todayKey())}>回到本周</button>}
      </section>

      <section className="weekly-overview" aria-label="本周完成概览">
        <div className="weekly-rate">
          <span>完成率</span>
          <div><strong>{rate}</strong><sup>%</sup></div>
          <p>{weekTodos.length ? `${done} 件完成，共 ${weekTodos.length} 件` : '还没有记录事项'}</p>
        </div>
        <dl className="weekly-stats">
          <div><dt>已完成</dt><dd>{done}<small>件</small></dd></div>
          <div><dt>待完成</dt><dd>{pending.length}<small>件</small></dd></div>
          <div><dt>全部完成</dt><dd>{completedDays}<small>天</small></dd></div>
        </dl>
      </section>

      <section className="week-chart-section" aria-labelledby="week-chart-title">
        <div className="section-heading compact">
          <h2 id="week-chart-title">七天足迹</h2>
          <span>点日期看当天</span>
        </div>
        <div className="week-chart">
          {days.map((day, index) => {
            const key = toKey(day)
            const items = todos.filter((todo) => todo.date === key)
            const dayDone = items.filter((todo) => todo.completed).length
            const dayRate = items.length ? dayDone / items.length : 0
            return (
              <button type="button" key={key} onClick={() => onGoDate(key)} aria-label={`${shortDateLabel(key)}，${items.length} 件中完成 ${dayDone} 件`}>
                <span className="bar-value">{items.length ? `${dayDone}/${items.length}` : '—'}</span>
                <span className="bar-track" aria-hidden="true">
                  <i style={{ transform: `scaleY(${dayRate})` }} />
                </span>
                <span className={key === todayKey() ? 'bar-day is-today' : 'bar-day'}>周{['一', '二', '三', '四', '五', '六', '日'][index]}</span>
                <small>{format(day, 'd')}</small>
              </button>
            )
          })}
        </div>
      </section>

      <section className="pending-section" aria-labelledby="pending-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">NEXT STEPS</p>
            <h2 id="pending-title">本周还差这些</h2>
          </div>
          <span>{pending.length} 件</span>
        </div>

        {pending.length ? (
          <div className="pending-list">
            {pending.map((todo) => (
              <article className="pending-item" key={todo.id}>
                <button
                  type="button"
                  className="check-button small"
                  onClick={() => onToggle(todo.id)}
                  aria-label={`完成“${todo.title}”`}
                  aria-pressed="false"
                ><span className="check-mark"><Check size={15} /></span></button>
                <button type="button" className="pending-content" onClick={() => onEdit(todo)}>
                  <span className="pending-date">{shortDateLabel(todo.date)} · {todo.category}{todo.time && ` · ${todo.time}`}</span>
                  <strong>{todo.title}</strong>
                  <p>{todo.remaining || '还没写下一步，点这里补一句。'}</p>
                </button>
                <button type="button" className="icon-button pending-open" onClick={() => onGoDate(todo.date)} aria-label={`查看${shortDateLabel(todo.date)}的清单`}>
                  <ArrowUpRight size={18} />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="week-empty">
            <Check size={26} />
            <h3>{weekTodos.length ? '这一周都妥了' : '这一周还很安静'}</h3>
            <p>{weekTodos.length ? '没有待完成事项，好好享受这份从容。' : '去每日清单记下第一件事，周报就会自动生成。'}</p>
            <button type="button" className="secondary-button" onClick={() => onGoDate(todayKey())}>去记录今天</button>
          </div>
        )}

        <p className="weekly-reflection">
          {weekTodos.length === 0
            ? '不必把每天塞满，留下真实的一件小事也很好。'
            : pending.length === 0
              ? '清单清空了，生活里那些没被记录的小事也值得庆祝。'
              : `还有 ${pending.length} 件事没有完成，先挑最容易继续的一件吧。`}
        </p>
      </section>
    </div>
  )
}
