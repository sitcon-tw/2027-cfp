import type { SessionTypeId } from '@/lib/session-type-ids'
import {
  getContactEmailColumn,
  getSheetColumns,
  getSheetMetaColumn,
  getSheetStatusLabel,
  getSheetTitle,
  parseSheetStatus,
  sheetMetaKeys,
  type SheetStatus,
} from '@/lib/submission'

import { a1, columnLetter, Sheets, type Cell } from './sheets'

/** Where a version of a submission sits in its tab. */
export interface RowRef {
  /** 1-based sheet row. */
  row: number
  id: string
  version: number
  status: SheetStatus | null
  /** The contact address (`getContactEmail`) of this version. */
  email: string
}

export interface StatusChange {
  row: number
  status: SheetStatus
  /** Also fills 驗證時間. */
  verifiedAt?: string
}

/** One session type's rows. The handlers only see this interface. */
export interface SubmissionStore {
  /** Every row's ID, version, status and contact address. */
  index(): Promise<RowRef[]>
  /** A row's cells by column header. */
  read(row: number): Promise<Record<string, string>>
  /** Appends a row; cells by column header, missing ones left empty. */
  append(cells: Record<string, Cell>): Promise<void>
  setStatus(changes: StatusChange[]): Promise<void>
}

// Tabs known to exist in this isolate, so `prepare` can skip looking.
const knownTabs = new Set<string>()

/**
 * A session type's tab in the Google Sheet. Its header row holds metadata,
 * then every field's `column`, from forms.json; a missing tab is created,
 * and a column missing from the header is added after the last one. Cells
 * are read and written by header name, so the organizers may add their own
 * columns anywhere (無效, 備註, …) and move columns around; columns not in
 * forms.json are never checked. The header is read again on every request,
 * so a column added while the Worker runs can't shift answers into the
 * wrong cells. A column of forms.json that appears twice stops every write.
 */
export class SheetSubmissionStore implements SubmissionStore {
  private readonly sheets: Sheets
  private readonly title: string
  private readonly columns: string[]
  private readonly emailColumn: string
  /** The tab's header row, trimmed; read by `prepare`. */
  private header: string[] = []

  constructor(sheets: Sheets, type: SessionTypeId) {
    this.sheets = sheets
    this.title = getSheetTitle(type)
    this.columns = getSheetColumns(type)
    this.emailColumn = getContactEmailColumn(type)
  }

  async prepare() {
    const key = `${this.sheets.spreadsheetId} ${this.title}`
    if (!knownTabs.has(key)) {
      if (!(await this.sheets.tabTitles()).includes(this.title)) {
        await this.sheets.addTab(this.title)
      }
      knownTabs.add(key)
    }
    const [row = []] = await this.sheets.get(a1(this.title, '1:1'))
    // Without trailing blanks, so added columns go right after the last
    // named one.
    const header = row.map((cell) => cell.trim())
    while (header.length && !header[header.length - 1]) header.pop()
    const problem = headerProblem(header, this.columns)
    if (problem) {
      throw new Error(`Sheet tab "${this.title}": ${problem}`)
    }
    const missing = this.columns.filter((column) => !header.includes(column))
    if (missing.length) {
      // Requests racing here read the same header, so they write the same
      // names into the same cells.
      await this.sheets.ensureColumns(
        this.title,
        header.length + missing.length,
      )
      await this.sheets.update(
        a1(this.title, `${columnLetter(header.length)}1`),
        [missing],
      )
      header.push(...missing)
    }
    this.header = header
  }

  /** The 0-based index of `column` in the tab. */
  private position(column: string) {
    const index = this.header.indexOf(column)
    if (index < 0) throw new Error(`Column "${column}" is not prepared`)
    return index
  }

  private metaPosition(key: (typeof sheetMetaKeys)[number]) {
    return this.position(getSheetMetaColumn(key))
  }

  async index(): Promise<RowRef[]> {
    const id = this.metaPosition('id')
    const version = this.metaPosition('version')
    const status = this.metaPosition('status')
    const email = this.position(this.emailColumn)
    const last = columnLetter(Math.max(id, version, status, email))
    const rows = await this.sheets.get(a1(this.title, `A2:${last}`))
    return rows.flatMap((cells, index) =>
      cells[id]
        ? [
            {
              row: index + 2,
              id: cells[id],
              version: Number(cells[version]) || 0,
              status: parseSheetStatus(cells[status] ?? ''),
              email: (cells[email] ?? '').trim(),
            },
          ]
        : [],
    )
  }

  /** Every named column of the row, the organizers' own ones included. */
  async read(row: number) {
    const last = columnLetter(this.header.length - 1)
    const [cells = []] = await this.sheets.get(
      a1(this.title, `A${row}:${last}${row}`),
    )
    return Object.fromEntries(
      this.header.flatMap((column, index) =>
        column ? [[column, cells[index] ?? '']] : [],
      ),
    )
  }

  async append(cells: Record<string, Cell>) {
    await this.sheets.append(a1(this.title, 'A1'), [
      this.header.map((column) => (column ? (cells[column] ?? '') : '')),
    ])
  }

  async setStatus(changes: StatusChange[]) {
    const status = columnLetter(this.metaPosition('status'))
    const verifiedAt = columnLetter(this.metaPosition('verifiedAt'))
    await this.sheets.batchUpdate(
      changes.flatMap((change) => [
        {
          range: a1(this.title, `${status}${change.row}`),
          values: [[getSheetStatusLabel(change.status)]],
        },
        ...(change.verifiedAt
          ? [
              {
                range: a1(this.title, `${verifiedAt}${change.row}`),
                values: [[change.verifiedAt]],
              },
            ]
          : []),
      ]),
    )
  }
}

/**
 * Why a tab's header row can't hold this type's columns, or `undefined`
 * when it can: no column of forms.json may appear twice, since its answers
 * would have two places to go. Missing ones are added by `prepare`; other
 * columns are the organizers' own and are allowed.
 */
export function headerProblem(
  actual: readonly string[],
  expected: readonly string[],
): string | undefined {
  const names = actual.map((cell) => cell.trim())
  const twice = expected.filter(
    (column) => names.indexOf(column) !== names.lastIndexOf(column),
  )
  if (twice.length) {
    return `column(s) ${twice.map((c) => `"${c}"`).join(', ')} appear twice`
  }
  return undefined
}
