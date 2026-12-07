import { useEffect, useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { trpc } from '@/providers/trpc'
import { loadTodos, STORAGE_KEY } from '../data'
import { toKey } from '../dateUtils'
import type { SyncStatus, Todo, TodoDraft } from '../types/todo'

const OUTBOX_KEY = 'richang-shiguang.outbox.v1'
const MIGRATION_KEY = 'richang-shiguang.feishu-migrated.v1'

type OutboxOperation = {
  operationId: string
  queuedAt: string
} & (
  | { kind: 'upsert'; todo: Todo }
  | { kind: 'delete'; id: string }
)

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `todo-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function loadOutbox(): OutboxOperation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function mergeRemote(remote: Todo[], queue: OutboxOperation[], samples: Todo[]) {
  const map = new Map<string, Todo>(remote.map((todo) => [todo.id, todo]))
  for (const operation of queue) {
    if (operation.kind === 'upsert') map.set(operation.todo.id, operation.todo)
    else map.delete(operation.id)
  }
  for (const sample of samples) {
    if (!map.has(sample.id)) map.set(sample.id, sample)
  }
  return [...map.values()]
}

export function useTodos(enabled: boolean) {
  const [todos, setTodos] = useState<Todo[]>(loadTodos)
  const [outbox, setOutbox] = useState<OutboxOperation[]>(loadOutbox)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(navigator.onLine ? 'connecting' : 'offline')
  const [syncError, setSyncError] = useState('')
  const [sessionExpiredState, setSessionExpired] = useState(false)
  const todosRef = useRef(todos)
  const outboxRef = useRef(outbox)
  const flushingRef = useRef(false)

  const cloudQuery = trpc.todos.list.useQuery(undefined, {
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  })
  const upsertMutation = trpc.todos.upsert.useMutation()
  const deleteMutation = trpc.todos.delete.useMutation()

  function replaceTodos(next: Todo[]) {
    todosRef.current = next
    setTodos(next)
  }

  function replaceOutbox(next: OutboxOperation[]) {
    outboxRef.current = next
    setOutbox(next)
  }

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox))
  }, [outbox])

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true)
      void cloudQuery.refetch()
    }
    const handleOffline = () => {
      setOnline(false)
      setSyncStatus('offline')
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!cloudQuery.data) return
    let queue = outboxRef.current
    if (!localStorage.getItem(MIGRATION_KEY)) {
      const remoteIds = new Set(cloudQuery.data.map((todo) => todo.id))
      const queuedIds = new Set(queue.map((operation) => operation.kind === 'upsert' ? operation.todo.id : operation.id))
      const imports = todosRef.current.filter((todo) => (
        !todo.id.startsWith('sample-') && !remoteIds.has(todo.id) && !queuedIds.has(todo.id)
      ))
      if (imports.length) {
        queue = [...queue, ...imports.map((todo): OutboxOperation => ({
          operationId: makeId(),
          kind: 'upsert',
          todo,
          queuedAt: new Date().toISOString(),
        }))]
        replaceOutbox(queue)
      }
      localStorage.setItem(MIGRATION_KEY, 'done')
    }
    const samples = todosRef.current.filter((todo) => todo.id.startsWith('sample-'))
    replaceTodos(mergeRemote(cloudQuery.data, queue, samples))
    setSyncError('')
    setSyncStatus(queue.length ? 'pending' : 'synced')
  }, [cloudQuery.data])

  useEffect(() => {
    if (!enabled || !online || !cloudQuery.data || !outbox.length || flushingRef.current) return

    const flush = async () => {
      flushingRef.current = true
      setSyncStatus('connecting')
      setSyncError('')
      const snapshot = [...outboxRef.current]
      for (const operation of snapshot) {
        if (!navigator.onLine) {
          setOnline(false)
          setSyncStatus('offline')
          break
        }
        try {
          const result = operation.kind === 'upsert'
            ? await upsertMutation.mutateAsync({ todo: operation.todo })
            : await deleteMutation.mutateAsync({ id: operation.id, queuedAt: operation.queuedAt })

          if (result.status === 'conflict' && result.todo) {
            const current = todosRef.current.find((todo) => todo.id === result.todo!.id)
            const hasNewerLocalOperation = outboxRef.current.some((item) => (
              item.operationId !== operation.operationId &&
              (item.kind === 'upsert' ? item.todo.id : item.id) === result.todo!.id
            ))
            if (!hasNewerLocalOperation && (!current || current.updatedAt === (operation.kind === 'upsert' ? operation.todo.updatedAt : current.updatedAt))) {
              replaceTodos(todosRef.current.filter((todo) => todo.id !== result.todo!.id).concat(result.todo!))
            }
          } else if (operation.kind === 'upsert' && result.todo?.recordId) {
            replaceTodos(todosRef.current.map((todo) => (
              todo.id === operation.todo.id ? { ...todo, recordId: result.todo!.recordId } : todo
            )))
          }
          replaceOutbox(outboxRef.current.filter((item) => item.operationId !== operation.operationId))
        } catch (error) {
          setSyncStatus(navigator.onLine ? 'error' : 'offline')
          setSyncError(error instanceof Error ? error.message : '同步失败，稍后会自动重试')
          if ((error as { data?: { code?: string } })?.data?.code === 'UNAUTHORIZED') setSessionExpired(true)
          break
        }
      }
      flushingRef.current = false
      if (!outboxRef.current.length) {
        const refreshed = await cloudQuery.refetch()
        setSyncStatus(refreshed.error ? 'error' : 'synced')
      } else {
        setSyncStatus((current) => current === 'connecting' ? 'pending' : current)
      }
    }

    void flush()
  }, [enabled, online, outbox, cloudQuery.data, syncStatus]) // eslint-disable-line react-hooks/exhaustive-deps

  function enqueue(operation: OutboxOperation) {
    const id = operation.kind === 'upsert' ? operation.todo.id : operation.id
    replaceOutbox([
      ...outboxRef.current.filter((item) => (item.kind === 'upsert' ? item.todo.id : item.id) !== id),
      operation,
    ])
    setSyncStatus(navigator.onLine ? 'pending' : 'offline')
  }

  function saveTodo(draft: TodoDraft, id?: string) {
    const now = new Date().toISOString()
    const existing = id ? todosRef.current.find((todo) => todo.id === id) : undefined
    const todo: Todo = {
      ...existing,
      ...draft,
      id: id || makeId(),
      title: draft.title.trim(),
      remaining: draft.remaining.trim(),
      completed: existing?.completed ?? false,
      createdAt: existing?.createdAt ?? now,
      completedAt: existing?.completedAt,
      updatedAt: now,
    }
    replaceTodos(existing
      ? todosRef.current.map((item) => item.id === id ? todo : item)
      : [...todosRef.current, todo])
    enqueue({ operationId: makeId(), kind: 'upsert', todo, queuedAt: now })
  }

  function toggleTodo(id: string) {
    const existing = todosRef.current.find((todo) => todo.id === id)
    if (!existing) return
    const now = new Date().toISOString()
    const todo: Todo = {
      ...existing,
      completed: !existing.completed,
      completedAt: !existing.completed ? now : undefined,
      updatedAt: now,
    }
    replaceTodos(todosRef.current.map((item) => item.id === id ? todo : item))
    enqueue({ operationId: makeId(), kind: 'upsert', todo, queuedAt: now })
  }

  function moveToTomorrow(id: string) {
    const existing = todosRef.current.find((todo) => todo.id === id)
    if (!existing) return
    const now = new Date().toISOString()
    const todo: Todo = {
      ...existing,
      date: toKey(addDays(new Date(), 1)),
      completed: false,
      completedAt: undefined,
      updatedAt: now,
    }
    replaceTodos(todosRef.current.map((item) => item.id === id ? todo : item))
    enqueue({ operationId: makeId(), kind: 'upsert', todo, queuedAt: now })
  }

  function deleteTodo(id: string) {
    const existing = todosRef.current.find((todo) => todo.id === id)
    replaceTodos(todosRef.current.filter((todo) => todo.id !== id))
    const remaining = outboxRef.current.filter((item) => (item.kind === 'upsert' ? item.todo.id : item.id) !== id)
    if (existing && !existing.recordId && remaining.length !== outboxRef.current.length) {
      replaceOutbox(remaining)
      return
    }
    const now = new Date().toISOString()
    replaceOutbox([...remaining, { operationId: makeId(), kind: 'delete', id, queuedAt: now }])
    setSyncStatus(navigator.onLine ? 'pending' : 'offline')
  }

  function clearSamples() {
    replaceTodos(todosRef.current.filter((todo) => !todo.id.startsWith('sample-')))
  }

  function syncNow() {
    if (!navigator.onLine) {
      setSyncStatus('offline')
      return
    }
    void cloudQuery.refetch()
  }

  const effectiveStatus: SyncStatus = cloudQuery.error
    ? (navigator.onLine ? 'error' : 'offline')
    : syncStatus

  return {
    todos,
    saveTodo,
    toggleTodo,
    moveToTomorrow,
    deleteTodo,
    clearSamples,
    syncStatus: effectiveStatus,
    syncError: cloudQuery.error ? '暂时无法读取飞书，当前显示的是本机缓存' : syncError,
    sessionExpired: sessionExpiredState || cloudQuery.error?.data?.code === 'UNAUTHORIZED',
    pendingCount: outbox.length,
    syncNow,
  }
}
