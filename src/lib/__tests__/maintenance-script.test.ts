// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  APP_NAMESPACE, APP_SELECTOR, CONFIGMAP, DRAIN_SECONDS, configMapManifest, CRONJOB_NAMESPACES, FLAG_KEY, flagContent, freezePlan, parseArgs, reopenPlan, run,
  SUSPENDED_ANNOTATION,
} from "../../../scripts/maintenance.mjs"
import { DEFAULT_MAINTENANCE_FILE, parseMaintenance } from "../maintenance"

// scripts/maintenance.mjs (#1533), run against a fake cluster: what it reads, what it changes,
// and in which order. The real script only swaps the fake for kubectl.

type Job = { namespace: string; name: string; suspend?: boolean; marked?: boolean; active?: number }
type Call = { args: string[]; input?: string }

function cluster(initial: { jobs: Job[]; flag?: string | null; databaseReady?: boolean; podFollows?: boolean; pods?: string[]; lagging?: string; unhealthy?: boolean }) {
  const state = { jobs: initial.jobs.map((job) => ({ ...job })), flag: initial.flag ?? null, configMapExists: initial.flag != null }
  const calls: Call[] = []
  const kubectl = (all: string[], input?: string) => {
    expect(all.slice(0, 2)).toEqual(["--context", "prod"])
    const args = all.slice(2)
    calls.push({ args, input })
    const ok = (stdout = "") => ({ status: 0, stdout, stderr: "" })
    const namespace = args[0] === "-n" ? args[1] : null
    const rest = namespace ? args.slice(2) : args
    if (rest[0] === "get" && rest[1] === "configmap") {
      return ok(state.configMapExists ? JSON.stringify({ data: state.flag === null ? undefined : { [FLAG_KEY]: state.flag } }) : "")
    }
    if (rest[0] === "get" && rest[1] === "cronjobs") {
      return ok(JSON.stringify({
        items: state.jobs.filter((job) => job.namespace === namespace).map((job) => ({
          metadata: { name: job.name, annotations: job.marked ? { [SUSPENDED_ANNOTATION]: "true" } : {} },
          spec: { suspend: job.suspend ?? false },
          status: { active: Array.from({ length: job.active ?? 0 }, () => ({})) },
        })),
      }))
    }
    if (rest[0] === "get" && rest[1] === "deployment") return ok(initial.databaseReady === false ? "" : "1")
    if (rest[0] === "patch" && rest[1] === "cronjob") {
      const job = state.jobs.find((j) => j.namespace === namespace && j.name === rest[2])!
      const patch = JSON.parse(rest[rest.indexOf("-p") + 1])
      job.suspend = patch.spec.suspend
      job.marked = patch.metadata.annotations[SUSPENDED_ANNOTATION] === "true"
      return ok()
    }
    if (rest[0] === "apply") {
      const manifest = JSON.parse(input!)
      expect(manifest.metadata).toEqual({ name: CONFIGMAP, namespace: APP_NAMESPACE })
      state.configMapExists = true
      state.flag = manifest.data[FLAG_KEY] ?? null
      return ok()
    }
    if (rest[0] === "get" && rest[1] === "pods") return ok((initial.pods ?? ["app-1"]).join(" "))
    if (rest[0] === "exec") {
      if (initial.podFollows === false || rest[1] === initial.lagging) return ok("open\n")
      if (state.flag === null) return ok(initial.unhealthy ? "unhealthy\n" : "open\n")
      return ok("frozen\n")
    }
    return { status: 1, stdout: "", stderr: `unexpected: ${args.join(" ")}` }
  }
  return { state, calls, kubectl }
}

const JOBS: Job[] = [
  { namespace: "benevoles", name: "app-reminders" },
  { namespace: "benevoles", name: "app-outbox", active: 1 },
  { namespace: "benevoles", name: "postgres-backup" },
  { namespace: "benevoles", name: "app-release-check", suspend: true },
  { namespace: "benevoles-offsite", name: "backup-offsite" },
]

async function runScript(argv: string[], fake: ReturnType<typeof cluster>, waitSeconds = 10) {
  const lines: string[] = []
  const slept: number[] = []
  const code = await run(argv, { kubectl: fake.kubectl, log: (line: string) => lines.push(line), sleep: async (ms: number) => { slept.push(ms) }, waitSeconds })
  return { code, output: lines.join("\n"), slept }
}

const writes = (calls: Call[]) => calls.filter(({ args }) => args.includes("patch") || args.includes("apply"))

describe("the command line", () => {
  it("needs a context, and takes one of ON and OFF", () => {
    expect(() => parseArgs([])).toThrow(/KUBE_CONTEXT/)
    expect(() => parseArgs(["--context", "prod", "--on", "--off"])).toThrow(/pas les deux/)
    expect(parseArgs(["--context", "prod"])).toMatchObject({ mode: "status", apply: false })
    expect(parseArgs(["--context", "prod", "--on", "--apply"])).toMatchObject({ mode: "on", apply: true })
    expect(parseArgs(["--context", "prod", "--off", "--force"])).toMatchObject({ mode: "off", force: true })
  })

  it("refuses an unknown option, a missing value, a message on several lines and an unreadable date", () => {
    expect(() => parseArgs(["--context", "prod", "--now"])).toThrow(/inconnue/)
    expect(() => parseArgs(["--context"])).toThrow(/valeur/)
    expect(() => parseArgs(["--context", "prod", "--on", "--message", "a\nuntil: x"])).toThrow(/une ligne/)
    expect(() => parseArgs(["--context", "prod", "--on", "--message", "a".repeat(301)])).toThrow(/300/)
    expect(() => parseArgs(["--context", "prod", "--on", "--until", "demain"])).toThrow(/ISO/)
    expect(() => parseArgs(["--context", "prod", "--off", "--message", "x"])).toThrow(/ON=1/)
  })
})

describe("the flag", () => {
  it("is written in the format the application reads", () => {
    expect(parseMaintenance(flagContent())).toEqual({ message: null, until: null })
    expect(parseMaintenance(flagContent({ message: "Déménagement : retour lundi.", until: "2026-12-14T07:00:00+01:00" })))
      .toEqual({ message: "Déménagement : retour lundi.", until: new Date("2026-12-14T06:00:00Z") })
  })

  it("is the key the pod mounts as the file the application reads", () => {
    expect(path.basename(DEFAULT_MAINTENANCE_FILE)).toBe(FLAG_KEY)
    expect(configMapManifest(true, "\n").data).toEqual({ [FLAG_KEY]: "\n" })
    expect(configMapManifest(false).data).toEqual({})
    const deployment = fs.readFileSync(path.join(process.cwd(), "k8s/deployment.yaml"), "utf8")
    expect(deployment).toContain(`name: ${CONFIGMAP}\n`)
    const [key, value] = APP_SELECTOR.split("=")
    expect(deployment).toMatch(new RegExp(`matchLabels:\\n\\s+${key}: ${value}\\n`))
  })

  it("covers every CronJob of the repository's manifests, in the namespaces the script reads", () => {
    const dir = path.join(process.cwd(), "k8s")
    const namespaces = new Set<string>()
    for (const file of fs.readdirSync(dir).filter((name) => name.startsWith("cronjob-"))) {
      const cronJob = fs.readFileSync(path.join(dir, file), "utf8").split(/^---$/m).find((doc) => /^kind: CronJob$/m.test(doc))
      expect(cronJob, file).toBeDefined()
      namespaces.add(cronJob!.match(/^ {2}namespace: (\S+)$/m)![1])
    }
    expect([...namespaces].sort()).toEqual([...CRONJOB_NAMESPACES].sort())
  })
})

describe("the plans", () => {
  const jobs = [
    { namespace: "benevoles", name: "a", suspended: false, marked: false, active: 0 },
    { namespace: "benevoles", name: "b", suspended: true, marked: false, active: 0 },
    { namespace: "benevoles", name: "c", suspended: true, marked: true, active: 0 },
    { namespace: "benevoles", name: "d", suspended: false, marked: false, active: 2 },
  ]

  it("a freeze suspends what runs and leaves what was already suspended", () => {
    const plan = freezePlan(jobs)
    expect(plan.suspend.map((job) => job.name)).toEqual(["a", "d"])
    expect(plan.alreadySuspended.map((job) => job.name)).toEqual(["b", "c"])
    expect(plan.running.map((job) => job.name)).toEqual(["d"])
  })

  it("reopening resumes only what a freeze suspended", () => {
    const plan = reopenPlan(jobs)
    expect(plan.resume.map((job) => job.name)).toEqual(["c"])
    expect(plan.leftSuspended.map((job) => job.name)).toEqual(["b"])
  })
})

describe("the script", () => {
  it("without ON or OFF, prints the state and changes nothing", async () => {
    const fake = cluster({ jobs: JOBS })
    const { code, output } = await runScript(["--context", "prod"], fake)
    expect(code).toBe(0)
    expect(output).toContain("État : ouvert.")
    expect(output).toContain("benevoles/app-outbox : actif, 1 exécution(s) en cours")
    expect(output).toContain("benevoles/app-release-check : suspendu (avant la maintenance)")
    expect(output).toContain("benevoles-offsite/backup-offsite : actif")
    expect(writes(fake.calls)).toEqual([])
  })

  it("in preview, lists the CronJobs a freeze would suspend and changes nothing", async () => {
    const fake = cluster({ jobs: JOBS })
    const { code, output } = await runScript(["--context", "prod", "--on"], fake)
    expect(code).toBe(0)
    expect(output).toContain("Un gel ferait ceci (APPLY=1 pour le faire) :")
    for (const name of ["benevoles/app-reminders", "benevoles/app-outbox", "benevoles/postgres-backup", "benevoles-offsite/backup-offsite"]) {
      expect(output).toContain(`suspendre ${name}`)
    }
    expect(output).toContain("laisser benevoles/app-release-check (déjà suspendu)")
    expect(writes(fake.calls)).toEqual([])
    expect(fake.calls.some(({ args }) => args.includes("exec"))).toBe(false)
  })

  it("freezes: suspends the jobs first, then writes the flag, then waits for the application", async () => {
    const fake = cluster({ jobs: JOBS })
    const { code, output, slept } = await runScript(["--context", "prod", "--on", "--apply", "--message", "Déménagement.", "--until", "2026-12-14T06:00:00Z"], fake)
    expect(code).toBe(0)
    // Requests that had entered before the freeze get time to finish.
    expect(slept).toContain(DRAIN_SECONDS * 1000)
    expect(fake.state.flag).toBe("message: Déménagement.\nuntil: 2026-12-14T06:00:00.000Z\n")
    expect(fake.state.jobs.every((job) => job.suspend)).toBe(true)
    // Marked: the four it suspended, not the one that already was.
    expect(fake.state.jobs.filter((job) => job.marked).map((job) => job.name)).toEqual(["app-reminders", "app-outbox", "postgres-backup", "backup-offsite"])
    const order = writes(fake.calls).map(({ args }) => (args.includes("apply") ? "flag" : "job"))
    expect(order).toEqual(["job", "job", "job", "job", "flag"])
    expect(output).toContain("L'application est gelée")
    expect(output).toContain("Encore en cours, à laisser finir avant de toucher à la base :\n  benevoles/app-outbox")
  })

  it("says so, and fails, when the application does not follow the flag", async () => {
    const fake = cluster({ jobs: JOBS, podFollows: false })
    const { code, output } = await runScript(["--context", "prod", "--on", "--apply"], fake)
    expect(code).toBe(1)
    expect(output).toContain("ne répond pas encore « maintenance »")
    expect(output).toContain("n'arrêtez pas la base")
  })

  it("is frozen only when every pod says so: one pod of a rollout still open fails the freeze", async () => {
    const fake = cluster({ jobs: JOBS, pods: ["app-1", "app-2"], lagging: "app-2" })
    const { code, output } = await runScript(["--context", "prod", "--on", "--apply"], fake)
    expect(code).toBe(1)
    expect(output).toContain("ne répond pas encore « maintenance »")
    expect(fake.calls.filter(({ args }) => args.includes("exec")).map(({ args }) => args[3])).toEqual(expect.arrayContaining(["app-1", "app-2"]))
  })

  it("does not resume the jobs while the reopened application is unhealthy", async () => {
    const fake = cluster({ jobs: JOBS, unhealthy: true })
    await runScript(["--context", "prod", "--on", "--apply"], fake)
    const { code, output } = await runScript(["--context", "prod", "--off", "--apply"], fake)
    expect(code).toBe(1)
    expect(output).toContain("Les tâches planifiées restent suspendues")
    expect(fake.state.jobs.every((job) => job.suspend)).toBe(true)
  })

  it("after a kubectl error half-way, says that part may be done and how to go on", async () => {
    const fake = cluster({ jobs: JOBS })
    let patches = 0
    const flaky = (all: string[], input?: string) => {
      if (all.includes("patch") && ++patches === 3) return { status: 1, stdout: "", stderr: "connection reset" }
      return fake.kubectl(all, input)
    }
    const lines: string[] = []
    const code = await run(["--context", "prod", "--on", "--apply"], { kubectl: flaky, log: (line: string) => lines.push(line), sleep: async () => {} })
    expect(code).toBe(1)
    expect(lines.join("\n")).toContain("connection reset")
    expect(lines.join("\n")).toContain("une partie des changements peut être faite")
    expect(fake.state.flag).toBeNull()
    // The same command again finishes the freeze, and reopening resumes all four.
    expect((await runScript(["--context", "prod", "--on", "--apply"], fake)).code).toBe(0)
    await runScript(["--context", "prod", "--off", "--apply"], fake)
    expect(fake.state.jobs.filter((job) => job.suspend).map((job) => job.name)).toEqual(["app-release-check"])
  })

  it("reopens: removes the flag, waits, then resumes only the jobs the freeze suspended", async () => {
    const fake = cluster({ jobs: JOBS })
    await runScript(["--context", "prod", "--on", "--apply"], fake)
    fake.calls.length = 0
    const { code, output } = await runScript(["--context", "prod", "--off", "--apply"], fake)
    expect(code).toBe(0)
    expect(fake.state.flag).toBeNull()
    // The ConfigMap stays, without the key: nothing is deleted.
    expect(fake.state.configMapExists).toBe(true)
    expect(fake.calls.some(({ args }) => args.includes("delete"))).toBe(false)
    expect(fake.state.jobs.filter((job) => job.suspend).map((job) => job.name)).toEqual(["app-release-check"])
    expect(fake.state.jobs.some((job) => job.marked)).toBe(false)
    const order = writes(fake.calls).map(({ args }) => (args.includes("apply") ? "flag" : "job"))
    expect(order).toEqual(["flag", "job", "job", "job", "job"])
    expect(output).toContain("laisser benevoles/app-release-check suspendu")
    expect(output).toContain("L'application est rouverte")
  })

  it("does not reopen while the database is not ready, unless forced", async () => {
    const fake = cluster({ jobs: JOBS, flag: "\n", databaseReady: false })
    const refused = await runScript(["--context", "prod", "--off", "--apply"], fake)
    expect(refused.code).toBe(1)
    expect(refused.output).toContain("n'est pas prête : rien n'a été changé")
    expect(writes(fake.calls)).toEqual([])
    expect(fake.state.flag).toBe("\n")
    const forced = await runScript(["--context", "prod", "--off", "--apply", "--force"], fake)
    expect(forced.code).toBe(0)
    expect(fake.state.flag).toBeNull()
  })

  it("a second freeze keeps the marks, so reopening still resumes the same jobs", async () => {
    const fake = cluster({ jobs: JOBS })
    await runScript(["--context", "prod", "--on", "--apply"], fake)
    await runScript(["--context", "prod", "--on", "--apply", "--message", "Encore un instant."], fake)
    expect(fake.state.flag).toBe("message: Encore un instant.\n")
    await runScript(["--context", "prod", "--off", "--apply"], fake)
    expect(fake.state.jobs.filter((job) => job.suspend).map((job) => job.name)).toEqual(["app-release-check"])
  })

  it("stops on a kubectl error with its message, and a bad command line exits 2", async () => {
    const fake = cluster({ jobs: JOBS })
    const failing = { ...fake, kubectl: () => ({ status: 1, stdout: "", stderr: "Unable to connect to the server" }) }
    const down = await runScript(["--context", "prod"], failing as ReturnType<typeof cluster>)
    expect(down.code).toBe(1)
    expect(down.output).toContain("Unable to connect to the server")
    expect((await runScript(["--on"], fake)).code).toBe(2)
  })
})
