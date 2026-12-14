// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import ExcelJS from "exceljs"

// GHSA-2756-j7rr-9464: unzipper is forced to 0.12.5 (package.json "overrides"). exceljs 4.4.0 asks
// for ^0.10.11, and 0.12.x breaks its streaming reader (WorkbookReader), the only exceljs code that
// uses unzipper. The application reads workbooks with wb.xlsx.load (JSZip): these tests keep it so.

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === "node_modules" || name === "generated" || name === "__tests__") return []
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx|mjs|js)$/.test(name) ? [path] : []
  })
}

describe("exceljs with the patched unzipper", () => {
  it("installs unzipper 0.12.5 or later", () => {
    const { version } = JSON.parse(readFileSync(join(process.cwd(), "node_modules/unzipper/package.json"), "utf8"))
    const [major, minor, patch] = String(version).split(".").map(Number)
    expect(major > 0 || minor > 12 || (minor === 12 && patch >= 5)).toBe(true)
  })

  it("never uses the streaming workbook reader, which the patched unzipper breaks", () => {
    const users = [...sourceFiles(join(process.cwd(), "src")), ...sourceFiles(join(process.cwd(), "scripts"))]
      .filter((file) => /WorkbookReader|stream\.xlsx|\.xlsx\.read\(/.test(readFileSync(file, "utf8")))
    expect(users).toEqual([])
  })

  it("still writes and loads a workbook the way the import does", async () => {
    const out = new ExcelJS.Workbook()
    const sheet = out.addWorksheet("Membres")
    sheet.addRow(["prénom", "nom", "email"])
    sheet.addRow(["Nadia", "Berset", "nadia.berset@example.ch"])
    const buffer = await out.xlsx.writeBuffer()

    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buffer as ArrayBuffer)
    expect(wb.worksheets[0].getRow(2).values).toEqual([undefined, "Nadia", "Berset", "nadia.berset@example.ch"])
  })
})
