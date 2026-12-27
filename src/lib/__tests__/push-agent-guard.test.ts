import crypto from "node:crypto"
import https from "node:https"
import net from "node:net"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { sendNotification } from "web-push"

// The real web-push library, not a mock: a version that stopped handing our agent to the request
// would drop the DNS guard (#1041) without any mocked test noticing.
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/env", () => ({ env: {} }))

const subscriber = crypto.createECDH("prime256v1")
subscriber.generateKeys()
const keys = { p256dh: subscriber.getPublicKey("base64url"), auth: crypto.randomBytes(16).toString("base64url") }

let connections = 0
const server = net.createServer((socket) => { connections++; socket.on("error", () => {}); socket.destroy() })
let endpoint = ""

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  endpoint = `https://localhost:${(server.address() as net.AddressInfo).port}/push/1`
})
afterAll(() => new Promise((resolve) => server.close(resolve)))

describe("web-push and the guarded agent (#1041)", () => {
  it("never connects to a name that resolves to a non-public address", async () => {
    const { pushAgent, PUSH_SEND_TIMEOUT_MS } = await import("@/lib/push")
    connections = 0
    await expect(sendNotification({ endpoint, keys }, "x", { agent: pushAgent, timeout: PUSH_SEND_TIMEOUT_MS })).rejects.toMatchObject({ code: "EPUSHNONPUBLIC" })
    expect(connections).toBe(0)
  })

  it("would connect without the agent: the refusal above is the guard's", async () => {
    connections = 0
    await expect(sendNotification({ endpoint, keys }, "x", { agent: new https.Agent(), timeout: 5_000 })).rejects.toThrow()
    expect(connections).toBe(1)
  })
})
