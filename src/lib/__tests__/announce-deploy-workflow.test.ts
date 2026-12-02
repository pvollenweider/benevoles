// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parseDocument } from "yaml"

/**
 * announce-deploy.yml comments « live on production » on the pull requests of people outside the
 * project once their change is deployed. It runs with a write token on the default branch after a
 * trusted event, so what it may do is pinned here: it checks out nothing, runs nothing from a pull
 * request, reads nothing a pull request wrote into a shell, and only acts after a real deploy.
 */
const file = path.resolve(__dirname, "../../../.github/workflows/announce-deploy.yml")
const text = readFileSync(file, "utf8")
const workflow = parseDocument(text).toJS() as {
  on: { workflow_run: { workflows: string[]; types: string[]; branches: string[] } }
  permissions: Record<string, string>
  jobs: Record<string, { if?: string; permissions: Record<string, string>; steps: { uses?: string; run?: string; env?: Record<string, string> }[] }>
}
const job = workflow.jobs.announce
const step = job.steps[0]

describe("announce-deploy.yml", () => {
  it("runs after « Build & Deploy » has completed on main, and only when it succeeded", () => {
    expect(workflow.on.workflow_run.workflows).toEqual(["Build & Deploy"])
    expect(workflow.on.workflow_run.types).toEqual(["completed"])
    expect(workflow.on.workflow_run.branches).toEqual(["main"])
    expect(job.if).toContain("github.event.workflow_run.conclusion == 'success'")
    expect(job.if).toContain("github.repository == 'pvollenweider/benevoles'")
  })

  it("has the least permissions: it reads, and writes pull request comments only", () => {
    expect(workflow.permissions).toEqual({ contents: "read" })
    expect(job.permissions).toEqual({ contents: "read", actions: "read", "pull-requests": "write" })
  })

  it("checks out nothing and uses no third-party action: one run step", () => {
    expect(job.steps).toHaveLength(1)
    expect(step.uses).toBeUndefined()
    expect(text).not.toMatch(/actions\/checkout/)
    expect(text).not.toMatch(/\buses:/)
  })

  it("puts only trusted values in the environment and no expression in the script", () => {
    expect(Object.keys(step.env ?? {}).sort()).toEqual(["GH_TOKEN", "REPO", "RUN_ID", "SHA"])
    expect(step.env?.SHA).toBe("${{ github.event.workflow_run.head_sha }}")
    expect(step.run).not.toContain("${{")
    // Nothing a pull request wrote is read: no title, description, branch name or author name. The
    // only text read is that of the comments, in jq, to see whether one already says « live ».
    expect(step.run).not.toMatch(/\.title|head\.ref|\.login|pull_request\.body|\.name\b(?!\s*==\s*"Deploy to Kubernetes")/)
    expect(step.run).toContain('select(.body | test("live on production"; "i"))')
  })

  it("announces only after the deploy job has succeeded", () => {
    expect(step.run).toContain('select(.name == "Deploy to Kubernetes" and .conclusion == "success")')
    expect(step.run).toMatch(/if \[ "\$deployed" != "1" \]; then[\s\S]*exit 0/)
  })

  it("skips the owner, the members, the collaborators and the bots", () => {
    for (const association of ["OWNER", "MEMBER", "COLLABORATOR"]) expect(step.run).toContain(`.author_association != "${association}"`)
    expect(step.run).toContain('.user.type != "Bot"')
  })

  it("never comments twice, and not on a pull request already announced by hand", () => {
    expect(step.run).toContain('test("live on production"; "i")')
    expect(step.run).toMatch(/already.*!= "0"[\s\S]*continue/)
  })

  it("posts a fixed text with the short commit only", () => {
    expect(step.run).toContain("Merged and live on production (commit `%s`). Thanks for the contribution.")
    expect(step.run).toContain('"$short"')
  })
})
