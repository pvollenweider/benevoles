import { describe, it, expect } from "vitest"
import ExcelJS from "exceljs"
import { cellText, decodeCsv, parseCsv, parseXlsx } from "../csv-import"
import { membersCsv } from "../data-export"
import { MEMBER_NAME_MAX, MEMBER_PHONE_MAX, MEMBER_TAG_MAX, MEMBER_TAGS_MAX } from "../text-limits"
import { textsOf } from "@/i18n/testing"

const tExport = textsOf("membersExport")

describe("parseCsv — header detection", () => {
  it("detects standard French headers", () => {
    const csv = "prenom,nom,email,telephone,tags\nAlice,Martin,alice@x.com,+41 79 1,bar"
    const result = parseCsv(csv)
    expect(result.detectedColumns.firstName).toBe("prenom")
    expect(result.detectedColumns.lastName).toBe("nom")
    expect(result.detectedColumns.email).toBe("email")
    expect(result.detectedColumns.phone).toBe("telephone")
    expect(result.detectedColumns.tags).toBe("tags")
  })

  it("detects accented and capitalised variants", () => {
    const csv = "Prénom,Nom de famille,E-mail,Téléphone,Tags\nBob,Dupont,bob@x.com,,musicien"
    const result = parseCsv(csv)
    expect(result.detectedColumns.firstName).toBe("Prénom")
    expect(result.detectedColumns.lastName).toBe("Nom de famille")
    expect(result.detectedColumns.email).toBe("E-mail")
    expect(result.detectedColumns.phone).toBe("Téléphone")
  })

  it("detects English headers (firstName, lastName)", () => {
    const csv = "firstName,lastName,email\nAlice,M,a@x.com"
    const result = parseCsv(csv)
    expect(result.detectedColumns.firstName).toBe("firstName")
    expect(result.detectedColumns.lastName).toBe("lastName")
  })
})

describe("parseCsv — row validation", () => {
  it("parses a clean CSV with all fields", () => {
    const csv = `prenom,nom,email,telephone,tags
Alice,Martin,alice@x.com,+41 79 123 45 67,"parent CM2,bar"
Bob,Dupont,bob@x.com,,musicien`
    const result = parseCsv(csv)
    expect(result.errors).toHaveLength(0)
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]).toEqual({
      line: 2,
      firstName: "Alice",
      lastName: "Martin",
      email: "alice@x.com",
      phone: "+41 79 123 45 67",
      tags: ["parent CM2", "bar"],
    })
    expect(result.rows[1]).toEqual({
      line: 3,
      firstName: "Bob",
      lastName: "Dupont",
      email: "bob@x.com",
      phone: undefined,
      tags: ["musicien"],
    })
  })

  it("supports semicolon and pipe separators in tags column", () => {
    const csv = `prenom,nom,tags\nAlice,M,"a;b|c,d"`
    const result = parseCsv(csv)
    expect(result.rows[0]?.tags).toEqual(["a", "b", "c", "d"])
  })

  it("reports an error for rows missing the first name", () => {
    const csv = "prenom,nom\n,Martin"
    const result = parseCsv(csv)
    expect(result.rows).toHaveLength(0)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].reason).toMatch(/Pr[ée]nom/i)
    expect(result.errors[0].line).toBe(2)
  })

  it("reports an error for rows missing the last name", () => {
    const csv = "prenom,nom\nAlice,"
    const result = parseCsv(csv)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].reason).toMatch(/Nom/i)
  })

  it("reports an error for invalid emails", () => {
    const csv = "prenom,nom,email\nAlice,M,not-an-email"
    const result = parseCsv(csv)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].reason).toMatch(/Email invalide/i)
  })

  it("returns empty preview for an empty file", () => {
    const result = parseCsv("")
    expect(result.rows).toHaveLength(0)
    expect(result.errors).toHaveLength(0)
  })

  it("ignores rows with neither prenom nor nom but reports them as errors", () => {
    const csv = "prenom,nom\n,\nAlice,Martin"
    const result = parseCsv(csv)
    expect(result.rows).toHaveLength(1)
    expect(result.errors).toHaveLength(1)
  })
})

describe("parseCsv — email normalization (#310)", () => {
  it("stores emails trimmed and lower-cased", () => {
    const result = parseCsv("prenom,nom,email\nAlice,Martin, Alice.Martin@Example.COM ")
    expect(result.rows[0].email).toBe("alice.martin@example.com")
  })
})

describe("parseCsv — « Étiquettes » column", () => {
  it("reads an « Étiquettes » column as the members' tags, with or without the accent", () => {
    for (const header of ["Étiquettes", "etiquettes", "Étiquette"]) {
      const result = parseCsv(`prenom,nom,email,${header}\nAlice,Martin,alice@x.com,bar`)
      expect(result.detectedColumns.tags).toBe(header)
      expect(result.rows[0].tags).toEqual(["bar"])
    }
  })
})

describe("parseCsv — one valid address per member", () => {
  const rowFor = (emailCell: string) => parseCsv(`prenom,nom,email\nAlice,Martin,${emailCell}`)

  it.each([
    ["a list separated by a comma", '"alice@example.com, eve@example.net"'],
    ["a list separated by a semicolon", '"alice@example.com;eve@example.net"'],
    ["two addresses on two lines (CRLF)", '"alice@example.com\r\neve@example.net"'],
    ["a space inside", '"alice martin@example.com"'],
    ["extra headers after the address", '"alice@example.com?bcc=eve@example.net"'],
    ["a display name", '"Alice <alice@example.com>"'],
    ["no domain", "alice@"],
  ])("refuses %s as a line error", (_label, cell) => {
    const result = rowFor(cell)
    expect(result.rows).toHaveLength(0)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toMatchObject({ line: 2 })
    expect(result.errors[0].reason).toMatch(/Email invalide/)
  })

  it("accepts an address with spaces or a line break around it, normalized", () => {
    const result = parseCsv('prenom,nom,email\r\nAlice,Martin,"  Alice@Example.COM \r\n"\r\nBob,Dupont, bob@example.com ')
    expect(result.errors).toHaveLength(0)
    expect(result.rows.map((r) => r.email)).toEqual(["alice@example.com", "bob@example.com"])
  })

  it("still accepts a member without an address", () => {
    const result = rowFor("")
    expect(result.errors).toHaveLength(0)
    expect(result.rows[0].email).toBeUndefined()
  })
})

describe("parseCsv — per-cell limits", () => {
  const head = "prenom,nom,email,telephone,tags\n"
  const long = (n: number) => "a".repeat(n)

  it("reports an over-long first name, last name or phone as a row error, never truncated", () => {
    const result = parseCsv(`${head}${long(MEMBER_NAME_MAX + 1)},Martin,a@x.com,,\nAlice,${long(MEMBER_NAME_MAX + 1)},b@x.com,,\nBob,Dupont,c@x.com,${long(MEMBER_PHONE_MAX + 1)},`)
    expect(result.rows).toEqual([])
    expect(result.errors.map((e) => e.line)).toEqual([2, 3, 4])
    expect(result.errors[0].reason).toContain("prénom")
    expect(result.errors[1].reason).toContain("nom")
    expect(result.errors[2].reason).toContain("téléphone")
    expect(result.errors.every((e) => e.reason.includes("caractères au maximum"))).toBe(true)
  })

  it("accepts cells exactly at the limits", () => {
    const result = parseCsv(`${head}${long(MEMBER_NAME_MAX)},${long(MEMBER_NAME_MAX)},a@x.com,${long(MEMBER_PHONE_MAX)},${long(MEMBER_TAG_MAX)}`)
    expect(result.errors).toEqual([])
    expect(result.rows[0].firstName).toHaveLength(MEMBER_NAME_MAX)
    expect(result.rows[0].tags).toEqual([long(MEMBER_TAG_MAX)])
  })

  it("reports a tag that is too long and a cell with too many tags", () => {
    const tooMany = Array.from({ length: MEMBER_TAGS_MAX + 1 }, (_, i) => `t${i}`).join(";")
    const result = parseCsv(`${head}Alice,Martin,a@x.com,,${long(MEMBER_TAG_MAX + 1)}\nBob,Dupont,b@x.com,,${tooMany}`)
    expect(result.rows).toEqual([])
    expect(result.errors.map((e) => e.line)).toEqual([2, 3])
    expect(result.errors[0].reason).toContain("étiquette")
    expect(result.errors[1].reason).toContain("étiquette")
  })

  it("keeps the valid rows of a file that also has an over-long one", () => {
    const result = parseCsv(`${head}Alice,Martin,a@x.com,,\n${long(MEMBER_NAME_MAX + 1)},Dupont,b@x.com,,`)
    expect(result.rows.map((r) => r.firstName)).toEqual(["Alice"])
    expect(result.errors).toHaveLength(1)
  })
})

// #1579: Excel in French and the application's own exports separate columns with « ; ».
describe("parseCsv — separator", () => {
  it("reads a semicolon file", () => {
    const result = parseCsv("Prénom;Nom;Email\nAline;Favre;aline@example.org\n")
    expect(result.errors).toEqual([])
    expect(result.rows).toEqual([{ line: 2, firstName: "Aline", lastName: "Favre", email: "aline@example.org", phone: undefined, tags: undefined }])
    expect(result.detectedColumns).toMatchObject({ firstName: "Prénom", lastName: "Nom", email: "Email" })
  })

  it("reads a semicolon file that starts with a BOM, from a string or a buffer", () => {
    const file = "\uFEFFPrénom;Nom\r\nAline;Favre\r\n"
    expect(parseCsv(file).rows).toMatchObject([{ firstName: "Aline", lastName: "Favre" }])
    expect(parseCsv(Buffer.from(file)).rows).toMatchObject([{ firstName: "Aline", lastName: "Favre" }])
  })

  it("keeps reading a comma file whose quoted tags cell holds every tag separator", () => {
    const result = parseCsv('prenom,nom,tags\nAline,Favre,"a;b|c,d"')
    expect(result.rows[0].tags).toEqual(["a", "b", "c", "d"])
  })

  it("chooses the separator from the header line, not from the data", () => {
    expect(parseCsv("prenom,nom,tags\nAline,Favre,a;b;c").rows[0].tags).toEqual(["a", "b", "c"])
    expect(parseCsv('prenom;nom;tags\nAline;Favre;"a,b"').rows[0].tags).toEqual(["a", "b"])
    expect(parseCsv('"Nom, prénom d\'usage";prenom;nom\nx;Aline;Favre').rows).toMatchObject([{ firstName: "Aline", lastName: "Favre" }])
  })

  it("reads the members export back, phone included", () => {
    const exported = membersCsv(tExport, [{
      firstName: "Aline", lastName: "Favre", email: "aline@example.org", phone: "+41 79 000 10 01", tags: ["bar", "montage"], active: true,
      birthDate: null, availabilityPeriods: [], availabilityNote: null, notes: null, registrationCount: 0, createdAt: new Date("2026-01-05T10:00:00Z"),
    } as unknown as Parameters<typeof membersCsv>[1][number]], "Europe/Zurich")
    const result = parseCsv(Buffer.from(exported))
    expect(result.errors).toEqual([])
    expect(result.rows).toEqual([{ line: 2, firstName: "Aline", lastName: "Favre", email: "aline@example.org", phone: "+41 79 000 10 01", tags: ["bar", "montage"] }])
  })
})

describe("parseCsv — line numbers (#1555)", () => {
  it("numbers a row by its line in the file after a blank line", () => {
    const result = parseCsv("Prénom,Nom\nAline,Favre\n\n,Rochat\n")
    expect(result.rows.map((r) => r.line)).toEqual([2])
    expect(result.errors).toEqual([expect.objectContaining({ line: 4 })])
  })

  it("numbers a row after several blank lines and a CRLF file", () => {
    const result = parseCsv("Prénom,Nom\r\nAline,Favre\r\n\r\n\r\n,Rochat\r\n")
    expect(result.errors).toEqual([expect.objectContaining({ line: 5 })])
  })

  it.each([
    ["LF", "\n"],
    ["CRLF", "\r\n"],
  ])("numbers a later row after a quoted cell with a line break (%s)", (_label, eol) => {
    const file = ["Prénom,Nom", 'Aline,"Favre', 'Rochat"', ",Dupont", "Bob,Martin", ",Roux"].join(eol)
    const result = parseCsv(file)
    expect(result.rows.map((r) => r.line)).toEqual([2, 5])
    expect(result.errors.map((e) => e.line)).toEqual([4, 6])
  })

  it("numbers a faulty multi-line row by the line where it starts", () => {
    const result = parseCsv('Prénom,Nom\n\nAline,Favre\n"",\n"Bob\nJr",\n')
    expect(result.errors.map((e) => e.line)).toEqual([4, 5])
  })
})

describe("parseCsv — line numbers in a CR-only file (#1555)", () => {
  it("numbers rows by line, a multi-line row by the line where it starts", () => {
    const result = parseCsv('Prénom,Nom\rAline,Favre\r\r,Rochat\r"Bob\rJr",\rEve,Roux')
    expect(result.rows.map((r) => r.line)).toEqual([2, 7])
    expect(result.errors.map((e) => e.line)).toEqual([4, 5])
  })
})

describe("parseCsv — line numbers after a whitespace-only line (#1555)", () => {
  it.each([
    ["one", "Prénom,Nom\nAline,Favre\n  \n,Rochat\n"],
    ["empty and whitespace-only", "Prénom,Nom\nAline,Favre\n\n  \n,Rochat\n"],
  ])("counts %s line(s) before a faulty row", (_label, file) => {
    const expected = file.split("\n").indexOf(",Rochat") + 1
    expect(parseCsv(file).errors).toEqual([expect.objectContaining({ line: expected })])
  })
})

describe("file encodings and spreadsheet cells (#1790)", () => {
  it("reads a CSV saved by Excel in Windows-1252, and keeps UTF-8 as it is", () => {
    const latin = Buffer.from("Prénom;Nom;Email\nAndré;Bégin;andre@example.org\n", "latin1")
    expect(decodeCsv(latin)).toBe("Prénom;Nom;Email\nAndré;Bégin;andre@example.org\n")
    expect(parseCsv(latin).rows[0]).toMatchObject({ firstName: "André", lastName: "Bégin", email: "andre@example.org" })
    const utf8 = Buffer.from("\uFEFFPrénom;Nom\nZoë;Müller\n", "utf8")
    expect(parseCsv(utf8).rows[0]).toMatchObject({ firstName: "Zoë", lastName: "Müller" })
  })

  it("gives the text a cell shows, not « [object Object] »", () => {
    expect(cellText({ text: "lea@example.org", hyperlink: "mailto:lea@example.org" })).toBe("lea@example.org")
    expect(cellText({ richText: [{ text: "Fa" }, { text: "vre" }] })).toBe("Favre")
    expect(cellText({ formula: "A1", result: "Rochat" } as ExcelJS.CellValue)).toBe("Rochat")
    expect(cellText({ error: "#N/A" } as ExcelJS.CellValue)).toBe("")
    expect(cellText(new Date("1990-05-01T00:00:00Z"))).toBe("1990-05-01")
    expect(cellText(791234567)).toBe("791234567")
    expect(cellText(null)).toBe("")
  })

  it("reads each XLSX column under its own header, an empty header between two others included", async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet("Membres")
    ws.getCell("A1").value = "Prénom"
    ws.getCell("B1").value = "Nom"
    ws.getCell("D1").value = "Email"
    ws.getCell("A2").value = "Léa"
    ws.getCell("B2").value = "Favre"
    ws.getCell("C2").value = "note"
    ws.getCell("D2").value = { text: "lea@example.org", hyperlink: "mailto:lea@example.org" }
    const buffer = Buffer.from(await wb.xlsx.writeBuffer())
    const preview = await parseXlsx(buffer)
    expect(preview.errors).toEqual([])
    expect(preview.rows[0]).toMatchObject({ firstName: "Léa", lastName: "Favre", email: "lea@example.org" })
  })
})
