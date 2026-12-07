import { describe, expect, it } from 'vitest'

import { getSheetColumns, getSheetTitle } from '@/lib/submission'

import type { Cell, Sheets } from './sheets'
import { SheetSubmissionStore } from './store'

const title = getSheetTitle('normal')
const columns = getSheetColumns('normal')

/** 'A' → 0, 'AA' → 26. */
function columnIndex(letters: string) {
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
}

/**
 * One tab of a spreadsheet in memory, behind the few `Sheets` calls the
 * store makes, with A1 ranges as the store writes them.
 */
class FakeSheets {
  readonly spreadsheetId = 'fake'
  tabs: string[] = [title]
  grid: string[][] = []

  private parse(range: string) {
    const [, cells] = range.split('!')
    const rows = /^(\d+):(\d+)$/.exec(cells)
    if (rows) {
      return { top: +rows[1] - 1, bottom: +rows[2] - 1, left: 0, right: null }
    }
    const [, l, t, r, b] = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+)?)?$/.exec(cells)!
    return {
      top: +t - 1,
      bottom: r ? (b ? +b - 1 : null) : +t - 1,
      left: columnIndex(l),
      right: r ? columnIndex(r) : columnIndex(l),
    }
  }

  async tabTitles() {
    return this.tabs
  }

  async addTab(tab: string) {
    this.tabs.push(tab)
    this.columnCount = 26
  }

  /** The tab's width, which writes may not go past. */
  columnCount = 200

  async ensureColumns(_tab: string, count: number) {
    this.columnCount = Math.max(this.columnCount, count)
  }

  async get(range: string) {
    const { top, bottom, left, right } = this.parse(range)
    return this.grid
      .slice(top, bottom === null ? undefined : bottom + 1)
      .map((row) => row.slice(left, right === null ? undefined : right + 1))
  }

  private write(top: number, left: number, values: Cell[][]) {
    const right = left + Math.max(...values.map((row) => row.length)) - 1
    if (right >= this.columnCount) {
      throw new Error('Range exceeds grid limits')
    }
    values.forEach((row, i) => {
      const target = (this.grid[top + i] ??= [])
      row.forEach((cell, j) => {
        target[left + j] = String(cell)
      })
    })
  }

  async update(range: string, values: Cell[][]) {
    const { top, left } = this.parse(range)
    this.write(top, left, values)
  }

  async append(_range: string, values: Cell[][]) {
    this.write(this.grid.length, 0, values)
  }

  async batchUpdate(data: { range: string; values: Cell[][] }[]) {
    for (const { range, values } of data) await this.update(range, values)
  }

  /** A row's cells by header, for assertions. */
  row(row: number) {
    return Object.fromEntries(
      this.grid[0].map((column, i) => [column, this.grid[row - 1][i] ?? '']),
    )
  }
}

async function open(sheets: FakeSheets) {
  const store = new SheetSubmissionStore(sheets as unknown as Sheets, 'normal')
  await store.prepare()
  return store
}

const meta = (id: string, version: number) => ({
  投稿編號: id,
  版本: version,
  狀態: '已驗證',
  [columns[columns.length - 1]]: 'last answer',
})

describe('the Google Sheet tab', () => {
  it('writes the header row of an empty tab', async () => {
    const sheets = new FakeSheets()
    sheets.tabs = []
    await open(sheets)
    expect(sheets.tabs).toEqual([title])
    expect(sheets.grid[0]).toEqual(columns)
  })

  it('reads and writes by header, around the organizers’ own columns', async () => {
    const sheets = new FakeSheets()
    // 無效 inserted after 投稿編號, 備註 at the end, and two columns swapped.
    const header = [...columns]
    ;[header[1], header[2]] = [header[2], header[1]]
    header.splice(1, 0, '無效')
    header.push('', '備註')
    sheets.grid = [header]

    const store = await open(sheets)
    await store.append({ ...meta('N001', 1), 無效: '' })
    expect(sheets.row(2)).toMatchObject({
      投稿編號: 'N001',
      版本: '1',
      狀態: '已驗證',
      無效: '',
      [columns[columns.length - 1]]: 'last answer',
    })

    sheets.grid[1][1] = '撤稿'
    expect(await store.index()).toMatchObject([
      { row: 2, id: 'N001', version: 1, status: 'verified' },
    ])
    expect(await store.read(2)).toMatchObject({ 無效: '撤稿', 版本: '1' })

    await store.setStatus([{ row: 2, status: 'superseded' }])
    expect(sheets.row(2).狀態).toBe('已取代')
  })

  it('follows a column inserted while the Worker runs', async () => {
    const sheets = new FakeSheets()
    sheets.grid = [[...columns]]
    await (await open(sheets)).append(meta('N001', 1))

    // An organizer inserts 無效 as the first column.
    sheets.grid = sheets.grid.map((row, i) => [i ? '' : '無效', ...row])
    await (await open(sheets)).append(meta('N001', 2))
    expect(sheets.row(3)).toMatchObject({ 投稿編號: 'N001', 版本: '2' })
    expect(sheets.row(3)[columns[columns.length - 1]]).toBe('last answer')
  })

  it('adds a missing form column after the last named one', async () => {
    const last = columns[columns.length - 1]
    const sheets = new FakeSheets()
    // 無效 and a blank column after it; the tab is exactly that wide.
    sheets.grid = [
      [
        ...columns.filter((column) => column !== '版本' && column !== last),
        '無效',
        '',
      ],
      ['N001', '已驗證'],
    ]
    sheets.columnCount = sheets.grid[0].length

    const store = await open(sheets)
    expect(sheets.grid[0]).toEqual([
      ...columns.filter((column) => column !== '版本' && column !== last),
      '無效',
      '版本',
      last,
    ])
    await store.append(meta('N001', 2))
    expect(sheets.row(3)).toMatchObject({
      版本: '2',
      [last]: 'last answer',
      無效: '',
    })

    // The next request finds the columns and adds nothing.
    await open(sheets)
    expect(sheets.grid[0]).toHaveLength(columns.length + 1)
  })

  it('widens a new tab past its 26 columns for the header', async () => {
    const sheets = new FakeSheets()
    sheets.tabs = []
    await open(sheets)
    expect(sheets.columnCount).toBeGreaterThanOrEqual(columns.length)
  })

  it('stops writing when a form column appears twice', async () => {
    const sheets = new FakeSheets()
    sheets.grid = [[...columns, '版本']]
    await expect(open(sheets)).rejects.toThrow('"版本" appear twice')
  })
})
