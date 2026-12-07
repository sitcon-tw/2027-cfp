import content from '@/content.json'

/**
 * Parses an ISO timestamp with a time zone, or `null` while it is not
 * announced. Invalid strings count as unannounced.
 */
export function parseDeadline(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** The end of a speaker-schedule item in `content.json`, by id. */
function scheduleEnd(id: string) {
  const item = content.speaker_section.schedule.find((item) => item.id === id)
  return parseDeadline(item?.end as string | null | undefined)
}

/** The end of a row of the Demo 展 page's 重要時程, by its `id`. */
function demoMilestoneEnd(id: string) {
  const item = content.session_page.demo.schedule.items.find(
    (item) => 'id' in item && item.id === id,
  )
  return parseDeadline(
    item && 'end' in item ? (item.end as string | null) : null,
  )
}

/**
 * Deadlines from `content.speaker_section.schedule`: the countdowns show the
 * end of 早鳥投稿, then the end of 投稿期間, which also closes submissions.
 * `yourator` closes the form's SITCON × Yourator Demo 展 section; it is the
 * Demo 展 page's 報名截止 row, so the page and the form agree.
 * React-free, so the submission API enforces the same deadlines.
 */
export const deadlines = {
  submission: scheduleEnd('submission'),
  earlyBird: scheduleEnd('early'),
  yourator: demoMilestoneEnd('yourator'),
}

export type DeadlineKey = keyof typeof deadlines

/** Whether the deadline `key` has passed at `now`; unannounced ones never do. */
export function isDeadlinePassed(key: DeadlineKey, now = Date.now()) {
  const deadline = deadlines[key]
  return deadline !== null && now >= deadline.getTime()
}

/** Whether submissions (and edits) are closed at `now`. */
export function isSubmissionClosed(now = Date.now()) {
  return isDeadlinePassed('submission', now)
}
