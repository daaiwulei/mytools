import type { Todo } from './types/todo'
import { toKey, weekDates, todayKey } from './dateUtils'

export const STORAGE_KEY = 'richang-shiguang.todos.v1'
export const GUIDE_KEY = 'richang-shiguang.guide.v1'
export const ACCESS_HINT_KEY = 'richang-shiguang.access-hint.v1'

export function createSampleTodos(): Todo[] {
  const days = weekDates(todayKey()).map(toKey)
  const createdAt = new Date().toISOString()
  const rows: Array<[number, string, Todo['category'], string, string, boolean]> = [
    [0, '晨间拉伸 10 分钟', '健康', '07:30', '', true],
    [1, '买牛奶和鸡蛋', '生活', '18:30', '顺便看看燕麦有没有打折', true],
    [2, '整理书桌', '家务', '20:00', '先把旧票据分类，再丢掉不需要的', false],
    [3, '给妈妈回电话', '生活', '19:00', '', true],
    [4, '阅读 20 分钟', '学习', '21:30', '还差第 3 章最后两节', false],
    [5, '打扫厨房', '家务', '10:00', '灶台已完成，还差清理水槽', false],
    [6, '写下下周想做的三件小事', '其他', '20:30', '先翻翻这周的记录，再决定', false],
  ]

  return rows.map(([day, title, category, time, remaining, completed], index) => ({
    id: `sample-${index + 1}`,
    title,
    date: days[day],
    category,
    time,
    remaining,
    completed,
    createdAt,
    completedAt: completed ? createdAt : undefined,
    updatedAt: createdAt,
  }))
}

export function loadTodos(): Todo[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSampleTodos()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return createSampleTodos()
    return parsed.map((todo: Todo) => ({
      ...todo,
      updatedAt: todo.updatedAt || todo.createdAt || new Date().toISOString(),
    }))
  } catch {
    return createSampleTodos()
  }
}
