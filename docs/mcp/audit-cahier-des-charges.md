# Audit indépendant du connecteur des assistants IA (#1742) : cahier des charges

À remettre à l'auditeur avec l'accès au dépôt (branche `feat/mcp-connector`) et au staging. Les identifiants de test sont transmis à part, jamais par ce document.

## Contexte

benevol.app est un logiciel libre (AGPL) de planning des bénévoles pour les associations, hébergé sur un serveur k3s unique. Le connecteur permet à un organisateur d'autoriser un assistant IA compatible MCP (Claude, par exemple) à lire les données de son organisation en son nom. Il est en bêta : un propriétaire ne peut l'activer que si l'opérateur a ouvert la fonction et que l'organisation a rejoint la bêta.

## Périmètre

1. **Autorisation OAuth 2.1** (`src/lib/mcp-oauth*.ts`, `src/lib/mcp-authorize.ts`, `src/lib/mcp-client-metadata.ts`, `src/app/api/oauth/*`, `src/app/.well-known/*`, page de consentement `src/app/admin/assistants/autoriser/`, `src/app/api/admin/mcp/*`) :
   - PKCE S256, codes à usage unique de 60 s, liaison à la redirection et à la ressource (RFC 8707), `iss` (RFC 9207) ;
   - documents de métadonnées des clients (CIMD) : récupération sous garde SSRF (résolution DNS contrôlée, adresses interdites, taille et délai bornés, pas de redirection) ;
   - clients préenregistrés par l'opérateur (`MCP_PREREGISTERED_CLIENTS`) ;
   - rotation des jetons de renouvellement, détection de réutilisation, révocation de famille, âge maximal de 90 jours ;
   - consentement : protection CSRF (Origin, Sec-Fetch-Site, Referer), refus du super admin, cadre interdit.
2. **Serveur MCP organisateur** (`src/app/api/mcp/route.ts`, `src/lib/mcp-organiser-*.ts`) :
   - isolation entre organisations (client Prisma limité à l'organisation du jeton) ;
   - portées et réglages du propriétaire (données personnelles) revérifiés à chaque appel ;
   - plafond quotidien d'éléments par organisation (réservation sous verrou), limites de débit ;
   - textes écrits par des bénévoles (commentaires, réponses libres) marqués non fiables : résistance à l'injection d'instructions ;
   - aucune fuite d'erreur interne, journal d'accès sans contenu ni adresse IP.
3. **Connecteur public de documentation** (`src/app/api/mcp/docs/route.ts`, `src/lib/mcp-public*.ts`) : lecture seule des pages publiques.
4. **Données et rétention** : modèles `McpGrant`, `McpAuthCode`, `McpToken`, `McpAccessLog` (empreintes seulement), purge à 365 jours, anonymisation.

Hors périmètre : le reste de l'application (audité séparément), l'infrastructure du serveur, le fournisseur de l'assistant.

## Ce qui a déjà été fait

- Modèle de menace STRIDE et analyse d'impact courte : `docs/mcp/modele-de-menace.md`.
- Revues de sécurité internes des lots 2 et 3 (17 constats corrigés), analyse statique, scan des dépendances et des secrets.
- Pentest interne sur le staging (22 contrôles) et campagne de 40 questions avec un vrai client : `docs/mcp/pentest-2026-12-15.md`, script `prototype/mcp/pentest-staging.mjs`.
- Revue de sécurité statique ciblée du 16 décembre, trois constats corrigés, F1 prouvé avant et après sur le staging : `docs/mcp/revue-securite-2026-12-16.md`, journaux dans `docs/mcp/preuves/`. Ses conclusions « rien trouvé » viennent de la lecture du code ; le pentest du 15 décembre a couvert ces points en dynamique.

- Audit interne du 16 décembre (relecture indépendante du code et 40 contrôles dynamiques), A1 à A4 corrigés et vérifiés sur le staging : constats dans `docs/mcp/audit-interne-2026-12-16.md`, corrections de A3 et A4, preuves et cas non couverts dans `docs/mcp/pentest-2026-12-15.md`.

L'auditeur est libre de refaire ou contredire ces travaux.

## Attendus

- Revue de code ciblée du périmètre et tests dynamiques sur le staging (`https://staging.benevol.app`, données fictives, aucun courriel envoyé).
- Pour chaque constat : description, scénario reproductible, gravité (CVSS 3.1 ou 4.0), correction proposée.
- Un rapport final, et une contre-vérification après correction.

## Règles

- Staging uniquement ; aucun test sur la production (`www.benevol.app`) ni sur les autres sites hébergés sur le même serveur.
- Pas de déni de service ni de test de charge au-delà des limites de débit déjà en place.
- Comptes de test fournis : propriétaire et organisateur de deux organisations fictives, super admin.

## À fixer par le propriétaire

Auditeur, budget, dates, et canal de transmission des identifiants.
