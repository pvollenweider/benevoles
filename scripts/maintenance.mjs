#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Maintenance mode (#1533): freeze the platform before a database restore or a move to another
 * machine, and reopen it afterwards.
 *
 *   make maintenance KUBE_CONTEXT=default                 # the current state
 *   make maintenance KUBE_CONTEXT=default ON=1            # what a freeze would do
 *   make maintenance KUBE_CONTEXT=default ON=1 APPLY=1    # freeze
 *   make maintenance KUBE_CONTEXT=default OFF=1 APPLY=1   # reopen
 *
 * Optional with ON: MESSAGE="…" (one sentence shown on the page) and UNTIL=2026-12-14T06:00:00Z.
 *
 * A freeze suspends the scheduled jobs, then writes the flag the application reads
 * (src/lib/maintenance.ts): a key of the ConfigMap `benevoles-maintenance`, mounted in the pod.
 * The request proxy then answers every request with a 503 and a plain page, and the pod's probes
 * itself, so the database can be stopped. Reopening removes the flag, then resumes the jobs this
 * script suspended (and only those: a job that was already suspended stays so).
 *
 * Nothing here needs the database, and nothing is ever deleted. Without --apply, only reads.
 */

import { spawnSync } from "node:child_process"
import { pathToFileURL } from "node:url"

export const APP_NAMESPACE = "benevoles"
/** The namespaces whose scheduled jobs are ours. Other sites share the cluster: never theirs. */
export const CRONJOB_NAMESPACES = ["benevoles", "benevoles-offsite"]
export const CONFIGMAP = "benevoles-maintenance"
/** The key of the ConfigMap, and so the name of the file in the pod. */
export const FLAG_KEY = "maintenance"
export const APP_DEPLOYMENT = "benevoles-app"
export const DATABASE_DEPLOYMENT = "postgres"
/** Marks a job suspended by a freeze, so that reopening resumes exactly those. */
export const SUSPENDED_ANNOTATION = "benevol.app/suspended-by-maintenance"
export const MESSAGE_MAX = 300
/** The label of the application's pods (k8s/deployment.yaml). */
export const APP_SELECTOR = "app=benevoles-app"
/** After the application is frozen: the time left to the requests that had already entered. */
export const DRAIN_SECONDS = 30

/**
 * @typedef {{ namespace: string, name: string, suspended: boolean, marked: boolean, active: number }} CronJobState
 * @typedef {{ status: number, stdout: string, stderr: string }} KubectlResult
 * @typedef {(args: string[], input?: string) => KubectlResult} Kubectl
 */

/**
 * The command line, as { mode, apply, context, message, until, force }. Throws on a bad one.
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const options = { mode: "status", apply: false, context: "", message: "", until: "", force: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} attend une valeur`)
      return next
    }
    if (arg === "--on") options.mode = options.mode === "off" ? "both" : "on"
    else if (arg === "--off") options.mode = options.mode === "on" ? "both" : "off"
    else if (arg === "--apply") options.apply = true
    else if (arg === "--force") options.force = true
    else if (arg === "--context") options.context = value()
    else if (arg === "--message") options.message = value()
    else if (arg === "--until") options.until = value()
    else throw new Error(`Option inconnue : ${arg}`)
  }
  if (options.mode === "both") throw new Error("ON=1 ou OFF=1, pas les deux")
  if (!options.context) throw new Error("KUBE_CONTEXT=<contexte kubectl> est obligatoire (kubectl config get-contexts)")
  if (options.mode !== "on" && (options.message || options.until)) throw new Error("MESSAGE et UNTIL ne vont qu'avec ON=1")
  if (/[\r\n]/.test(options.message)) throw new Error("MESSAGE tient sur une ligne")
  if (options.message.length > MESSAGE_MAX) throw new Error(`MESSAGE : ${MESSAGE_MAX} caractères au plus`)
  if (options.until && Number.isNaN(new Date(options.until).getTime())) throw new Error("UNTIL attend une date ISO, par exemple 2026-12-14T06:00:00Z")
  return options
}

/**
 * The content of the flag file, in the format src/lib/maintenance.ts reads.
 * @param {{ message?: string, until?: string }} [options]
 */
export function flagContent({ message = "", until = "" } = {}) {
  const lines = []
  if (message) lines.push(`message: ${message}`)
  if (until) lines.push(`until: ${new Date(until).toISOString()}`)
  return lines.length ? `${lines.join("\n")}\n` : "\n"
}

/**
 * The ConfigMap, frozen (with the flag) or open (without any key). Always applied, never deleted.
 * @param {boolean} frozen
 * @param {string} [content]
 * @returns {{ apiVersion: string, kind: string, metadata: { name: string, namespace: string }, data: Record<string, string> }}
 */
export function configMapManifest(frozen, content = "\n") {
  return {
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: { name: CONFIGMAP, namespace: APP_NAMESPACE },
    data: frozen ? { [FLAG_KEY]: content } : {},
  }
}

/**
 * From `kubectl get cronjobs -o json`: what the script needs of each job.
 * @param {{ items?: any[] }} list
 * @param {string} namespace
 * @returns {CronJobState[]}
 */
export function cronJobsOf(list, namespace) {
  return (list.items ?? []).map((item) => ({
    namespace,
    name: item.metadata.name,
    suspended: item.spec?.suspend === true,
    marked: item.metadata.annotations?.[SUSPENDED_ANNOTATION] === "true",
    active: (item.status?.active ?? []).length,
  }))
}

/** @param {CronJobState} job */
const label = (job) => `${job.namespace}/${job.name}`

/**
 * What a freeze does to the jobs: suspend the running ones, leave the already suspended.
 * @param {CronJobState[]} jobs
 */
export function freezePlan(jobs) {
  return {
    suspend: jobs.filter((job) => !job.suspended),
    alreadySuspended: jobs.filter((job) => job.suspended),
    running: jobs.filter((job) => job.active > 0),
  }
}

/**
 * What reopening does: resume the jobs a freeze suspended, leave the others as they are.
 * @param {CronJobState[]} jobs
 */
export function reopenPlan(jobs) {
  return {
    resume: jobs.filter((job) => job.suspended && job.marked),
    leftSuspended: jobs.filter((job) => job.suspended && !job.marked),
  }
}

export function suspendPatch() {
  return { metadata: { annotations: { [SUSPENDED_ANNOTATION]: "true" } }, spec: { suspend: true } }
}

export function resumePatch() {
  return { metadata: { annotations: { [SUSPENDED_ANNOTATION]: null } }, spec: { suspend: false } }
}

/**
 * The script itself, with kubectl behind `kubectl(args, input?) → { status, stdout, stderr }` so
 * that tests run it against a fake cluster. Returns the exit code.
 * @param {string[]} argv
 * @param {{ kubectl: Kubectl, log?: (line: string) => void, sleep?: (ms: number) => Promise<void>, waitSeconds?: number, drainSeconds?: number }} deps
 * @returns {Promise<number>}
 */
export async function run(argv, { kubectl, log = console.log, sleep = (ms) => new Promise((r) => { setTimeout(r, ms) }), waitSeconds = 150, drainSeconds = DRAIN_SECONDS }) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    log(error instanceof Error ? error.message : String(error))
    return 2
  }
  const k = (args, input) => kubectl(["--context", options.context, ...args], input)
  const must = (args, input) => {
    const result = k(args, input)
    if (result.status !== 0) throw new Error(`kubectl ${args.join(" ")} : ${(result.stderr || result.stdout || "échec").trim()}`)
    return result.stdout
  }

  const readFlag = () => {
    const result = k(["-n", APP_NAMESPACE, "get", "configmap", CONFIGMAP, "-o", "json", "--ignore-not-found"])
    if (result.status !== 0) throw new Error(`kubectl get configmap : ${(result.stderr || "échec").trim()}`)
    if (!result.stdout.trim()) return null
    const data = JSON.parse(result.stdout).data ?? {}
    return FLAG_KEY in data ? data[FLAG_KEY] : null
  }
  const readJobs = () => CRONJOB_NAMESPACES.flatMap((namespace) => {
    // A namespace that does not exist (an instance without the off-site copy) has no job.
    const result = k(["-n", namespace, "get", "cronjobs", "-o", "json"])
    if (result.status !== 0) throw new Error(`kubectl get cronjobs -n ${namespace} : ${(result.stderr || "échec").trim()}`)
    return cronJobsOf(JSON.parse(result.stdout), namespace)
  })
  // What the application itself answers, asked from inside its pod: the flag reaches the pod a
  // little after the ConfigMap changes (the kubelet refreshes the mounted file).
  // Every pod is asked: during a rollout two of them serve. « open » means the usual health
  // answer, database included, not merely the absence of the flag.
  const podsSay = () => {
    const probe = "fetch('http://127.0.0.1:3000/api/health').then(r=>r.json()).then(j=>console.log(j.maintenance===true?'frozen':j.ok===true?'open':'unhealthy')).catch(()=>console.log('unreachable'))"
    const pods = k(["-n", APP_NAMESPACE, "get", "pods", "-l", APP_SELECTOR, "--field-selector", "status.phase=Running", "-o", "jsonpath={.items[*].metadata.name}"])
    const names = pods.status === 0 ? pods.stdout.trim().split(/\s+/).filter(Boolean) : []
    if (!names.length) return ["unreachable"]
    return names.map((name) => {
      const result = k(["-n", APP_NAMESPACE, "exec", name, "--", "node", "-e", probe])
      return result.status === 0 ? result.stdout.trim() : "unreachable"
    })
  }
  /** @param {string} wanted */
  const waitForPod = async (wanted) => {
    for (let waited = 0; waited <= waitSeconds; waited += 5) {
      if (podsSay().every((state) => state === wanted)) return true
      if (waited < waitSeconds) await sleep(5000)
    }
    return false
  }
  const databaseReady = () => {
    const result = k(["-n", APP_NAMESPACE, "get", "deployment", DATABASE_DEPLOYMENT, "-o", "jsonpath={.status.readyReplicas}"])
    return result.status === 0 && Number(result.stdout.trim() || "0") > 0
  }
  const describe = (jobs) => {
    for (const job of jobs) {
      const state = job.suspended ? (job.marked ? "suspendu par la maintenance" : "suspendu (avant la maintenance)") : "actif"
      log(`  ${label(job)} : ${state}${job.active ? `, ${job.active} exécution(s) en cours` : ""}`)
    }
  }

  try {
    const flag = readFlag()
    const jobs = readJobs()
    log(flag === null ? "État : ouvert." : `État : en maintenance.${flag.trim() ? `\n${flag.trim().split("\n").map((line) => `  ${line}`).join("\n")}` : ""}`)
    log("Tâches planifiées :")
    describe(jobs)

    if (options.mode === "status") return 0

    if (options.mode === "on") {
      const plan = freezePlan(jobs)
      const content = flagContent(options)
      log("")
      log(options.apply ? "Gel :" : "Un gel ferait ceci (APPLY=1 pour le faire) :")
      for (const job of plan.suspend) log(`  suspendre ${label(job)}`)
      for (const job of plan.alreadySuspended) log(`  laisser ${label(job)} (déjà suspendu)`)
      log(`  écrire le drapeau dans le ConfigMap ${APP_NAMESPACE}/${CONFIGMAP}${content.trim() ? ` :\n${content.trim().split("\n").map((line) => `    ${line}`).join("\n")}` : ""}`)
      log("  attendre que l'application réponde « maintenance »")
      if (!options.apply) return 0

      for (const job of plan.suspend) must(["-n", job.namespace, "patch", "cronjob", job.name, "--type", "merge", "-p", JSON.stringify(suspendPatch())])
      must(["apply", "-f", "-"], JSON.stringify(configMapManifest(true, content)))
      log("Drapeau écrit. Attente de l'application…")
      if (!(await waitForPod("frozen"))) {
        log(`L'application ne répond pas encore « maintenance » après ${waitSeconds} s. Le drapeau est écrit et les tâches sont suspendues : relancez la commande sans ON ni OFF pour revoir l'état, et n'arrêtez pas la base avant.`)
        return 1
      }
      log(`L'application est gelée : toute nouvelle requête reçoit la page de maintenance. Attente de ${drainSeconds} s pour les requêtes déjà entrées…`)
      await sleep(drainSeconds * 1000)
      const running = readJobs().filter((job) => job.active > 0)
      if (running.length) {
        log("Encore en cours, à laisser finir avant de toucher à la base :")
        for (const job of running) log(`  ${label(job)}`)
      } else {
        log("Aucune tâche planifiée en cours.")
      }
      return 0
    }

    // options.mode === "off"
    const plan = reopenPlan(jobs)
    log("")
    log(options.apply ? "Réouverture :" : "Une réouverture ferait ceci (APPLY=1 pour le faire) :")
    log(`  retirer le drapeau du ConfigMap ${APP_NAMESPACE}/${CONFIGMAP}`)
    log("  attendre que l'application réponde normalement")
    for (const job of plan.resume) log(`  reprendre ${label(job)}`)
    for (const job of plan.leftSuspended) log(`  laisser ${label(job)} suspendu (il l'était avant la maintenance)`)
    if (!options.apply) return 0

    // The probes read the database again as soon as the flag is gone: without it the pod would
    // be restarted in a loop.
    if (!options.force && !databaseReady()) {
      log(`La base (${APP_NAMESPACE}/${DATABASE_DEPLOYMENT}) n'est pas prête : rien n'a été changé. Démarrez-la d'abord, ou ajoutez FORCE=1 si la base est ailleurs.`)
      return 1
    }
    must(["apply", "-f", "-"], JSON.stringify(configMapManifest(false)))
    log("Drapeau retiré. Attente de l'application…")
    if (!(await waitForPod("open"))) {
      log(`L'application ne répond pas encore normalement après ${waitSeconds} s. Les tâches planifiées restent suspendues : vérifiez le pod et la base, puis relancez OFF=1 APPLY=1.`)
      return 1
    }
    for (const job of plan.resume) must(["-n", job.namespace, "patch", "cronjob", job.name, "--type", "merge", "-p", JSON.stringify(resumePatch())])
    log("L'application est rouverte et les tâches planifiées ont repris.")
    return 0
  } catch (error) {
    log(error instanceof Error ? error.message : String(error))
    if (options.apply && options.mode !== "status") {
      log("La commande s'est arrêtée en cours de route : une partie des changements peut être faite. Relancez-la sans ON ni OFF pour lire l'état, puis relancez la même commande : elle reprend ce qui manque.")
    }
    return 1
  }
}

function realKubectl(args, input) {
  const result = spawnSync("kubectl", args, { input, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
  if (result.error) return { status: 1, stdout: "", stderr: result.error.message }
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await run(process.argv.slice(2), { kubectl: realKubectl }))
}
