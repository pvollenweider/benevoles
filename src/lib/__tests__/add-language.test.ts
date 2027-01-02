import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { copyTexts, status, textFiles, wire, wirePairs } from "../../../scripts/add-language.mjs"

// The tool of docs/ajouter-une-langue.md, on a copy of the sources.
let root = ""
const read = (file: string) => readFileSync(path.join(root, file), "utf-8")

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "add-language-"))
  cpSync("messages", path.join(root, "messages"), { recursive: true })
  mkdirSync(path.join(root, "src"))
  for (const dir of ["app", "components", "i18n", "lib"]) cpSync(`src/${dir}`, path.join(root, "src", dir), { recursive: true, filter: (from) => !from.includes("__tests__") })
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("adding a language", () => {
  it("copies what a person has to translate, and never writes over a translation", () => {
    const files = textFiles("xx", root).map(([, own]) => path.relative(root, own))
    expect(files).toContain("messages/xx/shared/shift-info.json")
    expect(files.filter((f) => /\/(site|operator)\//.test(f))).toEqual([])
    expect(copyTexts("xx", root)).toBe(files.length)
    writeFileSync(path.join(root, files[0]), "{}")
    expect(copyTexts("xx", root)).toBe(0)
    expect(read(files[0])).toBe("{}")
  })

  it("says what is left: missing keys, unknown keys, sentences still in English", () => {
    const [first, second] = status("xx", root)
    expect([first.missing.length > 0, first.same]).toEqual([true, []])
    expect([second.missing, second.unknown, second.same.length]).toEqual([[], [], second.total])
    writeFileSync(path.join(root, first.file), JSON.stringify({ ...JSON.parse(readFileSync(path.join(root, first.file.replace("/xx/", "/en/")), "utf-8")), invented: "x" }))
    expect(status("xx", root)[0]).toMatchObject({ missing: [], unknown: ["invented"] })
  })

  it("wires the list, the indexes, the manifest and every file that holds its texts in each language", () => {
    const changed = wire("xx", "Ixixi", root)
    expect(read("src/i18n/locales.ts")).toContain('[DEFAULT_LOCALE, ENGLISH, "xx"')
    expect(read("src/i18n/locales.ts")).toContain('xx: "Ixixi"')
    expect(read("src/i18n/messages.ts")).toMatch(/import \* as xx from ".\/domains\/xx"[\s\S]*en: english, xx/)
    expect(read("src/app/my/manifest.xx.webmanifest/route.ts")).toContain('volunteerManifest("xx")')
    expect(read("src/i18n/domains/xx/events.ts")).not.toContain("messages/en/")
    expect(existsSync(path.join(root, "src/i18n/domains/xx/index.ts"))).toBe(true)
    for (const file of changed.filter((f) => !/i18n\/(domains|locales|messages)|manifest\./.test(f))) {
      const imported = [...read(file).matchAll(/^import (\w+) from "[^"]*\/xx\//gm)].map((m) => m[1])
      for (const name of imported) expect(read(file).split(new RegExp(`\\b${name}\\b`)).length, `${file}: ${name}`).toBeGreaterThan(2)
    }
  })
})

describe("the entry of the new language", () => {
  const imports = 'import fr from "../../messages/fr/a/b.json"\nimport en from "../../messages/en/a/b.json"\n'
  it("is written next to the English one, in the same form", () => {
    expect(wirePairs(`${imports}const t = viewTexts("b", { fr, en: en })\n`, "de")).toContain("{ fr, en: en, de: enDe }")
    expect(wirePairs(`${imports}const T = { fr: make(fr), en: make({ ...en, a: [1, 2] }) }\n`, "de")).toContain("en: make({ ...en, a: [1, 2] }), de: make({ ...enDe, a: [1, 2] }) }")
    expect(wirePairs(`${imports}const T = {\n  fr: fr,\n  en: en,\n}\n`, "de")).toContain("  en: en,\n  de: enDe,\n}")
  })

  it("keeps English for the public site, and leaves other files alone", () => {
    const site = 'import home from "../../messages/en/site/home.json"\nconst T = { fr, en: home }\n'
    expect(wirePairs(site, "de")).toBe('import home from "../../messages/en/site/home.json"\nconst T = { fr, en: home, de: home }\n')
    expect(wirePairs('const T = { fr: "au", en: "to" }\n', "de")).toBe('const T = { fr: "au", en: "to" }\n')
  })
})
