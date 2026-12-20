// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { redirect } from "next/navigation"
import Link from "next/link"
import { requestSession } from "@/lib/request-session"
import McpConsentForm from "@/components/admin/McpConsentForm"
import { FRONT_DESK_HOME } from "@/lib/front-desk-pages"
import { checkAuthorizeRequest, single, type AuthorizeParams } from "@/lib/mcp-authorize"
import { clientPublisher } from "@/lib/mcp-client-metadata"
import { siteName } from "@/lib/site"
import { mcpEndpoints } from "@/lib/mcp-http"
import { MCP_SCOPE_LABELS, consentScopes, keptScopes, scopesAllowedByOrganisation } from "@/lib/mcp-oauth"
import { mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
import { hasLevel, isFrontDeskRole, isOwnerRole } from "@/lib/permissions"
// Reads the Organization row of the session (not a tenant-scoped model).
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"
export const metadata = { title: "Autoriser un assistant IA", robots: { index: false } }

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const KEYS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "scope", "state", "resource"] as const

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-xl space-y-5">
      <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">Autoriser un assistant IA</h1>
      {children}
    </div>
  )
}

function Problem({ message, settingsLink = false }: { message: string; settingsLink?: boolean }) {
  return (
    <Frame>
      <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
        <p className="text-sm text-gray-800">{message}</p>
        {settingsLink && <p className="text-sm"><Link href="/admin/settings/assistants" className={linkClass}>Paramètres des assistants IA</Link></p>}
        <p className="text-sm text-gray-600">Vous pouvez fermer cette page.</p>
      </div>
    </Frame>
  )
}

/**
 * The authorisation endpoint of the organiser MCP connector (#1742, lot 2): an organiser, signed in
 * (the proxy sends anyone else to the login page and back here), sees which assistant asks, for
 * which organisation, and what it would be allowed to do, then allows or refuses.
 */
export default async function AuthorizeAssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (isFrontDeskRole(session.user.role)) redirect(FRONT_DESK_HOME)
  if (session.user.role === "super_admin" || !hasLevel(session.user.role, "organizer") || !session.user.organizationId) {
    return <Problem message="Seul un organisateur d'une organisation peut autoriser un assistant." />
  }
  if (!(await mcpGloballyEnabled())) return <Problem message="Les assistants IA ne sont pas disponibles sur ce service." />

  const org = await prisma.organization.findUnique({ where: { id: session.user.organizationId }, select: { name: true, active: true, mcpEnabled: true, mcpPersonalDataAllowed: true } })
  if (!org?.active) return <Problem message="Votre organisation n'est pas active." />
  if (!org.mcpEnabled) {
    return isOwnerRole(session.user.role)
      ? <Problem message="Les assistants IA sont désactivés pour votre organisation. Vous pouvez les activer dans les paramètres, puis recommencer depuis votre assistant." settingsLink />
      : <Problem message="Les assistants IA sont désactivés pour votre organisation. Un propriétaire peut les activer dans les paramètres." />
  }

  const raw = await searchParams
  const params: AuthorizeParams = {}
  for (const key of KEYS) {
    const value = single(raw[key])
    if (value !== undefined) params[key] = value
  }
  const e = mcpEndpoints()
  const check = await checkAuthorizeRequest(params, e.resource, e.issuer)
  if (check.kind === "show-error") return <Problem message={check.message} />
  // RFC 9700 §4.11.2: an error is never an automatic redirect to an address a third party chose.
  // It is shown here, with a link back that the organiser follows only if they want to.
  if (check.kind === "redirect") {
    const back = new URL(check.to)
    return (
      <Frame>
        <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
          <p className="text-sm text-gray-800">La demande de cet assistant est incomplète ou n&apos;est pas prise en charge. Il n&apos;a pas été autorisé.</p>
          <p className="text-sm"><a href={back.toString()} className={linkClass}>Retourner vers {back.host}</a></p>
          <p className="text-sm text-gray-600">Vous pouvez aussi fermer cette page.</p>
        </div>
      </Frame>
    )
  }

  const requested = scopesAllowedByOrganisation(check.scopes, org.mcpPersonalDataAllowed)
  const withheld = check.scopes.length - requested.length
  // What this organiser already gave this assistant stays: the client asks only for what it needs now.
  const earlier = session.user.id ? await prisma.mcpGrant.findUnique({ where: { adminUserId_clientId: { adminUserId: session.user.id, clientId: check.client.clientId } }, select: { scopes: true } }) : null
  const kept = scopesAllowedByOrganisation(keptScopes(check.scopes, earlier?.scopes ?? []), org.mcpPersonalDataAllowed)
  const scopes = consentScopes(requested, kept, kept)
  if (scopes.length === 0) {
    return <Problem message="Cet assistant ne demande que l'accès aux coordonnées ou aux réponses des bénévoles, que votre organisation n'autorise pas. Il n'a pas été autorisé." />
  }
  const clientHost = clientPublisher(check.client.clientId)
  const returnHost = new URL(check.redirectUri).host

  return (
    <Frame>
      <section aria-labelledby="consent-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-5">
        <div className="space-y-1">
          <h2 id="consent-heading" className="text-base font-semibold text-gray-900">{check.client.clientName} demande à accéder à {org.name}</h2>
          <p className="text-sm text-gray-600">
            {clientHost
              ? <>Nom déclaré par l&apos;assistant, publié par <strong className="font-semibold text-gray-900">{clientHost}</strong>.</>
              : <>Assistant enregistré par l&apos;administrateur de {siteName()}.</>}{" "}
            Il agira en votre nom, {session.user.name}.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-gray-900">Ce qu&apos;il pourra faire</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-800">
            {scopes.map((s) => <li key={s}>{MCP_SCOPE_LABELS[s]}{kept.includes(s) && <span className="text-gray-600"> (déjà autorisé)</span>}</li>)}
          </ul>
          {kept.length > 0 && (
            <p className="mt-2 text-sm text-gray-600">Ce qui est marqué «&nbsp;déjà autorisé&nbsp;» lui a été donné avant : il le garde. Pour le lui enlever, cliquez d&apos;abord «&nbsp;Retirer l&apos;accès&nbsp;» dans les paramètres des assistants IA (lien plus bas), puis autorisez-le de nouveau.</p>
          )}
          {withheld > 0 && (
            <p className="mt-2 text-sm text-gray-600">Il demandait aussi les coordonnées ou les réponses des bénévoles : votre organisation ne les autorise pas, elles ne lui seront pas données.</p>
          )}
          <p className="mt-2 text-sm text-gray-600">Il ne pourra rien envoyer, rien supprimer, ni changer vos paramètres.</p>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Ce que l&apos;assistant lit part chez le fournisseur de cet assistant. N&apos;autorisez qu&apos;un assistant que votre organisation a choisi d&apos;utiliser.
        </div>

        <p className="text-sm text-gray-600">
          Après votre réponse, vous serez renvoyé vers <strong className="font-semibold text-gray-900">{returnHost}</strong>. Vous pourrez retirer cet accès à tout moment dans{" "}
          <Link href="/admin/settings/assistants" className={linkClass}>les paramètres des assistants IA</Link>.
        </p>

        <McpConsentForm params={params} kept={kept} clientName={check.client.clientName} returnHost={returnHost} />
      </section>
    </Frame>
  )
}
