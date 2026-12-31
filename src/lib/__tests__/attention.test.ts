import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { attentionItems, eventAttentionItems, archivableEvents, overdueMilestonesMessage, ARCHIVE_GROUP_AFTER_DAYS, type AttentionEvent } from "../attention"

// « Ce qui demande votre attention » (#372): what an admin should act on, from the data.

const now = new Date("2030-06-10T10:00:00Z")
const day = (offset: number) => new Date(Date.UTC(2030, 5, 10 + offset))

const ev = (over: Partial<AttentionEvent> = {}): AttentionEvent => ({
  id: "e1", title: "Fête", startDate: day(30), endDate: day(31),
  shifts: [], leaderRoles: [], overdueMilestones: [], unansweredInvites: 0, ...over,
})
const ids = (items: ReturnType<typeof attentionItems>) => items.map((i) => i.id)

describe("attentionItems", () => {
  it("nothing for a quiet event", () => {
    expect(attentionItems(textsOf("attention"), { now, events: [ev()], offers: [] })).toEqual([])
  })

  it("flags under-filled shifts of the next 7 days, urgent within 2 days", () => {
    const soon = ev({ shifts: [
      { date: day(1), capacity: 4, active: 1, roleName: "Bar" },
      { date: day(5), capacity: 2, active: 2, roleName: "Bar" }, // full: ignored
      { date: day(20), capacity: 3, active: 0, roleName: "Bar" }, // too far: ignored
    ] })
    const [item] = attentionItems(textsOf("attention"), { now, events: [soon], offers: [] })
    expect(item).toMatchObject({ id: "underfilled:e1", severity: "high", href: "/admin/events/e1/shifts" })
    expect(item.message).toBe("1 créneau des 7 prochains jours n'est pas complet (3 places libres).")

    const later = ev({ shifts: [{ date: day(5), capacity: 2, active: 0, roleName: "Bar" }] })
    expect(attentionItems(textsOf("attention"), { now, events: [later], offers: [] })[0].severity).toBe("medium")
  })

  it("flags waitlist offers expiring within 12 hours, not later or already expired ones", () => {
    const offers = [
      { eventId: "e1", expiresAt: new Date("2030-06-10T15:00:00Z") },
      { eventId: "e1", expiresAt: new Date("2030-06-11T15:00:00Z") },
      { eventId: "e1", expiresAt: new Date("2030-06-10T09:00:00Z") },
    ]
    const [item] = attentionItems(textsOf("attention"), { now, events: [ev()], offers })
    expect(item.id).toBe("offers:e1")
    expect(item.message).toContain("1 place proposée")
  })

  it("flags overdue milestones as urgent and unused invitations", () => {
    const late = [{ title: "Louer la tente", ownerName: "Samira Diallo" }, { title: "Commander les t-shirts", ownerName: null }]
    const items = attentionItems(textsOf("attention"), { now, events: [ev({ overdueMilestones: late, unansweredInvites: 3 })], offers: [] })
    expect(ids(items)).toEqual(["milestones:e1", "invites:e1"])
    expect(items[0].message).toBe("2 jalons sont en retard : « Louer la tente » (qui s'en occupe : Samira Diallo), « Commander les t-shirts ».")
    expect(items[0].href).toBe("/admin/events/e1#jalons")
    expect(items[1].href).toBe("/admin/events/e1/message?audience=invited")
    expect(items[1].message).toMatch(/aucun créneau confirmé/)
  })

  it("names one overdue milestone, its owner, and counts beyond three (#985)", () => {
    expect(overdueMilestonesMessage(textsOf("attention"), [{ title: "Louer la tente", ownerName: "Samira Diallo" }]))
      .toBe("1 jalon est en retard : « Louer la tente » (qui s'en occupe : Samira Diallo).")
    const five = ["A", "B", "C", "D", "E"].map((title) => ({ title, ownerName: null }))
    expect(overdueMilestonesMessage(textsOf("attention"), five)).toBe("5 jalons sont en retard : « A », « B », « C » et 2 autres.")
    expect(overdueMilestonesMessage(textsOf("attention"), five.slice(0, 4))).toBe("4 jalons sont en retard : « A », « B », « C » et 1 autre.")
  })

  it("flags roles without a leader only once the event uses sector leaders", () => {
    const shifts = [
      { date: day(30), capacity: 1, active: 1, roleName: "Bar" },
      { date: day(30), capacity: 1, active: 1, roleName: "Accueil" },
    ]
    expect(attentionItems(textsOf("attention"), { now, events: [ev({ shifts })], offers: [] })).toEqual([])
    const [item] = attentionItems(textsOf("attention"), { now, events: [ev({ shifts, leaderRoles: ["Bar"] })], offers: [] })
    expect(item).toMatchObject({ id: "leaders:e1", severity: "low" })
    expect(item.message).toContain("Accueil")
  })

  it("mentions an event starting within a week", () => {
    const [item] = attentionItems(textsOf("attention"), { now, events: [ev({ startDate: day(3), endDate: day(4) })], offers: [] })
    expect(item.message).toBe("L'événement commence dans 3 jours.")
    expect(attentionItems(textsOf("attention"), { now, events: [ev({ startDate: day(0), endDate: day(1) })], offers: [] })[0].message)
      .toBe("L'événement commence aujourd'hui.")
  })

  it("suggests archiving an ended event, and nothing else about it", () => {
    const ended = ev({ startDate: day(-5), endDate: day(-3), overdueMilestones: [{ title: "Louer la tente", ownerName: null }] })
    expect(ids(attentionItems(textsOf("attention"), { now, events: [ended], offers: [] }))).toEqual(["ended:e1"])
  })

  it("archives an ended event from the list itself, not through a link to its overview (#1098)", () => {
    const [item] = attentionItems(textsOf("attention"), { now, events: [ev({ startDate: day(-5), endDate: day(-3) })], offers: [] })
    expect(item).toMatchObject({ action: "L'archiver", archiveEventId: "e1" })
    // Every other item stays a link.
    const others = attentionItems(textsOf("attention"), { now, events: [ev({ startDate: day(3), endDate: day(4), overdueMilestones: [{ title: "Louer la tente", ownerName: null }] })], offers: [] })
    expect(others.length).toBeGreaterThan(0)
    expect(others.every((i) => i.archiveEventId === undefined)).toBe(true)
  })

  describe("grouped « archive them » item (#1634)", () => {
    const ended = (id: string, daysAgo: number) => ev({ id, title: `Fête ${id}`, startDate: day(-daysAgo - 1), endDate: day(-daysAgo) })

    it("keeps one line per event ended for 30 days or less", () => {
      const events = [ended("a", 5), ended("b", 20), ended("c", ARCHIVE_GROUP_AFTER_DAYS)]
      expect(ids(attentionItems(textsOf("attention"), { now, events, offers: [] })).sort()).toEqual(["ended:a", "ended:b", "ended:c"])
    })

    it("groups two or more events ended for more than 30 days, oldest first", () => {
      const events = [ended("a", 40), ended("b", 200), ended("c", 31)]
      const items = attentionItems(textsOf("attention"), { now, events, offers: [] })
      expect(ids(items)).toEqual(["ended-group"])
      const [group] = items
      expect(group).toMatchObject({ severity: "low", eventTitle: "3 événements", action: "Les archiver" })
      expect(group.message).toBe("Terminés depuis plus de 30 jours et toujours publiés.")
      expect(group.archiveEvents?.map((e) => e.id)).toEqual(["b", "a", "c"])
      expect(group.archiveEvents?.[0]).toEqual({ id: "b", title: "Fête b", endDate: "2029-11-22" })
      // The grouped item is not an archive button of one event.
      expect(group.archiveEventId).toBeUndefined()
    })

    it("a single long-ended event keeps its own line", () => {
      expect(ids(attentionItems(textsOf("attention"), { now, events: [ended("a", 90)], offers: [] }))).toEqual(["ended:a"])
    })

    it("mixes recent lines and the group", () => {
      const events = [ended("recent", 3), ended("old1", 60), ended("old2", 61)]
      expect(ids(attentionItems(textsOf("attention"), { now, events, offers: [] })).sort()).toEqual(["ended-group", "ended:recent"])
    })

    it("an event's own page keeps its « L'archiver » when the group holds it", () => {
      const items = attentionItems(textsOf("attention"), { now, events: [ended("a", 60), ended("b", 61)], offers: [] })
      const onPage = eventAttentionItems(textsOf("attention"), items, "a")
      expect(onPage).toHaveLength(1)
      expect(onPage[0]).toMatchObject({ id: "ended:a", archiveEventId: "a", action: "L'archiver" })
      expect(eventAttentionItems(textsOf("attention"), items, "zzz")).toEqual([])
    })

    it("archivableEvents: published only, 30 days boundary, at least two", () => {
      const e = (id: string, daysAgo: number, publicStatus = "published") => ({ id, title: id, endDate: day(-daysAgo), publicStatus })
      expect(archivableEvents([e("a", 31), e("b", 90)], now).map((x) => x.id)).toEqual(["b", "a"])
      expect(archivableEvents([e("a", 30), e("b", 90)], now)).toEqual([])
      expect(archivableEvents([e("a", 31), e("b", 90, "archived")], now)).toEqual([])
      expect(archivableEvents([e("a", 31), e("b", 90, "draft")], now)).toEqual([])
    })
  })

  it("sorts urgent first", () => {
    const items = attentionItems(textsOf("attention"), {
      now,
      events: [
        ev({ id: "a", startDate: day(3), endDate: day(4) }),
        ev({ id: "b", overdueMilestones: [{ title: "Louer la tente", ownerName: null }] }),
      ],
      offers: [],
    })
    expect(items.map((i) => i.severity)).toEqual(["high", "low"])
  })

  it("flags volunteers with a high workload, linking to the registrations (#465)", () => {
    const items = attentionItems(textsOf("attention"), { now, events: [ev({ overloadedVolunteers: 2 })], offers: [] })
    const item = items.find((i) => i.id === "workload:e1")
    expect(item).toMatchObject({ severity: "medium", href: "/admin/events/e1/registrations" })
    expect(item?.message).toBe("2 bénévoles ont une charge élevée : plus de 8 h dans la journée, ou plus de 6 h d'affilée sans vraie pause.")
    expect(ids(attentionItems(textsOf("attention"), { now, events: [ev({ overloadedVolunteers: 0 })], offers: [] }))).not.toContain("workload:e1")
  })

  it("on a protected event, names programmes over its limits, high, and an unreadable protection (#1171)", () => {
    const item = attentionItems(textsOf("attention"), { now, events: [ev({ overloadedVolunteers: 1, workloadMode: "policy" })], offers: [] }).find((i) => i.id === "workload:e1")
    expect(item).toMatchObject({ severity: "high", href: "/admin/events/e1/registrations" })
    expect(item?.message).toBe("Le programme de 1 bénévole dépasse les limites de pauses et de charge de l'événement, par exemple après une annulation.")
    expect(ids(attentionItems(textsOf("attention"), { now, events: [ev({ overloadedVolunteers: 0, workloadMode: "policy" })], offers: [] }))).not.toContain("workload:e1")
    const broken = attentionItems(textsOf("attention"), { now, events: [ev({ workloadMode: "incomplete" })], offers: [] }).find((i) => i.id === "workload:e1")
    expect(broken).toMatchObject({ severity: "high", href: "/admin/events/e1/edit#protection-charge" })
  })

  it("flags addresses to verify, org-wide, linking to the filtered members list (#599)", () => {
    const items = attentionItems(textsOf("attention"), { now, events: [], offers: [], addressesToVerifyCount: 1 })
    expect(items).toEqual([{
      id: "addresses-to-verify", severity: "medium", eventTitle: "Membres",
      message: "1 membre a une adresse à vérifier : un message important (confirmation, proposition de liste d'attente ou rappel) a été refusé définitivement par le serveur destinataire.",
      action: "Voir les membres concernés", href: "/admin/members?verify=1",
    }])
  })

  it("says nothing about addresses when the count is zero or absent", () => {
    expect(ids(attentionItems(textsOf("attention"), { now, events: [], offers: [], addressesToVerifyCount: 0 }))).not.toContain("addresses-to-verify")
    expect(ids(attentionItems(textsOf("attention"), { now, events: [], offers: [] }))).not.toContain("addresses-to-verify")
  })
})

// The event page's « À traiter »: one event's items, without what its other blocks already say.
describe("eventAttentionItems", () => {
  it("keeps the event's own items, drops other events, under-filled shifts and « commence bientôt »", () => {
    const late = [{ title: "Louer la tente", ownerName: null }]
    const items = attentionItems(textsOf("attention"), {
      now,
      events: [
        ev({ startDate: day(1), endDate: day(1), shifts: [{ date: day(1), capacity: 4, active: 1, roleName: "Bar" }], overdueMilestones: late, pendingRequests: 2 }),
        ev({ id: "e2", overdueMilestones: late }),
      ],
      offers: [],
      addressesToVerifyCount: 3,
    })
    expect(ids(items)).toContain("underfilled:e1")
    expect(ids(items)).toContain("starting:e1")
    expect(ids(eventAttentionItems(textsOf("attention"), items, "e1"))).toEqual(["requests:e1", "milestones:e1"])
    expect(ids(eventAttentionItems(textsOf("attention"), items, "e2"))).toEqual(["milestones:e2"])
  })

  it("an event whose id is a prefix of another's gets only its own", () => {
    const items = attentionItems(textsOf("attention"), { now, events: [ev({ id: "e1", pendingRequests: 1 }), ev({ id: "e10", pendingRequests: 1 })], offers: [] })
    expect(ids(eventAttentionItems(textsOf("attention"), items, "e1"))).toEqual(["requests:e1"])
  })
})

describe("organisation time zone (#1580)", () => {
  it("uses the organisation time zone in summer (Europe/Zurich, UTC+2) at 00:30 local (22:30 UTC previous day)", () => {
    const summerMidnightPlus30 = new Date("2026-07-10T22:30:00Z") // 2026-07-11 00:30 Europe/Zurich
    const endedYesterday = ev({ id: "e-ended", startDate: new Date("2026-07-09T00:00:00Z"), endDate: new Date("2026-07-10T00:00:00Z") })
    const startingToday = ev({
      id: "e-today",
      startDate: new Date("2026-07-11T00:00:00Z"),
      endDate: new Date("2026-07-12T00:00:00Z"),
      shifts: [{ date: new Date("2026-07-11T00:00:00Z"), capacity: 2, active: 0, roleName: "Bar" }],
    })

    const items = attentionItems(textsOf("attention"), { now: summerMidnightPlus30, events: [endedYesterday, startingToday], offers: [], timeZone: "Europe/Zurich" })
    expect(ids(items)).toContain("ended:e-ended")
    const todayStarting = items.find((i) => i.id === "starting:e-today")
    expect(todayStarting?.message).toBe("L'événement commence aujourd'hui.")
    expect(ids(items)).toContain("underfilled:e-today")
  })

  it("keeps noon behavior unchanged in Europe/Zurich", () => {
    const noonUtc = new Date("2026-07-11T10:00:00Z") // 2026-07-11 12:00 Europe/Zurich
    const startingToday = ev({ id: "e-today", startDate: new Date("2026-07-11T00:00:00Z"), endDate: new Date("2026-07-12T00:00:00Z") })
    const items = attentionItems(textsOf("attention"), { now: noonUtc, events: [startingToday], offers: [], timeZone: "Europe/Zurich" })
    expect(items.find((i) => i.id === "starting:e-today")?.message).toBe("L'événement commence aujourd'hui.")
  })

  it("respects another organisation time zone (America/New_York, UTC-4 in summer)", () => {
    const instant = new Date("2026-07-11T02:00:00Z") // 2026-07-10 22:00 America/New_York
    const eventJuly10 = ev({ id: "e-10", startDate: new Date("2026-07-10T00:00:00Z"), endDate: new Date("2026-07-10T00:00:00Z") })
    const eventJuly11 = ev({ id: "e-11", startDate: new Date("2026-07-11T00:00:00Z"), endDate: new Date("2026-07-12T00:00:00Z") })

    const items = attentionItems(textsOf("attention"), { now: instant, events: [eventJuly10, eventJuly11], offers: [], timeZone: "America/New_York" })
    expect(ids(items)).not.toContain("ended:e-10")
    expect(items.find((i) => i.id === "starting:e-11")?.message).toBe("L'événement commence dans 1 jour.")
  })
})

describe("archivableEvents time zone", () => {
  it("evaluates archive threshold on each side of local midnight", () => {
    const endDate = new Date("2030-06-10T00:00:00Z"); // 30 days before 2030-07-10, 31 days before 2030-07-11
    const first = { ...ev({ id: "e-old-1", startDate: new Date("2030-06-09T00:00:00Z"), endDate }), publicStatus: "published" };
    const second = { ...ev({ id: "e-old-2", startDate: new Date("2030-06-09T00:00:00Z"), endDate }), publicStatus: "published" };

    // 2030-07-10 23:30 Europe/Zurich (UTC+2 in summer) -> still July 10 locally (30 days elapsed)
    const beforeLocalMidnight = new Date("2030-07-10T21:30:00Z");
    // 2030-07-11 00:30 Europe/Zurich (UTC+2 in summer) -> July 11 locally (31 days elapsed > 30)
    const afterLocalMidnight = new Date("2030-07-10T22:30:00Z");

    expect(archivableEvents([first, second], beforeLocalMidnight, "Europe/Zurich")).toEqual([]);
    expect(archivableEvents([first, second], afterLocalMidnight, "Europe/Zurich").map((e) => e.id)).toEqual(["e-old-1", "e-old-2"]);
  });
});

describe("work prepared by an AI assistant (#1742)", () => {
  const work = [
    { kind: "draft" as const, id: "d1", eventId: "e1", eventTitle: "Tournoi de foot junior", clientName: "Claude" },
    { kind: "draft" as const, id: "d2", eventId: "e1", eventTitle: "Tournoi de foot junior", clientName: "ChatGPT" },
    { kind: "changes" as const, id: "p1", eventId: "e1", eventTitle: "Tournoi de foot junior", clientName: "Claude" },
    { kind: "new_event" as const, id: "p2", eventId: null, eventTitle: "Marché de Noël", clientName: "Claude" },
  ]

  it("lists drafts per event, each proposal with a direct link, and a proposed event under its proposed name", () => {
    const items = attentionItems(textsOf("attention"), { now, events: [], offers: [], assistantWork: work })
    const drafts = items.find((i) => i.id === "assistant-drafts:e1")!
    expect(drafts).toMatchObject({ eventTitle: "Tournoi de foot junior", action: "Relire les brouillons", href: "/admin/events/e1/message" })
    expect(drafts.message).toContain("Claude et ChatGPT ont préparé 2 brouillons")
    expect(items.find((i) => i.id === "assistant-changes:e1")).toMatchObject({ eventTitle: "Tournoi de foot junior", href: "/admin/events/e1/proposals/p1", action: "Relire la proposition" })
    expect(items.find((i) => i.id === "assistant-event:p2")).toMatchObject({ eventTitle: "Marché de Noël (proposé)", href: "/admin/events/proposed/p2" })
  })

  it("on the event's own page, keeps its drafts but leaves its proposals to the overview's own block", () => {
    const own = eventAttentionItems(textsOf("attention"), attentionItems(textsOf("attention"), { now, events: [], offers: [], assistantWork: work }), "e1")
    expect(ids(own)).toEqual(["assistant-drafts:e1"])
  })
})
