// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parseDocument } from "yaml"

/**
 * A workflow file that does not parse is not rejected at merge time: GitHub accepts it, shows a
 * failed run with no job on every push and every pull request, and never runs its jobs. The
 * automatic merge gate went live in that state (a « : » inside an unquoted `run:` value), and the
 * tests that read the file as text could not see it. These parse every workflow as YAML.
 */
const dir = path.resolve(__dirname, "../../../.github/workflows")
const files = readdirSync(dir).filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))

describe("workflow files", () => {
  it("are found, the gate and the CI among them", () => {
    expect(files).toEqual(expect.arrayContaining(["auto-merge.yml", "ci.yml", "deploy.yml"]))
  })

  it.each(files)("%s is valid YAML, with no duplicate key", (file) => {
    const doc = parseDocument(readFileSync(path.join(dir, file), "utf8"), { uniqueKeys: true })
    expect(
      doc.errors.map((e) => `${e.message} (line ${e.linePos?.[0].line})`),
      file,
    ).toEqual([])
  })

  it.each(files)("%s has a name, an event, and jobs whose steps each run or use one thing", (file) => {
    const workflow = parseDocument(readFileSync(path.join(dir, file), "utf8")).toJS() as {
      name?: unknown
      on?: unknown
      jobs?: Record<string, { "runs-on"?: unknown; uses?: unknown; steps?: Record<string, unknown>[] }>
    }
    expect(typeof workflow.name, `${file}: name`).toBe("string")
    expect(workflow.on, `${file}: on`).toBeTruthy()
    const jobs = Object.entries(workflow.jobs ?? {})
    expect(jobs.length, `${file}: jobs`).toBeGreaterThan(0)
    for (const [id, job] of jobs) {
      if (job.uses) continue
      expect(job["runs-on"], `${file}: job ${id} runs-on`).toBeTruthy()
      expect(Array.isArray(job.steps) && job.steps.length > 0, `${file}: job ${id} steps`).toBe(true)
      for (const step of job.steps ?? []) {
        expect(Boolean(step.run) !== Boolean(step.uses), `${file}: job ${id}, step ${String(step.name ?? step.id ?? "?")} must hold run or uses, not both and not neither`).toBe(true)
      }
    }
  })

  it("auto-merge.yml reads its trigger and its three steps as the gate expects", () => {
    const workflow = parseDocument(readFileSync(path.join(dir, "auto-merge.yml"), "utf8")).toJS() as {
      on: { pull_request_target: { branches: string[]; types: string[] } }
      jobs: Record<string, { steps: { name?: string; id?: string; if?: string; run?: string }[] }>
    }
    expect(workflow.on.pull_request_target.branches).toEqual(["main"])
    expect(workflow.on.pull_request_target.types).toEqual(["labeled", "synchronize"])
    expect(Object.keys(workflow.jobs)).toEqual(["drop-review", "gate"])
    const names = workflow.jobs.gate.steps.map((s) => s.name ?? s.id)
    expect(names).toEqual([undefined, "Setup Node.js", "Decide", "Merge", "The gate is open but nothing is merged"])
    const merge = workflow.jobs.gate.steps.find((s) => s.name === "Merge")
    expect(merge?.if).toContain("steps.decide.outputs.merge == 'true'")
    expect(merge?.run).toContain("--match-head-commit")
  })
})
