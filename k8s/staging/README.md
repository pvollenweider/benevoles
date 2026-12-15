# Staging : https://staging.benevol.app

Environnement de test sur le serveur de production, isolé de la production. Mis en place le 15 décembre 2026 pour le connecteur MCP (#1742), utilisable pour toute branche.

## Règles

- **Données fictives seulement**, créées par les scripts du dépôt (`prisma/seed.ts`, `scripts/seed-demo.ts`). Jamais une copie de la production.
- **Aucun email envoyé** : pas de réglages SMTP. Pas de Sentry, pas de ntfy, pas de sauvegarde.
- **Isolé** : espace de noms `benevoles-staging`, sa propre base, ses propres secrets (jamais ceux de la production), sa propre politique réseau (`networkpolicy.yaml`) ; les politiques de la production refusent déjà tout ce qui ne vient pas de Traefik.
- **Non indexé** : en-tête `X-Robots-Tag: noindex, nofollow` sur chaque réponse ; inscription libre coupée (`SIGNUP=off`).
- **Petites limites** de processeur et de mémoire, pour ne pas gêner la production.

## Construire et déployer une branche

1. Mettre la branche à tester sur la branche `staging` du dépôt (par le mainteneur), ou lancer l'action « Staging image » à la main. L'action `.github/workflows/staging-image.yml` construit l'image `ghcr.io/pvollenweider/benevoles:staging-<commit>` (et `:staging`), sans les secrets de construction de la production.
2. Déployer : `kubectl -n benevoles-staging set image deployment/benevoles-app app=ghcr.io/pvollenweider/benevoles:staging-<commit>` puis `kubectl -n benevoles-staging rollout status deployment/benevoles-app`. Les migrations tournent au démarrage. Toujours changer l'étiquette : le déploiement est figé sur `staging-<commit>`, un simple `rollout restart` relance l'ancienne image.

## Mise en place (une fois)

1. `kubectl apply -f k8s/staging/namespace.yaml`
2. Secret `staging-secret` (clés `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`), généré à part, jamais copié de la production, jamais affiché.
3. `kubectl apply -f k8s/staging/networkpolicy.yaml -f k8s/staging/postgres.yaml -f k8s/staging/app.yaml -f k8s/staging/ingressroute.yaml`
4. Données : redirection de port vers la base du staging, puis `prisma/seed.ts` et `scripts/seed-demo.ts` avec `NODE_ENV=production` et des mots de passe de test.

## Retirer le staging

`kubectl delete namespace benevoles-staging` (base comprise). La production n'est pas touchée.
