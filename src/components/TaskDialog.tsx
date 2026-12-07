import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Trash2, X } from 'lucide-react'
import { CATEGORIES, type Category, type Todo, type TodoDraft } from '../types/todo'

interface TaskDialogProps {
  open: boolean
  task: Todo | null
  defaultDate: string
  onClose: () => void
  onSave: (draft: TodoDraft, id?: string) => void
  onDelete: (id: string) => void
}

function blankDraft(date: string): TodoDraft {
  return { title: '', date, category: '生活', time: '', remaining: '' }
}

export default function TaskDialog({ open, task, defaultDate, onClose, onSave, onDelete }: TaskDialogProps) {
  const [draft, setDraft] = useState<TodoDraft>(() => task ? {
    title: task.title,
    date: task.date,
    category: task.category,
    time: task.time,
    remaining: task.remaining,
  } : blankDraft(defaultDate))
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  function update<K extends keyof TodoDraft>(key: K, value: TodoDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (key === 'title') setError('')
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft.title.trim()) {
      setError('先写下要做什么吧')
      titleRef.current?.focus()
      return
    }
    onSave(draft, task?.id)
    onClose()
  }

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="task-dialog">
          <div className="dialog-heading">
            <div>
              <p className="dialog-eyebrow">{task ? '调整这件事' : '记下一件事'}</p>
              <Dialog.Title>{task ? '编辑待办' : '今天想做点什么？'}</Dialog.Title>
              <Dialog.Description>
                不必写得很完整，先记下最重要的一步。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="关闭编辑窗口"><X size={20} /></button>
            </Dialog.Close>
          </div>

          <form onSubmit={submit} className="task-form">
            <div className="field-group">
              <label htmlFor="todo-title">要做什么 <span aria-hidden="true">*</span></label>
              <input
                ref={titleRef}
                id="todo-title"
                value={draft.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder="例如：整理房间、给妈妈打电话"
                maxLength={80}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'title-error' : undefined}
                autoFocus
              />
              {error && <p className="field-error" id="title-error" role="alert">{error}</p>}
            </div>

            <fieldset className="field-group">
              <legend>属于哪一类</legend>
              <div className="category-options">
                {CATEGORIES.map((category) => (
                  <label key={category} className={draft.category === category ? 'is-selected' : ''}>
                    <input
                      type="radio"
                      name="category"
                      value={category}
                      checked={draft.category === category}
                      onChange={() => update('category', category as Category)}
                    />
                    {category}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field-row">
              <div className="field-group">
                <label htmlFor="todo-date">安排在哪天</label>
                <input
                  id="todo-date"
                  type="date"
                  required
                  value={draft.date}
                  onChange={(event) => update('date', event.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="todo-time">具体时间（可选）</label>
                <input
                  id="todo-time"
                  type="time"
                  value={draft.time}
                  onChange={(event) => update('time', event.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="todo-remaining">还差什么／下一步（可选）</label>
              <textarea
                id="todo-remaining"
                value={draft.remaining}
                onChange={(event) => update('remaining', event.target.value)}
                placeholder="例如：还差清理水槽；下一步先把碗泡上"
                rows={3}
                maxLength={240}
              />
              <span className="field-hint">以后看到它，就知道该从哪里继续。</span>
            </div>

            {task && !confirmDelete && (
              <button type="button" className="delete-link" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={16} /> 删除这件事
              </button>
            )}

            {task && confirmDelete && (
              <div className="delete-confirm" role="alert">
                <p>确定删除「{task.title}」吗？此操作无法撤销。</p>
                <div>
                  <button type="button" className="text-button" onClick={() => setConfirmDelete(false)}>保留</button>
                  <button
                    type="button"
                    className="danger-button"
                    onClick={() => { onDelete(task.id); onClose() }}
                  >确定删除</button>
                </div>
              </div>
            )}

            <div className="dialog-actions">
              <Dialog.Close asChild><button type="button" className="secondary-button">取消</button></Dialog.Close>
              <button type="submit" className="primary-button">{task ? '保存修改' : '加入清单'}</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
