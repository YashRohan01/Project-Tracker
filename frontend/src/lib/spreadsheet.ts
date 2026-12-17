export interface ParsedSheet {
  headers: string[]
  rows: string[][]
}

function detectDelimiter(firstLine: string): string {
  const candidates = [',', ';', '\t']
  let best = ','
  let bestCount = 0
  for (const d of candidates) {
    const count = firstLine.split(d).length - 1
    if (count > bestCount) {
      best = d
      bestCount = count
    }
  }
  return best
}

/** RFC 4180-style CSV parser: quoted fields, escaped quotes, embedded newlines, CRLF. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(input.split(/\r?\n/, 1)[0] ?? '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) {
    // Excel dates come back as UTC midnight.
    const y = value.getUTCFullYear()
    const m = String(value.getUTCMonth() + 1).padStart(2, '0')
    const d = String(value.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return String(value)
}

function toSheet(raw: string[][]): ParsedSheet {
  const cleaned = raw.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''))
  if (cleaned.length === 0) return { headers: [], rows: [] }
  const [headerRow, ...dataRows] = cleaned
  const width = Math.max(headerRow.length, ...dataRows.map((r) => r.length))
  const headers = Array.from({ length: width }, (_, i) => headerRow[i] || `Column ${i + 1}`)
  const rows = dataRows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''))
  return { headers, rows }
}

export async function readSpreadsheet(file: File): Promise<ParsedSheet> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.xls')) {
    throw new Error('Old .xls files are not supported. Save the file as .xlsx or .csv and try again.')
  }
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser')
    const data = await readSheet(file)
    return toSheet(data.map((r) => r.map(cellToString)))
  }
  return toSheet(parseCsv(await file.text()))
}

function csvEscape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
