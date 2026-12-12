// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { join } from "path"
import { parseAllDocuments } from "yaml"

// The cert-manager DNS-01 webhook (k8s/gandi-webhook.yaml) holds the Gandi API key's reach over the
// domain's DNS: it must not run as root. Applied by hand, so nothing else checks it.
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8")
type Container = { args: string[]; ports: { name: string; containerPort: number }[]; securityContext?: { allowPrivilegeEscalation?: boolean; readOnlyRootFilesystem?: boolean; capabilities?: { drop?: string[] } } }
type Pod = { securityContext?: { runAsNonRoot?: boolean; runAsUser?: number; seccompProfile?: { type: string } }; containers: Container[]; volumes: { name: string }[] }
const docs = parseAllDocuments(read("k8s/gandi-webhook.yaml")).map((d) => d.toJS() as { kind: string; spec: { template?: { spec: Pod } } })
const deployment = docs.find((d) => d.kind === "Deployment")!
const pod = deployment.spec.template!.spec
const container = pod.containers[0]

describe("k8s/gandi-webhook.yaml pod hardening", () => {
  it("runs as a non-root user, with the default seccomp profile", () => {
    expect(pod.securityContext?.runAsNonRoot).toBe(true)
    expect(pod.securityContext?.runAsUser).toBeGreaterThan(0)
    expect(pod.securityContext?.seccompProfile?.type).toBe("RuntimeDefault")
  })

  it("drops every capability, forbids escalation and mounts the root filesystem read-only", () => {
    expect(container.securityContext?.allowPrivilegeEscalation).toBe(false)
    expect(container.securityContext?.readOnlyRootFilesystem).toBe(true)
    expect(container.securityContext?.capabilities?.drop).toEqual(["ALL"])
  })

  it("listens on an unprivileged port, declared by --secure-port and by the named port", () => {
    const flag = container.args.find((a) => a.startsWith("--secure-port="))
    expect(flag).toBeDefined()
    const port = Number(flag!.split("=")[1])
    expect(port).toBeGreaterThanOrEqual(1024)
    expect(container.ports.find((p) => p.name === "https")?.containerPort).toBe(port)
  })

  it("has a writable /tmp volume for what the read-only root cannot hold", () => {
    expect(pod.volumes.map((v) => v.name)).toContain("tmp")
  })

  it("is built by an image that does not run as root", () => {
    expect(read("k8s/gandi-webhook/Dockerfile")).toMatch(/^USER \d+(:\d+)?$/m)
    const user = Number(read("k8s/gandi-webhook/Dockerfile").match(/^USER (\d+)/m)![1])
    expect(user).toBe(pod.securityContext?.runAsUser)
  })
})
