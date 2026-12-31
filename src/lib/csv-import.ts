// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { parse } from "csv-parse/sync"
import ExcelJS from "exceljs"
import { isValidEmailAddress, normalizeEmail } from "./email-address"
import { tooLong } from "./text-limit-answer"
import { MEMBER_NAME_MAX, MEMBER_PHONE_MAX, MEMBER_TAG_MAX, MEMBER_TAGS_MAX } from "./text-limits"

const say = frenchAnswers("memberAnswers")

export type ParsedMemberRow = {
  /** Line in the file (the header is line 1), for the preview and error messages. */
  line?: number
  firstName: string
  lastName: string
  email?: string
  phone?: string
  tags?: string[]
}

export type ImportError = { line: number; reason: string }
export type ImportPreview = {
  rows: ParsedMemberRow[]
  errors: ImportError[]
  detectedColumns: Record<string, string | null> // canonical -> source header
}

const HEADER_ALIASES: Record<Exclude<keyof ParsedMemberRow, "line">, string[]> = {
  firstName: ["firstname", "first_name", "first name", "prenom", "prénom", "first"],
  lastName: ["lastname", "last_name", "last name", "nom", "famille", "last", "name", "nom de famille"],
  email: ["email", "e-mail", "mail", "courriel", "adresse email", "adresse mail"],
  phone: ["phone", "telephone", "téléphone", "tel", "mobile", "portable", "numero", "numéro"],
  tags: ["tags", "tag", "étiquettes", "étiquette", "labels", "label", "groupes", "categories", "catégories"],
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s_-]+/g, " ")
    .trim()
}

function detectColumns(headers: string[]): Record<string, string | null> {
  const detected: Record<string, string | null> = {
    firstName: null,
    lastName: null,
    email: null,
    phone: null,
    tags: null,
  }
  const normalizedHeaders = headers.map((h) => normalize(h))

  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    for (let i = 0; i < normalizedHeaders.length; i++) {
      if (aliases.some((a) => normalize(a) === normalizedHeaders[i])) {
        detected[canonical] = headers[i]
        break
      }
    }
  }
  return detected
}

function parseTagsValue(value: string): string[] {
  if (!value) return []
  return value
    .split(/[,;|]/)
    .map((t) => t.trim())
    .filter(Boolean)
}

function rowToMember(
  row: Record<string, string>,
  detected: Record<string, string | null>,
  lineNumber: number,
): { ok: true; member: ParsedMemberRow } | { ok: false; error: ImportError } {
  const get = (key: string) => {
    const sourceHeader = detected[key]
    return sourceHeader ? (row[sourceHeader] ?? "").toString().trim() : ""
  }

  const firstName = get("firstName")
  const lastName = get("lastName")

  if (!firstName && !lastName) {
    return { ok: false, error: { line: lineNumber, reason: say("import.noNames") } }
  }
  if (!firstName) {
    return { ok: false, error: { line: lineNumber, reason: say("import.noFirstName") } }
  }
  if (!lastName) {
    return { ok: false, error: { line: lineNumber, reason: say("import.noLastName") } }
  }

  const email = get("email") ? normalizeEmail(get("email")!) : undefined
  // An export writes « '+41… » so a spreadsheet does not read the number as a formula (csvCell):
  // that apostrophe is not part of the number.
  const phone = get("phone").replace(/^'(?=[=+\-@])/, "") || undefined
  const tags = parseTagsValue(get("tags"))

  // The same limits as the other ways of adding a member (text-limits.ts). A cell over its limit is
  // reported, never cut: the organiser fixes the file and sees what was typed.
  const refused =
    firstName.length > MEMBER_NAME_MAX ? tooLong("firstName", MEMBER_NAME_MAX)
    : lastName.length > MEMBER_NAME_MAX ? tooLong("lastName", MEMBER_NAME_MAX)
    : phone && phone.length > MEMBER_PHONE_MAX ? tooLong("phone", MEMBER_PHONE_MAX)
    : tags.length > MEMBER_TAGS_MAX ? say("import.tags", { max: MEMBER_TAGS_MAX })
    : tags.some((t) => t.length > MEMBER_TAG_MAX) ? tooLong("tag", MEMBER_TAG_MAX)
    : null
  if (refused) return { ok: false, error: { line: lineNumber, reason: refused } }

  // The same rule as the other ways of adding a member: one address, nothing else in the cell.
  if (email && !isValidEmailAddress(email)) {
    return { ok: false, error: { line: lineNumber, reason: say("import.email", { email }) } }
  }

  return {
    ok: true,
    member: {
      line: lineNumber,
      firstName,
      lastName,
      email,
      phone,
      tags: tags.length > 0 ? tags : undefined,
    },
  }
}

/**
 * The column separator of a CSV file, read on its header line: « ; » when the header has more
 * semicolons than commas outside quotes, « , » otherwise. Excel with French settings and the
 * application's own exports (csvDocument) write « ; ». Only one separator is used for the whole
 * file, so a tags cell such as « a;b » in a comma file stays one cell.
 */
export function csvDelimiter(text: string): "," | ";" {
  let commas = 0
  let semicolons = 0
  let quoted = false
  for (const ch of text.replace(/^\uFEFF/, "")) {
    if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === "\n" || ch === "\r")) break
    else if (!quoted && ch === ",") commas++
    else if (!quoted && ch === ";") semicolons++
  }
  return semicolons > commas ? ";" : ","
}

/**
 * The file's text (#1790): UTF-8 when it is valid UTF-8 (a BOM included), otherwise Windows-1252,
 * the encoding Excel uses for « CSV (séparateur : point-virgule) » on a French Windows. Read as
 * UTF-8, such a file turned every « é » into « � » without any error.
 */
export function decodeCsv(content: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content)
  } catch {
    return new TextDecoder("windows-1252").decode(content)
  }
}

export function parseCsv(content: string | Buffer): ImportPreview {
  const text = typeof content === "string" ? content : decodeCsv(content)
  // CRLF becomes LF before parsing: the parser counts a CRLF inside a quoted cell as two lines, which
  // would shift every later line number. The line break kept in such a cell is only whitespace to us.
  const records = parse(text.replace(/\r\n/g, "\n"), {
    bom: true,
    delimiter: csvDelimiter(text),
    columns: true,
    skip_empty_lines: true,
    trim: true,
    info: true,
    raw: true,
  }) as { record: Record<string, string>; raw: string; info: { lines: number } }[]

  if (records.length === 0) {
    return { rows: [], errors: [], detectedColumns: {} }
  }

  const detected = detectColumns(Object.keys(records[0].record))
  const rows: ParsedMemberRow[] = []
  const errors: ImportError[] = []

  records.forEach(({ record, raw, info }) => {
    // info.lines is the line where the record ends; blank lines and multi-line quoted cells make it
    // differ from the record index. The raw text carries the blank lines that precede the record
    // and its own terminator, which are not part of it.
    const ownBreaks = raw.replace(/^\s*[\r\n]/, "").replace(/[\r\n]$/, "").match(/\r|\n/g)?.length ?? 0
    const result = rowToMember(record, detected, info.lines - ownBreaks)
    if (result.ok) rows.push(result.member)
    else errors.push(result.error)
  })

  return { rows, errors, detectedColumns: detected }
}

export async function parseXlsx(buffer: Buffer): Promise<ImportPreview> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  if (!ws) return { rows: [], errors: [], detectedColumns: {} }

  // Each header with its own column number (#1790): an empty header cell between two others is
  // skipped without shifting the columns after it.
  const headers: { name: string; col: number }[] = []
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
    const name = cellText(cell.value).trim()
    if (name) headers.push({ name, col })
  })
  if (headers.length === 0) return { rows: [], errors: [], detectedColumns: {} }

  const detected = detectColumns(headers.map((h) => h.name))
  const rows: ParsedMemberRow[] = []
  const errors: ImportError[] = []

  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return // skip header
    const data: Record<string, string> = {}
    for (const h of headers) data[h.name] = cellText(row.getCell(h.col).value)
    const result = rowToMember(data, detected, rowNumber)
    if (result.ok) rows.push(result.member)
    else errors.push(result.error)
  })

  return { rows, errors, detectedColumns: detected }
}

/**
 * The text a spreadsheet cell shows (#1790). ExcelJS gives an object for a link, rich text, a
 * formula or an error, which String() turned into « [object Object] »: an email typed in Excel
 * becomes a mailto link, so its address was lost.
 */
export function cellText(value: ExcelJS.CellValue | undefined): string {
  if (value == null) return ""
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value !== "object") return String(value)
  if ("richText" in value) return value.richText.map((r) => r.text).join("")
  if ("text" in value) return typeof value.text === "string" ? value.text : cellText(value.text)
  if ("result" in value) return cellText(value.result as ExcelJS.CellValue)
  return ""
}
