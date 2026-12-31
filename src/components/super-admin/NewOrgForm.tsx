"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"
import { RESENT_LINK_NOTICE } from "@/lib/invite-link"
import { announce } from "@/lib/announce"
import FormStatus from "@/components/FormStatus"
import { useRequestJson, useSubmit } from "@/lib/use-submit"
import { useRouter } from "next/navigation"
import { looksLikeEmail } from "@/lib/email-format"

export default function NewOrgForm() {
  const requestJson = useRequestJson()
  const t = useTranslations("operatorNewOrg")
  const router = useRouter()
  const [name, setName] = useState("")
  const [adminEmail, setAdminEmail] = useState("")
  const [adminName, setAdminName] = useState("")
  const { submit: run, busy: submitting, error, fail, isInvalid, reset, quiet, alertShown } = useSubmit()
  const id = useId()
  const [result, setResult] = useState<{ orgId: string; orgName: string; inviteUrl: string } | null>(null)
  const [inviteSent, setInviteSent] = useState<"idle" | "sending" | "sent" | "error">("idle")
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [linkRenewed, setLinkRenewed] = useState(false)
  const [copied, setCopied] = useState("")
  // The form disappears with the success: the focus lands on the result's heading.
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (result) doneHeadingRef.current?.focus() }, [result])

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      announce(setCopied, t("copied"))
    } catch {
      announce(setCopied, t("copyFailed"))
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) { fail(t("errors.name"), "name", document.getElementById(`${id}-name`)); return }
    if (!adminName.trim()) { fail(t("errors.adminName"), "adminName", document.getElementById(`${id}-adminName`)); return }
    if (!looksLikeEmail(adminEmail.trim())) { fail(t("errors.adminEmail"), "adminEmail", document.getElementById(`${id}-adminEmail`)); return }
    const outcome = await run<{ org: { id: string; name: string }; inviteUrl: string }>(() => fetch("/api/super-admin/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), adminEmail: adminEmail.trim(), adminName: adminName.trim() }),
    }), { silent: true, fallback: t("errors.create") })
    if (!outcome.ok) {
      const onEmail = outcome.status === 409
      fail(outcome.error, onEmail ? "adminEmail" : undefined, onEmail ? document.getElementById(`${id}-adminEmail`) : null)
      return
    }
    setResult({ orgId: outcome.data.org.id, orgName: outcome.data.org.name, inviteUrl: outcome.data.inviteUrl })
  }

  async function sendInvite(orgId: string) {
    if (inviteSent === "sending" || inviteSent === "sent") return
    setInviteSent("sending")
    setInviteError(null)
    const outcome = await requestJson<{ sent: boolean; emailError: string | null; inviteUrl: string }>(() => fetch(`/api/super-admin/organizations/${orgId}/send-invite`, { method: "POST" }), t("invite.failed"))
    if (!outcome.ok) { setInviteError(outcome.error); setInviteSent("error"); return }
    // Sending rotates the token (#269): the link on screen must be the new one, or it is dead —
    // whether or not the email itself went out.
    const { sent, emailError, inviteUrl } = outcome.data
    setResult((r) => (r ? { ...r, inviteUrl } : r))
    setLinkRenewed(true)
    if (!sent) setInviteError(t("invite.renewed", { error: emailError ?? t("invite.notSent") }))
    setInviteSent(sent ? "sent" : "error")
  }

  if (result) {
    return (
      <div className="space-y-5">
        <div>
          <h1 ref={doneHeadingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("done.title")}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {t.rich("done.text", { name: result.orgName, strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <p className="text-sm font-semibold text-blue-900">
            {t("done.link")}
          </p>
          <p className="text-xs text-blue-700">
            {t("done.validity")}
          </p>
          <div className="flex items-center gap-2">
            <input
              readOnly
              aria-label={t("done.linkLabel")}
              value={result.inviteUrl}
              className="flex-1 font-mono text-xs bg-white border border-gray-500 rounded-lg px-3 py-2 text-blue-900 select-all"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              type="button"
              onClick={() => void copyLink(result.inviteUrl)}
              className="text-xs bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 shrink-0"
            >
              {t("done.copy")}
            </button>
          </div>
          <p role="status" className={copied ? "text-xs text-blue-900" : "sr-only"}>{copied}</p>
          {linkRenewed && <p aria-hidden="true" className="text-xs text-blue-900">{RESENT_LINK_NOTICE}</p>}
          <div className="pt-1 space-y-2">
            <p role="status" className={inviteSent === "sent" ? "text-sm text-green-800 font-medium" : "sr-only"}>{inviteSent === "sent" ? t("invite.sentNotice", { notice: RESENT_LINK_NOTICE }) : ""}</p>
            <p role="alert" className={inviteSent === "error" ? "text-sm text-red-800" : "sr-only"}>{inviteSent === "error" ? t("invite.retryOrCopy", { error: inviteError ?? t("invite.sendFailed") }) : ""}</p>
            {/* Stays mounted once sent so the focus does not fall off the page. */}
            <button
              type="button"
              aria-disabled={inviteSent === "sending" || inviteSent === "sent" || undefined}
              onClick={() => void sendInvite(result.orgId)}
              className={`text-sm ${inviteSent === "sent" ? "text-gray-600" : "text-blue-700 underline hover:text-blue-900"} aria-disabled:cursor-default`}
            >
              {inviteSent === "sending" ? t("invite.sending") : inviteSent === "sent" ? t("invite.sent") : inviteSent === "error" ? t("invite.retry") : t("invite.send")}
            </button>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/super-admin/organizations")}
            className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700"
          >
            {t("done.back")}
          </button>
          <button
            type="button"
            onClick={() => {
              setResult(null)
              setName("")
              setAdminEmail("")
              setAdminName("")
              setInviteSent("idle")
              setInviteError(null)
              setLinkRenewed(false)
              reset()
            }}
            className="text-sm px-4 py-2 text-gray-600 hover:text-gray-900 border border-gray-200 rounded-xl"
          >
            {t("done.another")}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">{t("title")}</h1>
        <p className="text-sm text-gray-500 mt-1">
          {t("intro")}
        </p>
      </div>

      <form onSubmit={submit} noValidate className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 max-w-lg">
        <p aria-hidden="true" className="text-xs text-gray-600">{t("required")}</p>
        <div>
          <p className="text-xs font-semibold text-gray-600 mb-3">{t("organisation.title")}</p>
          <Field
            id={`${id}-name`}
            label={t("organisation.name")}
            required
            value={name}
            onChange={setName}
            placeholder={t("organisation.example")}
            invalid={isInvalid("name")}
            errorId={`${id}-error`}
          />
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-600 mb-3">{t("admin.title")}</p>
          <div className="space-y-3">
            <Field
              id={`${id}-adminName`}
              label={t("admin.name")}
              required
              value={adminName}
              onChange={setAdminName}
              placeholder={t("admin.nameExample")}
              invalid={isInvalid("adminName")}
              errorId={`${id}-error`}
            />
            <Field
              id={`${id}-adminEmail`}
              label={t("admin.email")}
              type="email"
              required
              value={adminEmail}
              onChange={setAdminEmail}
              placeholder={t("admin.emailExample")}
              invalid={isInvalid("adminEmail")}
              errorId={`${id}-error`}
            />
          </div>
        </div>

        <FormStatus error={error} errorId={`${id}-error`} quiet={quiet} alertShown={alertShown} />

        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.push("/super-admin/organizations")}
            className="text-sm px-4 py-2 text-gray-600 hover:text-gray-900"
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            aria-disabled={submitting || undefined}
            className="bg-blue-600 text-white text-sm px-4 py-2 rounded-xl font-medium hover:bg-blue-700 aria-disabled:cursor-wait"
          >
            {submitting ? t("creating") : t("create")}
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
  invalid,
  errorId,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
  placeholder?: string
  invalid?: true
  errorId?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-gray-700 mb-1">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        aria-required={required || undefined}
        className="w-full border border-gray-500 rounded-lg px-3 py-1.5 text-sm placeholder:text-gray-500"
      />
    </div>
  )
}
