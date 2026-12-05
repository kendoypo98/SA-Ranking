// Reads names out of an ITO evaluation workbook (ITO_SA_Evaluation_Format.xlsx).
// Layout: row 5 holds the headings, row 6 the "Maximum points" row, and the names run down column B
// from row 7 until the signature lines ("Evaluated by:", "Date:") at the bottom.
// Runs entirely in the browser: the file is never uploaded anywhere.
import { KINDS, KIND_LIST } from './criteria.js'

const MAX_BYTES = 5 * 1024 * 1024
const NAME_COL = 1 // column B
const FIRST_ROW = 6 // zero-based index of row 7
const STOP = /^(evaluated by|date|prepared by|noted by|checked by|approved by)\b/i

function namesFrom(data) {
  const out = []
  for (const row of data.slice(FIRST_ROW)) {
    const v = row?.[NAME_COL]
    if (typeof v !== 'string') continue
    const name = v.trim().replace(/\s+/g, ' ')
    if (!name) continue
    if (STOP.test(name)) break
    out.push(name)
  }
  return out
}

/**
 * Returns { student: string[], lab: string[] } with whatever the workbook contains.
 * Sheets are matched by name ("Best Student Assistant", "Best in Laboratory") and fall back to
 * their position (1st, 2nd) if the sheets were renamed.
 */
export async function readWorkbook(file) {
  if (!file) throw new Error('Choose a file first.')
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Please choose an .xlsx Excel file.')
  if (file.size > MAX_BYTES) throw new Error('That file is too large (limit 5 MB).')

  const { default: readXlsxFile } = await import('read-excel-file/browser') // loaded only when used
  let sheets
  try {
    sheets = await readXlsxFile(file)
  } catch {
    throw new Error('Could not read that file. Make sure it is a valid .xlsx workbook.')
  }

  const result = {}
  for (const kind of KIND_LIST) {
    const match = sheets.find((s) => kind.sheet.test(s.sheet)) ?? (sheets.length > 1 ? sheets[kind.sheetFallback] : null)
    result[kind.id] = match ? namesFrom(match.data) : []
  }
  if (sheets.length === 1 && !KINDS.student.sheet.test(sheets[0].sheet) && !KINDS.lab.sheet.test(sheets[0].sheet)) {
    result.student = namesFrom(sheets[0].data) // a one-sheet file is treated as the student list
  }
  return result
}
