import { addDays, format, isToday, parseISO, startOfWeek } from 'date-fns'
import { zhCN } from 'date-fns/locale'

export const toKey = (date: Date) => format(date, 'yyyy-MM-dd')
export const fromKey = (key: string) => parseISO(key)
export const todayKey = () => toKey(new Date())

export function weekDates(key: string) {
  const monday = startOfWeek(fromKey(key), { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

export function fullDateLabel(key: string) {
  return format(fromKey(key), 'M月d日 EEEE', { locale: zhCN })
}

export function shortDateLabel(key: string) {
  return format(fromKey(key), 'M月d日')
}

export function weekRangeLabel(key: string) {
  const dates = weekDates(key)
  const first = dates[0]
  const last = dates[6]
  const sameMonth = first.getMonth() === last.getMonth()
  return sameMonth
    ? `${format(first, 'M月d日')}—${format(last, 'd日')}`
    : `${format(first, 'M月d日')}—${format(last, 'M月d日')}`
}

export function relativeDayLabel(key: string) {
  if (isToday(fromKey(key))) return '今天'
  const diff = Math.round((fromKey(key).getTime() - fromKey(todayKey()).getTime()) / 86400000)
  if (diff === 1) return '明天'
  if (diff === -1) return '昨天'
  return format(fromKey(key), 'EEEE', { locale: zhCN })
}
