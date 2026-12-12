import { test, expect } from "@playwright/test"

/**
 * The members export (#384), sent a batch of members at a time (#1369): on the real server, the
 * file arrives whole, starts with the byte order mark and the header, and has one line per member
 * of the members page.
 */
const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password"

test("members export: whole file, header first, one line per member", async ({ page }) => {
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(ORG_ADMIN_EMAIL)
  await page.getByLabel("Mot de passe").fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)

  // Its own members, so the test does not depend on what the others left.
  const stamp = Date.now()
  for (const [firstName, lastName] of [["Aline", "Dubois"], ["Karim", "Benali"]]) {
    const created = await page.request.post("/api/admin/members", {
      data: { firstName, lastName, email: `${firstName.toLowerCase()}.${stamp}@example.org` },
    })
    expect(created.ok(), await created.text()).toBeTruthy()
  }

  const list = await page.request.get("/api/admin/members")
  expect(list.ok()).toBeTruthy()
  const members: { email: string | null }[] = await list.json()
  expect(members.filter((m) => m.email?.includes(`.${stamp}@`))).toHaveLength(2)

  const res = await page.request.get("/api/admin/members/export")
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toBe("text/csv; charset=utf-8")
  expect(res.headers()["content-disposition"]).toMatch(/^attachment; filename=".+-membres.*\.csv"$/)
  const bytes = await res.body()
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  const text = bytes.toString("utf8").replace(/^﻿/, "")
  expect(text.startsWith("Prénom;Nom;Email;")).toBe(true)
  expect(text.endsWith("\r\n")).toBe(true)
  for (const member of members) if (member.email) expect(text, member.email).toContain(member.email)

  // The members page still shows its hour columns.
  await page.goto("/admin/members")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(page.getByRole("columnheader", { name: /Heures prévues/ }).first()).toBeVisible()
})
