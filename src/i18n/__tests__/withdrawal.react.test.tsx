/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import WithdrawDialog from "@/components/public/WithdrawDialog"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// The confirmation of a withdrawal on the event page (#648), in the pseudo-language.
const nothing = () => {}
const open = (props: Partial<Parameters<typeof WithdrawDialog>[0]>) => render(
  <TeamNameProvider value="Asso">
    <WithdrawDialog status="active" label="Bar" shift={{ date: "2030-07-06", startTime: "22:00", endTime: "02:00" }} busy={false} error={null} message="" onMessageChange={nothing} onConfirm={nothing} onKeep={nothing} {...props} />
  </TeamNameProvider>,
  { wrapper: textsIn("fr-x-pseudo") },
)

afterEach(cleanup)

describe("the withdrawal dialog, outside the catalogue", () => {
  it.each(["active", "requested", "waiting", "offered"])("%s: nothing", (status) => {
    open({ status, busy: true })
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Bar")
    expect(textsOutsideCatalogue(["Bar", "Asso"])).toEqual([])
  })

  it("while the request runs, « Fermer » reads as unavailable like the other buttons", () => {
    open({ busy: true })
    for (const button of screen.getAllByRole("button")) expect(button).toHaveAttribute("aria-disabled", "true")
  })

  it("too late to cancel online: nothing", () => {
    open({ closed: true })
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(textsOutsideCatalogue(["Bar", "Asso"])).toEqual([])
  })
})
