# syntax=docker/dockerfile:1
# check=skip=SecretsUsedInArgOrEnv

# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

# ── Stage 1 : dépendances app ────────────────────────────────────────────────
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

# ── Stage 2 : prisma CLI avec toutes ses dépendances (engines inclus) ─────────
# Arbre verrouillé (docker/prisma-cli/package-lock.json) : `npm install prisma@x` sans lockfile
# résolvait les dépendances transitives au jour du build, et ce dossier est copié par-dessus
# node_modules de l'image finale. Version vérifiée par src/lib/__tests__/docker-prisma-cli.test.ts.
FROM node:26-alpine AS prisma-cli
WORKDIR /prisma
COPY docker/prisma-cli/package.json docker/prisma-cli/package-lock.json ./
RUN npm ci \
    --legacy-peer-deps \
    --no-fund \
    --no-audit

# ── Stage 3 : build Next.js ──────────────────────────────────────────────────
FROM node:26-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .
# COPY keeps the checkout's permissions: made under « umask 077 », its files would be unreadable to
# the user that runs the application.
RUN find . -path ./node_modules -prune -o -exec chmod a+rX {} +
# doc-lastmod.json n'existe que si deploy.yml l'a écrit : sans lui, un objet vide (pas de lastmod
# dans le sitemap) plutôt qu'un COPY qui échoue dans l'étape runner.
RUN [ -f doc-lastmod.json ] || echo '{}' > doc-lastmod.json

ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=postgresql://build:build@localhost/build
ENV AUTH_SECRET=build-placeholder-secret-32-characters-min

# NEXT_PUBLIC_SENTRY_DSN is a public value baked into the browser bundle
ARG NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
# Domains where the browser SDK runs (#1335, src/lib/sentry-client-loader.ts); empty: any host
ARG NEXT_PUBLIC_SENTRY_ALLOWED_HOSTS
ENV NEXT_PUBLIC_SENTRY_ALLOWED_HOSTS=$NEXT_PUBLIC_SENTRY_ALLOWED_HOSTS
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA

# SENTRY_AUTH_TOKEN is only needed at build time for source-map upload;
# use --mount=type=secret so it never appears in image layers or history.
# .next/cache (Turbopack's build cache, ~350 MB) is removed in the same layer: no later build reads
# it (each one starts from a fresh layer) and the runner stage does not copy it, but deploy.yml's
# BuildKit cache export (mode=max) uploaded it to the GitHub Actions cache on every deploy.
# The heap limit is set for this step only: on a server with 8 GB or less, Node picks about 2 GB by
# itself and the type check of the build stops on « JavaScript heap out of memory ».
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
    npx prisma generate && NODE_OPTIONS=--max-old-space-size=4096 npm run build && rm -rf .next/cache

# ── Stage 4 : runner ─────────────────────────────────────────────────────────
FROM node:26-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Everything copied below belongs to root and is only readable by the runtime user (nextjs): no
# COPY carries --chown, so code running in the server cannot rewrite the application
# (src/lib/__tests__/docker-app-ownership.test.ts). The few paths the server writes are created
# after the copies, further down.
# App Next.js standalone
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Schéma et migrations Prisma
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

# Guides utilisateur, rendus par /doc — fs.readFileSync() à la requête, hors du tracing
# automatique de `output: "standalone"`, donc copiés explicitement comme prisma/ ci-dessus.
COPY --from=builder /app/content/guide/GUIDE_ADMIN.md ./content/guide/GUIDE_ADMIN.md
COPY --from=builder /app/content/guide/GUIDE_BENEVOLE.md ./content/guide/GUIDE_BENEVOLE.md
COPY --from=builder /app/content/pages/FEATURES.md ./content/pages/FEATURES.md
COPY --from=builder /app/content/pages/CATALOGUE.md ./content/pages/CATALOGUE.md
COPY --from=builder /app/content/pages/LOGICIEL-PLANNING-BENEVOLES.md ./content/pages/LOGICIEL-PLANNING-BENEVOLES.md
# Pages « Pour qui ? » (#872), tarifs (#950) et questions de l'accueil (#951).
COPY --from=builder /app/content/pages/POUR-QUI.md ./content/pages/POUR-QUI.md
COPY --from=builder /app/content/pages/BENEVOLES-FETE-DE-VILLAGE.md ./content/pages/BENEVOLES-FETE-DE-VILLAGE.md
COPY --from=builder /app/content/pages/BENEVOLES-FESTIVAL.md ./content/pages/BENEVOLES-FESTIVAL.md
COPY --from=builder /app/content/pages/BENEVOLES-MANIFESTATION-SPORTIVE.md ./content/pages/BENEVOLES-MANIFESTATION-SPORTIVE.md
COPY --from=builder /app/content/pages/BENEVOLES-MAIRIE-COMMUNE.md ./content/pages/BENEVOLES-MAIRIE-COMMUNE.md
COPY --from=builder /app/content/pages/PLANNING-PERMANENCES-BENEVOLES.md ./content/pages/PLANNING-PERMANENCES-BENEVOLES.md
COPY --from=builder /app/content/pages/TARIFS.md ./content/pages/TARIFS.md
# Tableur et groupe de discussion, ou outil dédié ? (#871).
COPY --from=builder /app/content/pages/TABLEUR-OU-OUTIL-DEDIE.md ./content/pages/TABLEUR-OU-OUTIL-DEDIE.md
# Manifeste (#1259).
COPY --from=builder /app/content/pages/MANIFESTE.md ./content/pages/MANIFESTE.md
# Citer benevol.app (#1323).
COPY --from=builder /app/content/pages/CITER.md ./content/pages/CITER.md
# Logiciel libre (#1326).
COPY --from=builder /app/content/pages/LOGICIEL-LIBRE-BENEVOLES.md ./content/pages/LOGICIEL-LIBRE-BENEVOLES.md
# Se former en une heure (2026-11-28).
COPY --from=builder /app/content/pages/SE-FORMER.md ./content/pages/SE-FORMER.md
# Continuité du service (#1357).
COPY --from=builder /app/content/pages/CONTINUITE-DU-SERVICE.md ./content/pages/CONTINUITE-DU-SERVICE.md
COPY --from=builder /app/content/pages/FAQ-ACCUEIL.md ./content/pages/FAQ-ACCUEIL.md
COPY --from=builder /app/content/pages/ACCESSIBILITE.md ./content/pages/ACCESSIBILITE.md
COPY --from=builder /app/content/legal/ACCORD-SOUS-TRAITANCE.md ./content/legal/ACCORD-SOUS-TRAITANCE.md
COPY --from=builder /app/content/legal/SOUS-TRAITANTS.md ./content/legal/SOUS-TRAITANTS.md
# Site public en anglais (#1981) : content/en/, même rangement que les sources françaises.
COPY --from=builder /app/content/en ./content/en
COPY --from=builder /app/CHANGELOG.md ./CHANGELOG.md
# Blog (#944) : content/blog/<date>-<slug>.md, lu de la même façon par /blog et son flux.
COPY --from=builder /app/content/blog ./content/blog
# Guides pratiques (#1258) : content/ressources/<slug>.md et l'introduction de /ressources.
COPY --from=builder /app/content/ressources ./content/ressources
COPY --from=builder /app/content/pages/RESSOURCES.md ./content/pages/RESSOURCES.md
# Documentation par tâche (#649) : content/guide/<slug>.md, lue de la même façon par /doc/<slug>.
COPY --from=builder /app/content/guide ./content/guide
# Date du dernier commit de chacune de ces sources (lastmod du sitemap), écrite par
# scripts/doc-lastmod.mjs dans deploy.yml avant le build ; `{}` pour un build local (étape builder).
COPY --from=builder /app/doc-lastmod.json ./doc-lastmod.json

# Catalogue vidéo (#644) : src/lib/video-catalog.ts lit ces fichiers avec fs, hors du tracing de
# `output: "standalone"`, comme les guides ci-dessus. Le reste de videos/ (tools, assets, output)
# est exclu de l'image par .dockerignore.
COPY --from=builder /app/videos/catalog.json ./videos/catalog.json
# Durée réelle, taille et affiches des rendus publiés (videos/tools/posters.ts).
COPY --from=builder /app/videos/renders.json ./videos/renders.json
COPY --from=builder /app/videos/manifests ./videos/manifests
# Textes et sous-titres anglais (#1981, src/lib/video-languages.ts).
COPY --from=builder /app/videos/en ./videos/en
COPY --from=builder /app/videos/scripts ./videos/scripts
COPY --from=builder /app/videos/MASTERCLASS_PLAN.md ./videos/MASTERCLASS_PLAN.md

# Warm-up of a new server before it takes traffic (docker-entrypoint.sh, src/lib/readiness.ts):
# plain Node, no dependency.
COPY --from=builder /app/scripts/warmup.mjs ./scripts/warmup.mjs
# Database URL built from POSTGRES_* when DATABASE_URL is not set (docker-entrypoint.sh, Compose).
COPY --from=builder /app/scripts/database-url.mjs ./scripts/database-url.mjs

# Merge prisma CLI (+ toutes ses deps) dans node_modules
# Appeler index.js directement préserve __dirname = node_modules/prisma/build/
# ce qui permet de trouver prisma_schema_build_bg.wasm et tous les modules
COPY --from=prisma-cli /prisma/node_modules/. ./node_modules/
# Le symlink .bin/prisma pointe vers prisma/build/index.js — écrire dessus corromprait le JS.
# On le supprime et on crée un vrai wrapper shell.
RUN rm -f ./node_modules/.bin/prisma \
 && echo '#!/bin/sh' > ./node_modules/.bin/prisma \
 && echo 'exec node /app/node_modules/prisma/build/index.js "$@"' >> ./node_modules/.bin/prisma \
 && chmod +x ./node_modules/.bin/prisma

# Script d'entrée
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# The only paths under /app the server writes, measured with `docker diff` on a running container:
# .next/cache (optimised images, bounded by images.maximumDiskCacheSize in next.config.ts) and
# .next/server/route-cache (Next.js copies there the static routes built into the image, the first
# time each is asked). Both are empty in the image and belong to nextjs, so the image also runs
# without any volume (Docker Compose). In Kubernetes each is an emptyDir, with /tmp, over a
# read-only root filesystem (k8s/deployment.yaml).
RUN mkdir -p .next/cache .next/server/route-cache \
 && chown nextjs:nodejs .next/cache .next/server/route-cache

USER nextjs
EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
