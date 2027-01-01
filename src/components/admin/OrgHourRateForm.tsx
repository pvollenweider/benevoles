"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import {
  HOUR_RATE_CURRENCIES,
  hourRateFieldValue,
  hourRateLabel,
  isHourRateCurrency,
  MAX_HOUR_RATE,
  parseHourRateInput,
  type HourRateCurrency,
} from "@/lib/volunteer-hour-value"

type Saved = { cents: number | null; currency: HourRateCurrency | ""; setAt: string | null }
/** "form": a failure that is no field's fault (network, unknown answer): said without marking a field. */
type Field = "rate" | "currency" | "form"

// In the organisation's time zone, so the server and the browser render the same date.
const setAtLabel = (iso: string, timeZone: string) => dateText(new Date(iso), currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric" })

/**
 * Valorisation du bénévolat (#867), Paramètres (owners): the hourly rate the association chooses and
 * its currency, saved or cleared together. Empty = no valuation anywhere. An error marks the one
 * field at fault (`field` from the shared parser, here or in the route's answer) and takes the
 * focus there; the result is said by the status line, mounted from the first render.
 */
export default function OrgHourRateForm({ initial, timeZone }: { initial: Saved; timeZone: string }) {
  const tShared = useTranslations("organiserCommon")
  const t = useTranslations("orgSettings")
  const [saved, setSaved] = useState<Saved>(initial)
  const [rate, setRate] = useState(hourRateFieldValue(initial.cents))
  const [currency, setCurrency] = useState<HourRateCurrency | "">(initial.currency)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState<{ field: Field; message: string } | null>(null)
  const rateRef = useRef<HTMLInputElement>(null)
  const currencyRef = useRef<HTMLSelectElement>(null)
  const rateId = useId()
  const rateHintId = useId()
  const rateErrorId = useId()
  const currencyId = useId()
  const currencyHintId = useId()
  const currencyErrorId = useId()

  function fail(field: Field, message: string) {
    setError({ field, message })
    if (field !== "form") (field === "rate" ? rateRef : currencyRef).current?.focus()
  }

  function say(text: string) {
    // Cleared first so a second click re-announces the same text.
    setStatus("")
    requestAnimationFrame(() => setStatus(text))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setError(null)
    const parsed = parseHourRateInput(rate, currency)
    if (parsed.kind === "error") {
      setStatus("")
      fail(parsed.field, t(`rate.errors.${parsed.problem}`, { max: MAX_HOUR_RATE }))
      return
    }
    const unchanged =
      parsed.kind === "clear" ? saved.cents == null : saved.cents === parsed.cents && saved.currency === parsed.currency
    if (unchanged) {
      say(t("unchanged"))
      return
    }
    setLoading(true)
    setStatus("")
    try {
      const res = await fetch("/api/admin/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volunteerHourRate: parsed.kind === "clear" ? "" : rate, volunteerHourRateCurrency: currency }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const message = typeof data?.error === "string" ? data.error : t("rate.saveFailed")
        fail(data?.field === "currency" || data?.field === "rate" ? data.field : "form", message)
        return
      }
      const cents: number | null = typeof data.volunteerHourRateCents === "number" ? data.volunteerHourRateCents : null
      const storedCurrency: HourRateCurrency | "" = isHourRateCurrency(data.volunteerHourRateCurrency) ? data.volunteerHourRateCurrency : ""
      setSaved({ cents, currency: storedCurrency, setAt: typeof data.volunteerHourRateSetAt === "string" ? data.volunteerHourRateSetAt : null })
      setRate(hourRateFieldValue(cents))
      setCurrency(storedCurrency)
      setStatus(
        cents != null && storedCurrency
          ? t("rate.saved", { rate: hourRateLabel(tShared, { cents, currency: storedCurrency }) })
          : t("rate.removed"),
      )
    } catch {
      fail("form", t("offline"))
    } finally {
      setLoading(false)
    }
  }

  const fieldClass = (invalid: boolean) =>
    `border border-gray-500 rounded-xl px-3 py-2 text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500${invalid ? " !border-red-600" : ""}`
  const rateInvalid = error?.field === "rate"
  const currencyInvalid = error?.field === "currency"

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-gray-900">{t("rate.title")}</h2>
      <p className="text-sm text-gray-700 max-w-prose">
        {t("rate.intro")}
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <label htmlFor={rateId} className="block text-sm font-medium text-gray-700 mb-1">{t("rate.label")}</label>
          <input
            ref={rateRef}
            id={rateId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={rate}
            onChange={(e) => { setRate(e.target.value); setStatus(""); setError(null) }}
            aria-describedby={rateInvalid ? `${rateHintId} ${rateErrorId}` : rateHintId}
            aria-invalid={rateInvalid || undefined}
            className={`w-32 ${fieldClass(rateInvalid)}`}
          />
          <p id={rateHintId} className="mt-1 text-xs text-gray-600 max-w-48">{t("rate.hint")}</p>
        </div>
        <div>
          <label htmlFor={currencyId} className="block text-sm font-medium text-gray-700 mb-1">{t("rate.currency")}</label>
          <select
            ref={currencyRef}
            id={currencyId}
            value={currency}
            onChange={(e) => { setCurrency(isHourRateCurrency(e.target.value) ? e.target.value : ""); setStatus(""); setError(null) }}
            aria-describedby={currencyInvalid ? `${currencyHintId} ${currencyErrorId}` : currencyHintId}
            aria-invalid={currencyInvalid || undefined}
            aria-required={rate.trim() !== "" || undefined}
            className={fieldClass(currencyInvalid)}
          >
            <option value="">{t("rate.choose")}</option>
            {HOUR_RATE_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <p id={currencyHintId} className="mt-1 text-xs text-gray-600 max-w-48">{t("rate.currencyHint")}</p>
        </div>
      </div>
      {rateInvalid && <p id={rateErrorId} role="alert" className="text-sm font-medium text-red-700">{error.message}</p>}
      {currencyInvalid && <p id={currencyErrorId} role="alert" className="text-sm font-medium text-red-700">{error.message}</p>}
      {error?.field === "form" && <p role="alert" className="text-sm font-medium text-red-700">{error.message}</p>}
      {saved.cents != null && saved.currency && saved.setAt && (
        <p className="text-sm text-gray-800">
          {t("rate.savedOn", { date: setAtLabel(saved.setAt, timeZone), rate: hourRateLabel(tShared, { cents: saved.cents, currency: saved.currency }) })}
        </p>
      )}
      <button
        type="submit"
        aria-disabled={loading || undefined}
        className="bg-blue-600 text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-blue-700 transition-colors aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        {loading ? t("saving") : t("save")}
      </button>
      <p role="status" className="text-sm font-medium text-green-800 min-h-5">{status}</p>
    </form>
  )
}
