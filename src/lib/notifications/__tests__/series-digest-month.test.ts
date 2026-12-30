import { describe, expect, it } from "vitest"
import { renderSeriesDigest } from "../templates/series"

const digest = (month: string) =>
  renderSeriesDigest({
    kind: "series_digest",
    recipient: { email: "lea@example.org", name: "Léa" },
    data: {
      volunteerName: "Léa Martin", eventTitle: "Épicerie", month,
      sections: [{ title: "Chaque mardi · Caisse", hours: "17:00–20:00", lines: [{ day: `${month}-06`, state: "place" }] }],
    },
  } as unknown as Parameters<typeof renderSeriesDigest>[0])

describe("the month in the monthly digest", () => {
  it.each([
    ["01", "de janvier"], ["02", "de février"], ["03", "de mars"], ["04", "d'avril"], ["05", "de mai"], ["06", "de juin"],
    ["07", "de juillet"], ["08", "d'août"], ["09", "de septembre"], ["10", "d'octobre"], ["11", "de novembre"], ["12", "de décembre"],
  ])("month %s is written « %s » in the subject and the first sentence", (number, written) => {
    const { subject, text, html } = digest(`2027-${number}`)
    // Typographic or straight apostrophe, escaped or not in HTML.
    const plain = (s: string) => s.replace(/&#39;|&#x27;|&rsquo;|’/g, "'")
    expect(plain(subject)).toContain(`Tes créneaux ${written} — Épicerie`)
    expect(plain(text)).toContain(`Voici tes dates ${written} pour Épicerie`)
    expect(plain(html)).toContain(`Voici tes dates ${written} pour`)
  })
})
