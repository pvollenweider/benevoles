import { messageSchema } from "../targeted-message-schema"
import { describe, it, expect } from "vitest"
import { audienceFromQuery, audienceLabel, countDeclinedExcluded, messagePageHref, recipientCountFailure, recipientCountOutcome, writeToSectorLabel, selectInvitedWithoutShift, selectRecipients, type RecipientRegistration } from "../targeted-message"
import { textsOf } from "@/i18n/testing"

const tMsg = textsOf("targetedMessage")
const tWrite = textsOf("writeMessage")
const tReg = textsOf("registrationList")

const reg = (id: string, over: Partial<RecipientRegistration> & { volunteerId: string; shiftId: string }): RecipientRegistration => ({
  status: "active",
  volunteer: { firstName: "V" + id, lastName: "L", email: `${id}@x.ch` },
  shift: { roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00" },
  ...over,
})

const regs = [
  reg("a1", { volunteerId: "alice", shiftId: "bar1" }),
  reg("a2", { volunteerId: "alice", shiftId: "bar2", shift: { roleName: "Bar", label: "Bar soir", date: "2026-07-04", startTime: "18:00", endTime: "20:00" } }),
  reg("b1", { volunteerId: "bob", shiftId: "acc1", shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-04", startTime: "10:00", endTime: "12:00" } }),
  reg("c1", { volunteerId: "carla", shiftId: "bar1", status: "waiting" }),
  reg("d1", { volunteerId: "dan", shiftId: "bar1", status: "offered" }),
  reg("e1", { volunteerId: "eve", shiftId: "bar1", status: "cancelled" }),
  reg("f1", { volunteerId: "fred", shiftId: "bar1", volunteer: { firstName: "Fred", lastName: "L", email: null } }),
]

describe("selectRecipients", () => {
  it("event: every confirmed volunteer once, with all their shifts; no email, cancelled and waitlist left out", () => {
    const r = selectRecipients(regs, { kind: "event" })
    expect(r.map((x) => x.volunteerId)).toEqual(["alice", "bob"])
    expect(r[0].registrations.map((x) => x.shiftId)).toEqual(["bar1", "bar2"])
  })

  it("role and shift narrow to confirmed people of that role or shift", () => {
    expect(selectRecipients(regs, { kind: "role", roleName: "Accueil" }).map((x) => x.volunteerId)).toEqual(["bob"])
    expect(selectRecipients(regs, { kind: "shift", shiftId: "bar2" }).map((x) => x.volunteerId)).toEqual(["alice"])
    expect(selectRecipients(regs, { kind: "shift", shiftId: "bar2" })[0].registrations).toHaveLength(1)
  })

  it("waitlist: people waiting or offered a spot, not the confirmed ones", () => {
    expect(selectRecipients(regs, { kind: "waitlist" }).map((x) => x.volunteerId)).toEqual(["carla", "dan"])
  })
})

describe("messageSchema", () => {
  it("requires a trimmed subject and message within limits", () => {
    expect(messageSchema.safeParse({ audience: { kind: "event" }, subject: "  ", message: "x" }).success).toBe(false)
    expect(messageSchema.safeParse({ audience: { kind: "event" }, subject: "Info", message: "y".repeat(2001) }).success).toBe(false)
    expect(messageSchema.safeParse({ audience: { kind: "shift" }, subject: "Info", message: "x" }).success).toBe(false)
    const ok = messageSchema.safeParse({ audience: { kind: "role", roleName: "Bar" }, subject: " Info ", message: " Venez tôt ", dryRun: true })
    expect(ok.success && ok.data.subject).toBe("Info")
  })
})

describe("selectInvitedWithoutShift — declines excluded (#558)", () => {
  const invite = (volunteerId: string, over: Partial<{ sentAt: Date; declinedAt: Date | null; volunteer: { email: string | null } }> = {}) => ({
    volunteerId,
    sentAt: new Date("2026-01-01"),
    declinedAt: null,
    volunteer: { email: `${volunteerId}@x.ch` },
    ...over,
  })

  it("leaves out people who declined, keeps the others without a confirmed shift", () => {
    const invites = [
      invite("alice"),
      invite("bob", { declinedAt: new Date("2026-01-02") }),
      invite("carla"),
    ]
    const result = selectInvitedWithoutShift(invites, [])
    expect(result.map((r) => r.volunteerId)).toEqual(["alice", "carla"])
  })

  it("a declined invite with a later active registration (change of mind by an admin) is still excluded by the decline alone, but registered people are excluded first regardless", () => {
    const invites = [invite("bob", { declinedAt: new Date("2026-01-02") })]
    const result = selectInvitedWithoutShift(invites, [{ volunteerId: "bob", status: "active" }])
    expect(result).toHaveLength(0)
  })

  it("countDeclinedExcluded counts only declined people without an active registration", () => {
    const invites = [
      invite("alice"),
      invite("bob", { declinedAt: new Date("2026-01-02") }),
      invite("dan", { declinedAt: new Date("2026-01-02") }),
    ]
    expect(countDeclinedExcluded(invites, [{ volunteerId: "dan", status: "active" }])).toBe(1)
  })
})

describe("wording and query", () => {
  it("labels each audience", () => {
    expect(audienceLabel(tMsg, { kind: "event" })).toBe("tous les bénévoles inscrits")
    expect(audienceLabel(tMsg, { kind: "role", roleName: "Bar" })).toBe("les bénévoles du poste « Bar »")
    expect(audienceLabel(tMsg, { kind: "shift", shiftId: "s1" }, "Bar 10:00–12:00")).toBe("les bénévoles du créneau Bar 10:00–12:00")
    expect(audienceLabel(tMsg, { kind: "waitlist" })).toBe("les personnes en liste d'attente")
  })
  it("reads the audience from the page's query string", () => {
    expect(audienceFromQuery({ shift: "s1", role: "Bar" })).toEqual({ kind: "shift", shiftId: "s1" })
    expect(audienceFromQuery({ role: "Bar" })).toEqual({ kind: "role", roleName: "Bar" })
    expect(audienceFromQuery({ audience: "waitlist" })).toEqual({ kind: "waitlist" })
    expect(audienceFromQuery({})).toEqual({ kind: "event" })
  })
})

describe("sector audience (#1170)", () => {
  it("keeps the confirmed people of the sector's postes, once each, with their shifts there only", () => {
    const r = selectRecipients(regs, { kind: "sector", sectorId: "sec-bar" }, ["Bar"])
    expect(r.map((x) => x.volunteerId)).toEqual(["alice"])
    expect(r[0].registrations.map((x) => x.shiftId)).toEqual(["bar1", "bar2"])
    expect(selectRecipients(regs, { kind: "sector", sectorId: "autres" }, ["Accueil"]).map((x) => x.volunteerId)).toEqual(["bob"])
  })

  it("writes to nobody when the sector's postes are not given or empty, never to everyone", () => {
    expect(selectRecipients(regs, { kind: "sector", sectorId: "sec-bar" })).toEqual([])
    expect(selectRecipients(regs, { kind: "sector", sectorId: "sec-bar" }, [])).toEqual([])
  })

  it("is a valid audience, named after the sector", () => {
    expect(messageSchema.safeParse({ audience: { kind: "sector", sectorId: "sec-bar" }, subject: "a", message: "b" }).success).toBe(true)
    expect(messageSchema.safeParse({ audience: { kind: "sector", sectorId: "" }, subject: "a", message: "b" }).success).toBe(false)
    expect(audienceLabel(tMsg, { kind: "sector", sectorId: "sec-bar" }, undefined, "Buvette")).toBe("les bénévoles du secteur « Buvette »")
    expect(audienceLabel(tMsg, { kind: "sector", sectorId: "autres" })).toBe("les bénévoles des « Autres postes »")
  })

  it("is prefilled from ?secteur=, after ?shift= and ?role=", () => {
    expect(audienceFromQuery({ secteur: "sec-bar" })).toEqual({ kind: "sector", sectorId: "sec-bar" })
    expect(audienceFromQuery({ secteur: "sec-bar", role: "Bar" })).toEqual({ kind: "role", roleName: "Bar" })
  })

  it("the registrations list writes to its narrowest filter: créneau, poste, then sector", () => {
    expect(messagePageHref("e1", {})).toBe("/admin/events/e1/message")
    expect(messagePageHref("e1", { sector: "sec-bar" })).toBe("/admin/events/e1/message?secteur=sec-bar")
    expect(messagePageHref("e1", { sector: "sec-bar", roleName: "Bar & co" })).toBe("/admin/events/e1/message?role=Bar%20%26%20co")
    expect(messagePageHref("e1", { sector: "sec-bar", roleName: "Bar", shiftId: "s1" })).toBe("/admin/events/e1/message?shift=s1")
  })

  it("names the sector in the link", () => {
    expect(writeToSectorLabel(tReg, { value: "sec-bar", label: "Buvette" })).toBe("Écrire au secteur Buvette")
    expect(writeToSectorLabel(tReg, { value: "autres", label: "Autres postes" })).toBe("Écrire aux « Autres postes »")
  })
})

describe("recipientCountOutcome (#1558)", () => {
  it("gives the server's figures on success, zero included", () => {
    const body = { recipients: 12, audience: "tous les bénévoles", preview: null }
    expect(recipientCountOutcome({ ok: true, body })).toEqual({ ok: true, data: body })
    expect(recipientCountOutcome({ ok: true, body: { recipients: 0, audience: "liste d'attente", preview: null } }))
      .toMatchObject({ ok: true, data: { recipients: 0 } })
  })

  it("reports a refusal with the server's message, never as a count of zero", () => {
    expect(recipientCountOutcome({ ok: false, body: { error: "Créneau introuvable dans cet événement." } }))
      .toEqual({ ok: false, reason: { said: "Créneau introuvable dans cet événement." } })
    expect(recipientCountOutcome({ ok: false, body: { error: "Non autorisé" } }))
      .toEqual({ ok: false, reason: { said: "Non autorisé." } })
  })

  it("reports a refusal without a message, or an answer that is not JSON", () => {
    for (const response of [{ ok: false, body: {} }, { ok: false, body: null }, { ok: false, body: { error: "  " } }, { ok: false, body: "<html>" }]) {
      expect(recipientCountOutcome(response)).toEqual({ ok: false, reason: null })
    }
  })

  it("does not trust a 200 without a count", () => {
    for (const body of [null, {}, { error: "x" }, { recipients: "12" }, { recipients: Number.NaN }, []]) {
      expect(recipientCountOutcome({ ok: true, body })).toEqual({ ok: false, reason: null })
    }
  })

  it("reports a request that got no answer", () => {
    expect(recipientCountOutcome(null)).toEqual({ ok: false, reason: "no-answer" })
    expect(recipientCountFailure(tWrite, null)).toBe("Le nombre de destinataires n'a pas pu être calculé.")
    expect(recipientCountFailure(tWrite, { said: "Non autorisé." })).toBe("Le nombre de destinataires n'a pas pu être calculé : Non autorisé.")
    expect(recipientCountFailure(tWrite, "no-answer")).toBe("Le nombre de destinataires n'a pas pu être calculé : le serveur n'a pas répondu. Vérifiez votre connexion.")
  })
})
