// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { imapErrorTags, isTransientImapFailure } from "../imap-error-tags"

// What imapflow puts on the error of a refused command (NO or BAD): the status, the compiled
// command with its tag, and the response code of the server when it gives one.
const refused = (props: Record<string, unknown>) => Object.assign(new Error("Command failed"), props)

describe("imapErrorTags", () => {
  it("names the command and the status of a refused SELECT", () => {
    expect(imapErrorTags(refused({ responseStatus: "NO", executedCommand: 'A3 SELECT "INBOX"', responseText: "Mailbox does not exist for jane@example.org" }))).toEqual({
      imap_status: "NO",
      imap_command: "SELECT",
    })
  })

  it("reads the verb after UID, and the server's response code", () => {
    expect(imapErrorTags(refused({ responseStatus: "BAD", executedCommand: "A12 UID SEARCH UNSEEN", serverResponseCode: "UNAVAILABLE" }))).toEqual({
      imap_status: "BAD",
      imap_command: "SEARCH",
      imap_code: "UNAVAILABLE",
    })
  })

  it("flags a refused login without ever carrying the account or the password", () => {
    const tags = imapErrorTags(refused({
      responseStatus: "NO",
      executedCommand: 'A1 LOGIN "notifications@benevol.app" "hunter2"',
      serverResponseCode: "AUTHENTICATIONFAILED",
      authenticationFailed: true,
    }))
    expect(tags).toEqual({ imap_status: "NO", imap_command: "LOGIN", imap_code: "AUTHENTICATIONFAILED", imap_auth_failed: "true" })
    expect(JSON.stringify(tags)).not.toMatch(/hunter2|benevol\.app/)
  })

  it("keeps a connection closed by the server (BYE)", () => {
    expect(imapErrorTags(refused({ responseStatus: "BYE" }))).toEqual({ imap_status: "BYE" })
  })

  it("files an unknown verb under « other » instead of copying it", () => {
    expect(imapErrorTags(refused({ executedCommand: "A9 XSECRETCOMMAND arg" }))).toEqual({ imap_command: "other" })
  })

  it("drops a status or a code outside the fixed alphabet", () => {
    expect(imapErrorTags(refused({ responseStatus: "OK jane@example.org", serverResponseCode: "has spaces and @ signs", executedCommand: 42 }))).toEqual({})
    expect(imapErrorTags(refused({ serverResponseCode: "lowercase" }))).toEqual({})
  })

  it("gives nothing for an error that is not from imapflow", () => {
    expect(imapErrorTags(new Error("boom"))).toEqual({})
    expect(imapErrorTags(null)).toEqual({})
    expect(imapErrorTags("Command failed")).toEqual({})
    expect(imapErrorTags(undefined)).toEqual({})
  })
})

describe("isTransientImapFailure", () => {
  it("is true for UNAVAILABLE and a closed connection, false for a refused password or any other error", () => {
    expect(isTransientImapFailure({ responseStatus: "NO", serverResponseCode: "UNAVAILABLE" })).toBe(true)
    expect(isTransientImapFailure({ responseStatus: "BYE" })).toBe(true)
    expect(isTransientImapFailure({ responseStatus: "NO", serverResponseCode: "AUTHENTICATIONFAILED", authenticationFailed: true })).toBe(false)
    expect(isTransientImapFailure(new Error("Command failed"))).toBe(false)
    expect(isTransientImapFailure(null)).toBe(false)
  })
})

