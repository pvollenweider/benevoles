// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import ts from "typescript"
import { expect, it } from "vitest"

/**
 * A sentence, a date or a colon written while a module loads keeps the language of that moment, in
 * French, for every reader that follows (#1981). They are written when they are asked for: a function,
 * or the text inside the component.
 */
const SPEAKERS = new Set(["src/i18n/current.ts#currentLocale"])
/** Gives a function that writes, not a text: calling what it gives is what speaks. */
const GIVES_A_SPEAKER = /^(serverTexts|viewTexts|inCurrentLanguage)\(/
/** One step before: gives such a function for a kind of event. */
const BY_KIND = /^viewTextsByKind\(/
/** In French on purpose, whoever reads: the site's own pages and the operator's. */
const FRENCH = ["src/lib/maintenance.ts"]

type Body = { file: string; nodes: ts.Node[] }

function moduleOf(from: string, name: string): string | null {
  const base = name.startsWith("@/") ? `src/${name.slice(2)}` : name.startsWith(".") ? path.posix.join(path.posix.dirname(from), name) : null
  return base === null ? null : [".ts", ".tsx", "/index.ts"].map((end) => base + end).find((f) => existsSync(f)) ?? null
}

it("writes no text while a module loads", () => {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "src"], { encoding: "utf8", maxBuffer: 1 << 24 }).split("\n")
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|__integration__|generated|testing|super-admin/.test(f) && existsSync(f))
  const sources = new Map(files.map((f) => [f, ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true)]))
  const functions = new Map<string, Body>()
  const imports = new Map<string, Map<string, string>>()
  const speakers = new Set(SPEAKERS)
  const declared: [string, string, string][] = []
  const byKind = new Set<string>()

  for (const [file, source] of sources) {
    const names = new Map<string, string>()
    imports.set(file, names)
    for (const s of source.statements) {
      if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
        const target = moduleOf(file, s.moduleSpecifier.text)
        const bindings = s.importClause?.namedBindings
        if (target && bindings && ts.isNamedImports(bindings)) for (const e of bindings.elements) names.set(e.name.text, `${target}#${(e.propertyName ?? e.name).text}`)
      }
      if (ts.isFunctionDeclaration(s) && s.name && s.body) functions.set(`${file}#${s.name.text}`, { file, nodes: [s.body, ...defaults(s)] })
      if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) {
        const value = d.initializer
        if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) functions.set(`${file}#${d.name.getText()}`, { file, nodes: [value.body, ...defaults(value)] })
        else if (value && GIVES_A_SPEAKER.test(value.getText())) speakers.add(`${file}#${d.name.getText()}`)
        else if (value && BY_KIND.test(value.getText())) byKind.add(`${file}#${d.name.getText()}`)
        else if (value && ts.isCallExpression(value)) declared.push([file, d.name.getText(), value.expression.getText()])
      }
    }
  }

  for (const [file, name, maker] of declared) if (byKind.has(imports.get(file)!.get(maker) ?? `${file}#${maker}`)) speakers.add(`${file}#${name}`)

  function defaults(f: ts.FunctionLikeDeclaration): ts.Node[] {
    return f.parameters.flatMap((p) => (p.initializer ? [p.initializer] : []))
  }
  /** What is called when this code runs, not inside the functions it only defines. */
  function called(file: string, nodes: ts.Node[]): [string, ts.CallExpression][] {
    const found: [string, ts.CallExpression][] = []
    const visit = (n: ts.Node) => {
      if (ts.isFunctionLike(n)) return
      if (ts.isCallExpression(n)) {
        const name = n.expression.getText().split(/[.(]/)[0]
        found.push([imports.get(file)!.get(name) ?? `${file}#${name}`, n])
      }
      ts.forEachChild(n, visit)
    }
    nodes.forEach(visit)
    return found
  }

  for (let more = true; more;) {
    more = false
    for (const [name, { file, nodes }] of functions) {
      if (speakers.has(name) || !called(file, nodes).some(([c]) => speakers.has(c))) continue
      speakers.add(name)
      more = true
    }
  }
  // The walk works: a shared function several calls away from the language is known to write.
  expect(speakers).toContain("src/lib/gantt-utils.ts#fmtRange")

  const frozen = [...sources].filter(([file]) => !FRENCH.includes(file)).flatMap(([file, source]) =>
    source.statements.filter((s) => !ts.isFunctionDeclaration(s) && !ts.isImportDeclaration(s) && !ts.isClassDeclaration(s))
      .flatMap((s) => called(file, [s])).filter(([c, call]) => speakers.has(c) && !call.arguments.some((a) => a.getText() === "DEFAULT_LOCALE"))
      .map(([, call]) => `${file}:${source.getLineAndCharacterOfPosition(call.getStart()).line + 1} ${call.getText().slice(0, 80)}`))
  expect(frozen).toEqual([])
}, 30_000)
