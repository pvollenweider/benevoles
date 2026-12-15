# Connecteur MCP : cadrage (lot 0)

Ticket : #1742. Branche de travail : `feat/mcp-connector` (rien sur `main` sans accord explicite du mainteneur). État au 15 décembre 2026.

## Adéquation avec `PRODUCT.md`

- Le connecteur sert les capacités essentielles existantes, sans en ajouter : « voir immédiatement où il manque du monde », « disposer d'un planning fiable », préparer les messages. Il entre dans la règle « la boucle centrale d'abord ».
- « Affectation et publication des bénévoles sans validation explicite de l'organisation » est volontairement pas construit : le connecteur ne publie rien, il prépare des brouillons validés dans l'interface.
- « Des dizaines de rôles et de permissions » est volontairement pas construit : les droits du connecteur restent peu nombreux (cinq au plus) et ne créent pas de nouveaux rôles ; ils restreignent seulement ce qu'un utilisateur existant délègue à un assistant.
- Aucun amendement de `PRODUCT.md` n'est nécessaire à ce stade.

## Spécification MCP de référence

Version en vigueur lue le 15 décembre 2026 : **2026-07-28** (pages « Authorization » et « Security Best Practices »). À relire avant chaque lot.

Exigences pour benevol.app comme serveur de ressources :

- Métadonnées de ressource protégée (RFC 9728) **obligatoires** ; le client y découvre le serveur d'autorisation.
- Réponse 401 avec `WWW-Authenticate: Bearer resource_metadata="…"`, et le `scope` attendu.
- Le serveur d'autorisation publie ses métadonnées (RFC 8414 ou OpenID Connect Discovery).
- Validation de l'audience du jeton (RFC 8707) : le client envoie `resource` à l'autorisation et à l'échange de code ; un jeton émis pour une autre ressource est refusé.
- **Aucun relais de jeton** : le serveur n'accepte que des jetons émis pour lui-même.
- Jeton dans l'en-tête `Authorization: Bearer` à chaque requête, jamais dans l'URL.
- Droit insuffisant : 403 avec `error="insufficient_scope"`, `scope` et `resource_metadata` ; le client redemande l'autorisation avec l'union des droits (« step-up »).
- `scopes_supported` minimal, pas de droit fourre-tout, pas de `offline_access`.
- Le serveur d'autorisation devrait renvoyer `iss` (RFC 9207).
- PKCE : hérité d'OAuth 2.1 ; nous l'exigeons en S256.

Enregistrement des clients :

- **Documents de métadonnées de client (CIMD)** : recommandés (SHOULD) pour le serveur d'autorisation et les clients. L'identifiant du client est une URL HTTPS qui sert ses métadonnées. Conséquence : notre serveur d'autorisation va chercher une URL fournie par un tiers, donc protection contre le SSRF obligatoire (HTTPS seul, plages privées et locales bloquées, redirections contrôlées, délai et taille plafonnés).
- Préenregistrement : possible pour quelques clients connus.
- Enregistrement dynamique (DCR) : **déprécié**, gardé pour compatibilité. Ne pas l'implémenter, sauf si le prototype montre qu'un client important ne sait rien faire d'autre.

Protocole sans état : pas d'identifiant de session à protéger ; chaque requête est authentifiée seule. Un éventuel identifiant d'état n'est jamais une preuve d'identité.

Bonnes pratiques retenues : consentement par client, correspondance exacte de `redirect_uri`, cookies de consentement `__Host-` avec `Secure`, `HttpOnly`, `SameSite=Lax`.

## Briques logicielles (versions au 15 décembre 2026, à revérifier)

- `@modelcontextprotocol/sdk` 1.32.2 : serveur MCP, transport HTTP.
- Serveur d'autorisation : à choisir au prototype. Candidats : `oidc-provider` 9.x (complet, certifié OpenID, plus lourd à intégrer) ou un composant léger écrit pour nos seuls besoins (code d'autorisation + PKCE + CIMD + rafraîchissement). Critère : moins de code de sécurité écrit à la main, mais une surface que l'on comprend entièrement.
- next-auth reste la connexion de l'organisateur ; il n'est pas un fournisseur OAuth.

## Architecture

Serveur MCP dans l'application Next.js, sur une route dédiée, appelant les fonctions métier existantes avec le client limité à l'organisation. Garde dédié aux appels « Bearer » (`auth-guard.ts` ne convient pas). Journal d'accès dédié (`event-log.ts` ne convient pas). Interrupteurs par organisation et global, distincts de la bêta (qui ne filtre que les nouvelles adoptions).

## Décisions prises au lot 0

| Sujet | Décision |
|---|---|
| Échec du journal d'accès | L'appel échoue (fail-closed) |
| Conservation du journal d'accès | 365 jours après l'appel, puis suppression par le nettoyage quotidien ; effacé avec l'organisation. Même durée que les journaux d'accès du proxy et le journal des décisions de l'opérateur (`docs/retention.md`), dans la fourchette de 6 mois à 1 an recommandée par la CNIL pour les journaux de traçabilité. Aucune adresse IP n'y est enregistrée (le client est identifié par son identifiant OAuth). Décision du mainteneur du 15 décembre 2026 (« selon les normes standard et compatible avec nos CGU »). À ajouter dans `src/lib/retention.ts` (source unique, vérifiée par un test) au lot 3 |
| Contenu du journal | Outil, organisation, utilisateur, client, nombre d'éléments, horodatage ; jamais le contenu des réponses |
| Enregistrement des clients | CIMD, plus préenregistrement si nécessaire ; pas de DCR |
| Droits | `read:events`, `read:registrations`, `read:contacts`, `read:answers`, `draft:messages` |

## Prochaine étape

Prototype jetable (sur une base de test, jamais en production) : un outil protégé, connecté à deux ou trois clients réels, pour vérifier ce qu'ils supportent (CIMD, métadonnées, rafraîchissement, step-up) avant de figer l'autorisation.
