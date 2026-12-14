// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { execFile } from "node:child_process"
import { readFile, realpath } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)
export type ProductBuild = {
  commit: string
  sourceTree: string
  productSourceSha256: string
  buildId: string
  snapshot: string
  builtAt: string
}
let activeCaptureProof: ProductBuild | null = null
/** Pin only after the full live-server check against current main succeeds.
 * This is process-local, never an environment override or a rewritten stamp.
 * Final validation remains against main; an in-flight take cannot change builds.
 */
export async function pinProductBuildForCapture(baseUrl: string): Promise<ProductBuild> {
  if (activeCaptureProof) throw new Error("A capture reference is already pinned in this process")
  const proof = await verifyProductBuild(baseUrl)
  activeCaptureProof = Object.freeze({ ...proof })
  return proof
}
export function requireCaptureRevision(actual: ProductBuild, target: string, pinned: ProductBuild | null) {
  if (actual.commit !== (pinned?.commit ?? target)) throw new Error("Video server does not match target main; rebuild before recording")
  if (pinned && JSON.stringify(actual) !== JSON.stringify(pinned)) throw new Error("Video build changed during the pinned take; refuse mixed provenance")
}
export async function videoTargetCommit(): Promise<string> {
  const { stdout: target } = await exec("git", ["rev-parse", "origin/main"])
  const requested = process.env.VIDEO_TARGET_COMMIT
  if (requested) {
    const { stdout: head } = await exec("git", ["rev-parse", "HEAD"])
    if (!/^[a-f0-9]{40}$/.test(requested) || head.trim() !== requested) throw new Error("Requested video commit must match checkout HEAD")
    await exec("git", ["merge-base", "--is-ancestor", requested, target.trim()])
  }
  return requested ?? target.trim()
}
/** Require the actual listening process, not just an env var claiming a revision. */
export async function verifyProductBuild(baseUrl: string): Promise<ProductBuild> {
  const url = new URL(baseUrl)
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Product capture proof is local-only")
  const port = Number(url.port)
  if (!Number.isInteger(port) || !((port >= 43100 && port <= 43110) || port === 43112 || port === 43114)) throw new Error("Dedicated video port required")
  const registry = JSON.parse(await readFile(path.resolve(`videos/output/product-server-${port}.json`), "utf8")) as ProductBuild & { pid: number; port: number }
  const target = await videoTargetCommit()
  const registeredProof = Object.fromEntries(Object.entries(registry).filter(([key]) => !["pid", "port"].includes(key))) as ProductBuild
  requireCaptureRevision(registeredProof, target, activeCaptureProof)
  if (registry.port !== port || !Number.isInteger(registry.pid) || !/^\/(?:private\/)?tmp\/benevoles-video-production\.[A-Za-z0-9]+$/.test(registry.snapshot)) throw new Error("Invalid product server registry")
  const { stdout: listener } = await exec("lsof", ["-nP", "-a", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"])
  if (!listener.split("\n").includes(`p${registry.pid}`)) throw new Error("Video port is served by a different process")
  const { stdout: cwd } = await exec("lsof", ["-a", "-p", String(registry.pid), "-d", "cwd", "-Fn"])
  const expectedCwd = await realpath(path.join(registry.snapshot, ".next/standalone"))
  if (!cwd.split("\n").includes(`n${expectedCwd}`)) throw new Error("Video server is not running the registered standalone build")
  const disk = JSON.parse(await readFile(path.join(registry.snapshot, ".video-build.json"), "utf8")) as ProductBuild
  if (JSON.stringify(disk) !== JSON.stringify(Object.fromEntries(Object.entries(registry).filter(([key]) => !["pid", "port"].includes(key))))) throw new Error("Product build stamp changed since server launch")
  const buildId = (await readFile(path.join(registry.snapshot, ".next/BUILD_ID"), "utf8")).trim()
  const standaloneBuildId = (await readFile(path.join(expectedCwd, ".next/BUILD_ID"), "utf8")).trim()
  if (!registry.buildId || buildId !== registry.buildId || standaloneBuildId !== buildId) throw new Error("Compiled BUILD_ID differs from the capture proof")
  return disk
}
