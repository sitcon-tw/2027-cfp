import content from '@/content.json'

/**
 * One row of a homepage schedule (ticketing or submission), as written in
 * `content.json`. `start` / `end` are ISO timestamps with a timezone, or
 * `null` until announced. Single moments (a deadline) set only one of them.
 */
export interface ScheduleItem {
  id: string
  name: string
  /** One plain-language line: who it is for or what happens. */
  summary?: string
  /** Optional longer explanation, shown in the schedule dialog. */
  description?: string
  start: string | null
  end: string | null
  /**
   * Shown instead of a date for an approximate period (2027 年一月下旬)
   * that has no `start` / `end`; such an item gets no status badge.
   */
  label?: string
}

export type ScheduleStatus = 'unannounced' | 'upcoming' | 'open' | 'closed'

export function scheduleStatus(
  { start, end }: ScheduleItem,
  now = Date.now(),
): ScheduleStatus {
  if (!start && !end) return 'unannounced'
  const from = start ? Date.parse(start) : null
  const to = end ? Date.parse(end) : null
  if (to !== null && now > to) return 'closed'
  if (from !== null && now < from) return 'upcoming'
  // A lone start that has passed is over; a lone end still ahead is open.
  if (to === null) return 'closed'
  return 'open'
}

// The conference and its deadlines are in Taiwan, so dates read the same
// there and abroad, whatever the browser's timezone.
const taipeiFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Taipei',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function taipeiParts(date: Date) {
  const parts = Object.fromEntries(
    taipeiFormat.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return {
    day: `${parts.year} / ${parts.month} / ${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

/** The day in Taiwan. */
export function formatDate(date: Date) {
  return taipeiParts(date).day
}

/** Whether a moment has a time of day to show: not midnight in Taiwan. */
function hasTime(date: Date) {
  return taipeiParts(date).time !== '00:00'
}

/** Date in Taiwan, plus the time of day unless it is midnight there. */
export function formatDateTime(date: Date) {
  const { day, time } = taipeiParts(date)
  return hasTime(date) ? `${day} ${time}` : day
}

/**
 * "start — end", a single date, or the "to be announced" label. Marked as
 * Taiwan time when it shows a time of day.
 */
export function formatScheduleDate({ start, end }: ScheduleItem) {
  const labels = content.schedule
  const dates = [start, end].flatMap((iso) => (iso ? [new Date(iso)] : []))
  if (dates.length === 0) return labels.unannounced
  const [from, to] = dates.map(formatDateTime)
  const text = to
    ? labels.range.replace('{start}', from).replace('{end}', to)
    : from
  return dates.some(hasTime) ? labels.timeZone.replace('{date}', text) : text
}

/**
 * One row of a session page's 重要時程, as written in `content.json`. It
 * takes its dates from a homepage speaker-schedule item by id (`from`), so
 * the two never drift; `at` keeps only that item's `start` or `end`.
 * Otherwise it sets its own `start` / `end`, or a `label`. An `id` lets code
 * read a row's date (see `deadlines.yourator`).
 */
export interface Milestone {
  id?: string
  name: string
  from?: string
  at?: string
  start?: string | null
  end?: string | null
  label?: string
}

/** Resolves 重要時程 rows into timeline items. */
export function milestoneItems(rows: Milestone[]): ScheduleItem[] {
  return rows.map(({ id, name, from, at, label, ...dates }, i) => {
    let start = dates.start ?? null
    let end = dates.end ?? null
    if (from) {
      const item = content.speaker_section.schedule.find(
        (item) => item.id === from,
      )
      if (!item) throw new Error(`Unknown speaker schedule id: ${from}`)
      start = at === 'end' ? null : item.start
      end = at === 'start' ? null : item.end
    }
    return { id: id ?? String(i), name, start, end, label }
  })
}
