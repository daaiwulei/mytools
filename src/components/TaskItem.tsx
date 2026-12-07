import { useId, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Clock3, Pencil } from 'lucide-react'
import type { Todo } from '../types/todo'

interface TaskItemProps {
  todo: Todo
  onToggle: (id: string) => void
  onEdit: (todo: Todo) => void
  onMove: (id: string) => void
}

export default function TaskItem({ todo, onToggle, onEdit, onMove }: TaskItemProps) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()

  return (
    <article className={`task-item ${todo.completed ? 'is-complete' : ''}`}>
      <div className="task-row">
        <button
          type="button"
          className="check-button"
          onClick={() => onToggle(todo.id)}
          aria-label={todo.completed ? `将“${todo.title}”标为未完成` : `完成“${todo.title}”`}
          aria-pressed={todo.completed}
        >
          <span className="check-mark"><Check size={17} strokeWidth={2.6} /></span>
        </button>

        <button
          type="button"
          className="task-expand-button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={detailsId}
        >
          <span className="task-title-line">
            <span className="task-title">{todo.title}</span>
            <ChevronDown className="expand-chevron" size={16} aria-hidden="true" />
          </span>
          <span className="task-meta">
            <span>{todo.category}</span>
            {todo.time && <span><Clock3 size={13} />{todo.time}</span>}
            {!todo.completed && !todo.remaining && <span className="needs-step">待补下一步</span>}
          </span>
        </button>

        <button type="button" className="icon-button edit-task" onClick={() => onEdit(todo)} aria-label={`编辑“${todo.title}”`}>
          <Pencil size={17} />
        </button>
      </div>

      <div className={`task-details ${expanded ? 'is-open' : ''}`} id={detailsId} aria-hidden={!expanded}>
        <div className="task-details-inner">
          <div className="remaining-block">
            <span className="remaining-label">{todo.completed ? '备注' : '还差什么／下一步'}</span>
            <p>{todo.remaining || (todo.completed ? '这件事已经完成啦。' : '还没有写，点“编辑”补一句吧。')}</p>
          </div>
          <div className="task-actions">
            <button type="button" className="text-button" onClick={() => onEdit(todo)} tabIndex={expanded ? 0 : -1}>
              <Pencil size={15} /> 编辑
            </button>
            {!todo.completed && (
              <button type="button" className="text-button" onClick={() => onMove(todo.id)} tabIndex={expanded ? 0 : -1}>
                移到明天 <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
