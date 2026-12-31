import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatDate, formatDateTime, formatScheduleDate } from './schedule'
import { findTicket } from './tickets'

// Taiwan, and zones behind and ahead of it, with and without daylight saving.
describe.each([
  ['Asia/Taipei', -480],
  ['UTC', 0],
  ['Europe/Berlin', -60],
  ['America/Los_Angeles', 480],
  ['Pacific/Auckland', -780],
])('schedule dates in a %s browser', (timeZone, offset) => {
  beforeEach(() => {
    vi.stubEnv('TZ', timeZone)
    // Guards the tests themselves: the runtime must really switch zones.
    expect(new Date('2027-01-03T00:00:00Z').getTimezoneOffset()).toBe(offset)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('shows the 開源築夢計畫 dates in Taiwan time', () => {
    expect(formatScheduleDate(findTicket('dream')!)).toBe(
      '2026 / 09 / 25 — 2027 / 01 / 03 23:59',
    )
  })

  it('keeps the day in Taiwan on both sides of midnight', () => {
    expect(formatDate(new Date('2027-01-01T00:00:00+08:00'))).toBe(
      '2027 / 01 / 01',
    )
    expect(formatDate(new Date('2026-12-31T23:59:00+08:00'))).toBe(
      '2026 / 12 / 31',
    )
  })

  it('omits the time only at midnight in Taiwan', () => {
    expect(formatDateTime(new Date('2027-01-01T00:00:00+08:00'))).toBe(
      '2027 / 01 / 01',
    )
    expect(formatDateTime(new Date('2027-01-01T00:05:00+08:00'))).toBe(
      '2027 / 01 / 01 00:05',
    )
    // Midnight in UTC is 08:00 in Taiwan.
    expect(formatDateTime(new Date('2027-01-01T00:00:00Z'))).toBe(
      '2027 / 01 / 01 08:00',
    )
  })
})
