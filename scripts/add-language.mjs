// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Adds a language to the application, in three steps (docs/ajouter-une-langue.md):
//
//   node scripts/add-language.mjs texts de           copies the English texts, to be translated
//   node scripts/add-language.mjs status de          says what is left to translate
//   node scripts/add-language.mjs wire de Deutsch    makes the application use them
//
// Until the last step, nothing in the application reads the new files: a translation can arrive in
// several pull requests. The last step leaves to a person the words that are in the code: TypeScript
// names each place.

import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const MODEL = "en"
/** The public site exists in French and in English only; the operator's screens in French only. */
const NOT_TRANSLATED = new Set(["site", "operator"])

const filesIn = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).toSorted()
const flat = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${at}${k}.`) : [[`${at}${k}`, v]]))
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf-8"))
const isText = (value) => typeof value === "string" && value.split(/\{\w+[,}]|<\/?\w+>/).some((part) => /\p{L}{2,}/u.test(part))

/** The files to translate: [the English one, the one of the language]. */
export function textFiles(language, root = ".") {
  return ["messages", "src/i18n/ready-made"].flatMap((dir) => {
    const model = path.join(root, dir, MODEL)
    return filesIn(model)
      .filter((file) => !path.relative(model, file).split(path.sep).some((part) => NOT_TRANSLATED.has(part)))
      .map((file) => [file, path.join(root, dir, language, path.relative(model, file))])
  })
}

/** Copies what is not there yet; never writes over a translation. */
export function copyTexts(language, root = ".") {
  const missing = textFiles(language, root).filter(([, own]) => !fs.existsSync(own))
  for (const [model, own] of missing) {
    fs.mkdirSync(path.dirname(own), { recursive: true })
    fs.copyFileSync(model, own)
  }
  return missing.length
}

/** What is left, file by file: absent keys, keys that are no longer used, sentences still in English. */
export function status(language, root = ".") {
  return textFiles(language, root).map(([model, own]) => {
    const source = new Map(flat(readJson(model)))
    const texts = new Map(fs.existsSync(own) ? flat(readJson(own)) : [])
    return {
      file: path.relative(root, own),
      total: [...source.values()].filter(isText).length,
      missing: [...source.keys()].filter((key) => !texts.has(key)),
      unknown: [...texts.keys()].filter((key) => !source.has(key)),
      same: [...source].filter(([key, text]) => isText(text) && texts.get(key) === text).map(([key]) => key),
    }
  })
}

/** Where the value of an entry ends: its comma, or the bracket that closes the object around it. */
function endOfValue(text, start) {
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if ("([{".includes(text[i])) depth++
    if (depth === 0 && ",)]}".includes(text[i])) return text.slice(0, i).trimEnd().length
    if (")]}".includes(text[i])) depth--
  }
  return text.length
}

/**
 * In a file that holds its texts in each language: the import and the entry of the new one, next to
 * the English ones. The texts of the public site stay the English ones.
 */
export function wirePairs(source, language) {
  const suffix = language[0].toUpperCase() + language.slice(1)
  const names = new Map()
  let text = source.replace(/^import (\w+) from "([^"]*\/(?:messages|ready-made)\/)en\/([^"]+)"\n/gm, (line, name, before, after) => {
    if (after.startsWith("site/")) {
      names.set(name, name)
      return line
    }
    names.set(name, `${name}${suffix}`)
    return `${line}import ${name}${suffix} from "${before}${language}/${after}"\n`
  })
  const own = new RegExp(`\\b(${[...names.keys()].join("|")})\\b`, "g")
  let from = 0
  while (names.size > 0) {
    const at = text.slice(from).search(/\ben: /)
    if (at < 0) break
    const start = from + at
    const end = endOfValue(text, start + 4)
    const entry = text.slice(start, end)
    from = end
    if (entry.search(own) < 0) continue
    const added = `${language}${entry.slice(2).replace(own, (name) => names.get(name))}`
    const line = text.slice(text.lastIndexOf("\n", start) + 1, start)
    text = `${text.slice(0, end)}${/^\s*$/.test(line) ? `,\n${line}` : ", "}${added}${text.slice(end)}`
    from = end + added.length
  }
  return text
}

/** The indexes, the list of languages and every file that holds its texts in each language. Returns the files changed. */
export function wire(language, name, root = ".") {
  const changed = []
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
    changed.push(file)
  }
  const edit = (file, ...replacements) => {
    let text = fs.readFileSync(path.join(root, file), "utf-8")
    for (const [before, after] of replacements) {
      if (!text.includes(before)) throw new Error(`${file}: « ${before} » not found`)
      text = text.replace(before, after)
    }
    write(file, text)
  }

  const domains = "src/i18n/domains"
  for (const file of fs.readdirSync(path.join(root, domains, MODEL))) {
    const text = fs.readFileSync(path.join(root, domains, MODEL, file), "utf-8")
    write(`${domains}/${language}/${file}`, file === "site.ts"
      ? `${text.split("\n").slice(0, 2).join("\n")}\n\n/** The public site is in French and in English. */\nexport { siteViews } from "../en/site"\n`
      : text.replaceAll(`messages/${MODEL}/`, `messages/${language}/`).replaceAll("in English", `in « ${language} »`))
  }
  edit("src/i18n/locales.ts",
    ["export const LANGUAGES = [DEFAULT_LOCALE, ENGLISH", `export const LANGUAGES = [DEFAULT_LOCALE, ENGLISH, "${language}"`],
    ['en: "English"', `en: "English", ${language}: "${name}"`])
  edit("src/i18n/messages.ts",
    ['import * as english from "./domains/en"\n', `import * as english from "./domains/en"\nimport * as ${language} from "./domains/${language}"\n`],
    ["en: english", `en: english, ${language}`])
  const manifest = fs.readFileSync(path.join(root, "src/app/my/manifest.en.webmanifest/route.ts"), "utf-8")
  write(`src/app/my/manifest.${language}.webmanifest/route.ts`, manifest.replace("in English", `in « ${language} »`).replace('volunteerManifest("en")', `volunteerManifest("${language}")`))

  const sources = filesIn(path.join(root, "src")).map((file) => path.relative(root, file))
    .filter((file) => /\.tsx?$/.test(file) && !/__tests__|^src\/(generated|i18n\/domains)\//.test(file))
  for (const file of sources) {
    const before = fs.readFileSync(path.join(root, file), "utf-8")
    const after = wirePairs(before, language)
    if (after !== before) write(file, after)
  }
  return changed
}

function main([step, language, name]) {
  if (!["texts", "status", "wire"].includes(step) || !/^[a-z]{2}$/.test(language ?? "") || ["fr", MODEL].includes(language) || (step === "wire" && !name)) {
    console.error('Usage: node scripts/add-language.mjs texts|status <code>, then: wire <code> "<name of the language, in itself>"')
    return 1
  }
  if (step === "texts") console.log(`${copyTexts(language)} files copied from English. Translate them, then: node scripts/add-language.mjs status ${language}`)
  if (step === "status") {
    const files = status(language)
    const count = (list) => files.reduce((n, f) => n + f[list].length, 0)
    for (const f of files.filter((f) => f.missing.length + f.unknown.length + f.same.length > 0)) {
      console.log(`${f.file}: ${f.same.length} of ${f.total} still in English${f.missing.length ? `, missing ${f.missing.join(", ")}` : ""}${f.unknown.length ? `, unknown ${f.unknown.join(", ")}` : ""}`)
    }
    console.log(`${count("same")} of ${files.reduce((n, f) => n + f.total, 0)} sentences still in English, ${count("missing")} missing, ${count("unknown")} unknown.`)
  }
  if (step === "wire") {
    if (fs.existsSync(`src/i18n/domains/${language}`)) {
      console.error(`« ${language} » is already wired.`)
      return 1
    }
    const incomplete = status(language).filter((f) => f.missing.length + f.unknown.length > 0)
    if (incomplete.length > 0) {
      console.error(`Keys are missing or unknown in ${incomplete.map((f) => f.file).join(", ")}: see « status ».`)
      return 1
    }
    console.log(`${wire(language, name).length} files written. Now: npx tsc --noEmit names each word to write in the code.`)
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2))
