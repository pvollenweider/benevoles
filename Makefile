# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

# Bénévoles — tâches de développement.
# Usage : `make` (équivalent à `make help`).

.PHONY: help sonar-up sonar-down sonar-reset sonar maintenance dev dev-up dev-down dev-logs dev-reset dev-setup db-generate db-migrate db-seed db-studio test lint knip typecheck install e2e e2e-up e2e-down e2e-setup video-up video-down video-setup video-seed video-server video videos video-publish video-media-serve test-offsite-backup restore-test-offsite

DEFAULT_GOAL := help

# ── Aide ─────────────────────────────────────────────────────────────────────

help: ## Affiche cette aide
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

# ── Setup initial ─────────────────────────────────────────────────────────────

dev-setup: ## Setup complet : .env, deps, postgres, migrations, seed
	@if [ ! -f .env ]; then \
		echo "→ Copie .env.development.example → .env"; \
		cp .env.development.example .env; \
	fi
	@if ! grep -q '^AUTH_SECRET=".\+"' .env; then \
		SECRET=$$(openssl rand -base64 48 | tr -d '\n='); \
		if [ "$$(uname)" = "Darwin" ]; then \
			sed -i '' "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" .env; \
		else \
			sed -i "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" .env; \
		fi; \
		echo "→ AUTH_SECRET généré"; \
	fi
	@if ! grep -q '^TOKEN_ENCRYPTION_KEY=".\+"' .env; then \
		grep -v '^TOKEN_ENCRYPTION_KEY=' .env > .env.tmp; mv .env.tmp .env; \
		echo "TOKEN_ENCRYPTION_KEY=\"$$(openssl rand -base64 32 | tr -d '\n')\"" >> .env; \
		echo "→ TOKEN_ENCRYPTION_KEY générée (chiffrement des liens et du second facteur)"; \
	fi
	@$(MAKE) install
	@$(MAKE) db-generate
	@$(MAKE) dev-up
	@echo "→ Attente de PostgreSQL…"
	@until docker exec benevoles_postgres_dev pg_isready -U benevoles >/dev/null 2>&1; do sleep 0.5; done
	@$(MAKE) db-migrate
	@$(MAKE) db-seed
	@echo ""
	@echo "✅ Prêt ! Lance \`make dev\` pour démarrer le serveur."
	@echo "   • App :     http://localhost:3000"
	@echo "   • Admin :   http://localhost:3000/admin"
	@echo "   • Mailpit : http://localhost:8025"

install: ## Installe les dépendances npm
	npm install --legacy-peer-deps

# ── Stack docker ──────────────────────────────────────────────────────────────

dev-up: ## Démarre postgres + mailpit (docker-compose.dev.yml)
	docker compose -f docker-compose.dev.yml up -d

dev-down: ## Stoppe la stack dev
	docker compose -f docker-compose.dev.yml down

dev-logs: ## Suit les logs des services dev
	docker compose -f docker-compose.dev.yml logs -f

dev-reset: ## ⚠ Supprime la DB locale (volume) et redémarre tout (deps + migrations + seed)
	@$(MAKE) install
	docker compose -f docker-compose.dev.yml down -v
	docker compose -f docker-compose.dev.yml up -d
	@echo "→ Attente de PostgreSQL…"
	@until docker exec benevoles_postgres_dev pg_isready -U benevoles >/dev/null 2>&1; do sleep 0.5; done
	@$(MAKE) db-generate
	@$(MAKE) db-migrate
	@$(MAKE) db-seed

# ── App ───────────────────────────────────────────────────────────────────────

dev: ## Lance le serveur Next.js en dev
	npm run dev

# ── Base de données ──────────────────────────────────────────────────────────
# Prisma 7 (avec prisma.config.ts) ne charge pas .env automatiquement.
# Ces commandes utilisent --env-file pour le faire explicitement.

db-generate: ## Génère le client Prisma (src/generated/prisma)
	node --env-file=.env node_modules/.bin/prisma generate

db-migrate: ## Applique les migrations Prisma
	node --env-file=.env node_modules/.bin/prisma migrate deploy

db-seed: ## Crée le compte admin + données démo
	node --env-file=.env node_modules/.bin/prisma db seed

db-studio: ## Ouvre Prisma Studio (http://localhost:5555)
	node --env-file=.env node_modules/.bin/prisma studio

# ── e2e (Playwright) ──────────────────────────────────────────────────────────
# Stack isolée de dev-up : ports 5433/1026/8026, jamais la DB/mailbox perso.
#   make e2e-up && make e2e-setup && make e2e   # première fois
#   make e2e                                    # relances suivantes (stack déjà up)
#   make e2e-down                                # arrête tout (état perdu, pas de volume)

# Pile e2e isolée par dossier de travail (#581) : E2E_SLOT=N (0 à 9) donne ses propres ports
# (3100+10N, 5433+10N, 1026+10N, 8026+10N), son projet compose et ses containers. Sans E2E_SLOT :
# la pile historique (slot 0), celle de la CI.
E2E_SLOT ?= 0
E2E_VARS := $(shell node scripts/e2e-slot.mjs $(E2E_SLOT))
$(foreach v,$(E2E_VARS),$(eval export $(v)))
E2E_ENV_FILE := $(if $(filter 0,$(E2E_SLOT)),.env.e2e,.env.e2e.$(E2E_SLOT))

e2e-up: ## Démarre postgres + mailpit e2e (docker-compose.e2e.yml ; E2E_SLOT=N pour une pile isolée)
	docker compose -f docker-compose.e2e.yml up -d
	@echo "→ Attente de PostgreSQL (e2e, slot $(E2E_SLOT))…"
	@until docker exec $(E2E_PG_CONTAINER) pg_isready -U benevoles >/dev/null 2>&1; do sleep 0.5; done

e2e-down: ## Stoppe la stack e2e (celle du slot E2E_SLOT)
	docker compose -f docker-compose.e2e.yml down

e2e-setup: ## Crée .env.e2e (ou .env.e2e.N) si absent, migre + seed la DB e2e
	@if [ ! -f $(E2E_ENV_FILE) ]; then \
		echo "→ Copie e2e/e2e.env.example → $(E2E_ENV_FILE)"; \
		cp e2e/e2e.env.example $(E2E_ENV_FILE); \
		node scripts/e2e-slot.mjs $(E2E_SLOT) --env | while IFS='=' read -r k v; do \
			grep -v "^$$k=" $(E2E_ENV_FILE) > $(E2E_ENV_FILE).tmp; mv $(E2E_ENV_FILE).tmp $(E2E_ENV_FILE); \
			echo "$$k=\"$$v\"" >> $(E2E_ENV_FILE); \
		done; \
	fi
	@if ! grep -q '^AUTH_SECRET=".\+"' $(E2E_ENV_FILE); then \
		SECRET=$$(openssl rand -base64 48 | tr -d '\n='); \
		if [ "$$(uname)" = "Darwin" ]; then \
			sed -i '' "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" $(E2E_ENV_FILE); \
		else \
			sed -i "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" $(E2E_ENV_FILE); \
		fi; \
		echo "→ AUTH_SECRET (e2e) généré"; \
	fi
	@if ! grep -q '^TOKEN_ENCRYPTION_KEY=".\+"' $(E2E_ENV_FILE); then \
		grep -v '^TOKEN_ENCRYPTION_KEY=' $(E2E_ENV_FILE) > $(E2E_ENV_FILE).tmp; mv $(E2E_ENV_FILE).tmp $(E2E_ENV_FILE); \
		echo "TOKEN_ENCRYPTION_KEY=\"$$(openssl rand -base64 32 | tr -d '\n')\"" >> $(E2E_ENV_FILE); \
		echo "→ TOKEN_ENCRYPTION_KEY (e2e) générée (chiffrement des liens et du second facteur)"; \
	fi
	node --env-file=$(E2E_ENV_FILE) node_modules/.bin/prisma generate
	node --env-file=$(E2E_ENV_FILE) node_modules/.bin/prisma migrate deploy
	node --env-file=$(E2E_ENV_FILE) node_modules/.bin/prisma db seed
	npx playwright install --with-deps chromium

e2e: ## Lance les tests Playwright (stack e2e déjà up + seedée ; ne réutilise pas le serveur d'un autre dossier)
	node scripts/e2e-port-guard.mjs $(E2E_PORT)
	node --env-file=$(E2E_ENV_FILE) node_modules/.bin/playwright test

# ── captures vidéo ───────────────────────────────────────────────────────────
# Stack indépendante : app 43100, postgres 45433, SMTP 41026, Mailpit 48026.

video-up: ## Démarre postgres + mailpit dédiés aux captures vidéo
	docker compose -f docker-compose.video.yml up -d
	@echo "→ Attente de PostgreSQL (vidéo)…"
	@until docker exec benevoles_postgres_video pg_isready -U benevoles >/dev/null 2>&1; do sleep 0.5; done

video-down: ## Stoppe et supprime la stack vidéo jetable
	docker compose -f docker-compose.video.yml down

# Organisateur affiché dans les vidéos (videos/lib/public-hosts.ts) ; prime sur .env.video.e2e.
VIDEO_ADMIN_EMAIL ?= elodie.rochat@example.org

video-setup: ## Initialise la base vidéo avec les données fictives
	@if [ ! -f .env.video.e2e ]; then \
		echo "→ Copie videos/video.env.example → .env.video.e2e"; \
		cp videos/video.env.example .env.video.e2e; \
	fi
	@if ! grep -q '^AUTH_SECRET=".\+"' .env.video.e2e; then \
		SECRET=$$(openssl rand -base64 48 | tr -d '\n='); \
		if [ "$$(uname)" = "Darwin" ]; then \
			sed -i '' "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" .env.video.e2e; \
		else \
			sed -i "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$$SECRET\"|" .env.video.e2e; \
		fi; \
		echo "→ AUTH_SECRET (vidéo) généré"; \
	fi
	node --env-file=.env.video.e2e node_modules/.bin/prisma generate
	node --env-file=.env.video.e2e node_modules/.bin/prisma migrate deploy
	node --env-file=.env.video.e2e --import tsx videos/tools/rename-video-admin.ts
	ORG_ADMIN_EMAIL="$(VIDEO_ADMIN_EMAIL)" node --env-file=.env.video.e2e node_modules/.bin/prisma db seed
	ORG_ADMIN_EMAIL="$(VIDEO_ADMIN_EMAIL)" node --env-file=.env.video.e2e node_modules/.bin/tsx scripts/seed-demo.ts

video-seed: ## Charge un scénario masterclass (SCENARIO=fresh-organization)
	@test -n "$(SCENARIO)" || (echo "SCENARIO est obligatoire"; exit 1)
	ORG_ADMIN_EMAIL="$(VIDEO_ADMIN_EMAIL)" node --env-file=.env.video.e2e node_modules/.bin/tsx scripts/seed-video-scenario.ts "$(SCENARIO)"

video-server: ## Lance l'application vidéo sur http://localhost:43100
	@set -a; . ./.env.video.e2e; set +a; npm run dev -- -p 43100

video: ## Régénère une vidéo par identifiant stable (ID=ORG_FIRST_STEPS)
	@test -n "$(ID)" || (echo "ID est obligatoire"; exit 1)
	npm run video:build -- "$(ID)"

videos: ## Régénère une liste (IDS="ORG_FIRST_STEPS VOLUNTEER_REGISTER") ou tout le catalogue
	npm run video:build -- $(IDS)

# Envoie vers https://medias.benevol.app (k8s/media.yaml) les rendus nouveaux ou modifiés, comparés
# par SHA-256 ; sans APPLY=1, affiche seulement ce qui partirait. Rien n'est jamais supprimé.
video-publish: ## Publie les vidéos nouvelles ou modifiées (KUBE_CONTEXT=… [ID=… | IDS="…"] [POSTERS_ONLY=1] [APPLY=1])
	@test -n "$(KUBE_CONTEXT)" || (echo "KUBE_CONTEXT=<contexte kubectl de production> est obligatoire (kubectl config get-contexts)"; exit 1)
	npm run video:publish -- --context "$(KUBE_CONTEXT)" $(if $(APPLY),--apply) $(if $(POSTERS_ONLY),--posters-only) $(ID) $(IDS)

video-youtube: ## Envoie des vidéos sur la chaîne YouTube, avec sous-titres, vignette et playlists par thème (ID=… | IDS="…" | ALL=1 [EXCEPT="…"]) [PRIVACY=private|unlisted|public] [APPLY=1]
	npm run video:youtube -- $(if $(APPLY),--apply) $(if $(ALL),--all) $(if $(EXCEPT),--except "$(EXCEPT)") $(if $(PRIVACY),--privacy $(PRIVACY)) $(ID) $(IDS)

video-media-serve: ## Sert videos/output en local pour VIDEO_MEDIA_BASE_URL (PORT=4870 par défaut, mêmes en-têtes CORS/Content-Type que k8s/media.yaml)
	node scripts/serve-video-media.mjs

# ── Maintenance (#1533) ───────────────────────────────────────────────────────

# Gèle la plateforme avant une restauration ou un déménagement (page 503, tâches planifiées
# suspendues), puis la rouvre. Sans ON ni OFF : affiche l'état. Sans APPLY=1 : affiche seulement ce
# qui serait fait. Rien n'est jamais supprimé. Procédure : docs/deploiement.md.
maintenance: ## Gèle ou rouvre la plateforme (KUBE_CONTEXT=… [ON=1 [MESSAGE="…"] [UNTIL=2026-12-14T06:00:00Z] | OFF=1 [FORCE=1]] [APPLY=1])
	@test -n "$(KUBE_CONTEXT)" || (echo "KUBE_CONTEXT=<contexte kubectl de production> est obligatoire (kubectl config get-contexts)"; exit 1)
	@node scripts/maintenance.mjs --context "$(KUBE_CONTEXT)" $(if $(ON),--on) $(if $(OFF),--off) $(if $(APPLY),--apply) $(if $(FORCE),--force) $(if $(MESSAGE),--message "$(MESSAGE)") $(if $(UNTIL),--until "$(UNTIL)")

# ── Copie hors site (#524) ─────────────────────────────────────────────────────

test-offsite-backup: ## Test hors ligne (faux rclone/wget) du script du CronJob et du script de restauration
	sh scripts/test-offsite-backup.sh

restore-test-offsite: ## Test de restauration réel (montage Swiss Backup ou OFFSITE_BUCKET=…, phrase secrète demandée sur le terminal)
	@sh scripts/restore-test-offsite.sh

# ── SonarQube local (docs/qualite-sonarqube.md) ──────────────────────────────

SONAR_TOKEN_FILE ?= $(HOME)/.config/benevoles/sonar-token
SONAR_SCAN_VERSION ?= 5.1.0

sonar-up: ## Démarre SonarQube en local (http://localhost:9000), rien ne sort de la machine
	docker compose -f docker-compose.sonar.yml up -d
	@echo "→ Attente de SonarQube (1 à 2 minutes au premier démarrage)…"
	@# Prêt seulement quand le healthcheck voit « status: UP » ; arrêt net si le conteneur passe « unhealthy ».
	@until s=$$(docker inspect -f '{{.State.Health.Status}}' benevoles_sonarqube 2>/dev/null); [ "$$s" = healthy ]; do \
	  if [ "$$s" = unhealthy ]; then echo "SonarQube ne répond pas : docker logs benevoles_sonarqube"; exit 1; fi; \
	  sleep 3; done
	@echo "→ Prêt : http://localhost:9000"

sonar-down: ## Stoppe SonarQube (les analyses restent dans le volume)
	docker compose -f docker-compose.sonar.yml down

sonar-reset: ## ⚠ Supprime SonarQube et ses analyses (volumes)
	docker compose -f docker-compose.sonar.yml down -v

sonar: ## Analyse le code avec SonarQube local (jeton dans ~/.config/benevoles/sonar-token ou SONAR_TOKEN ; COVERAGE=1 relance d'abord les tests avec couverture ; INT_COVERAGE=1 aussi les tests d'intégration, base jetable requise)
	@test -n "$$SONAR_TOKEN" -o -s "$(SONAR_TOKEN_FILE)" || (echo "Jeton manquant : créez-le dans http://localhost:9000 (Mon compte › Sécurité) et enregistrez-le dans $(SONAR_TOKEN_FILE)"; exit 1)
	$(if $(COVERAGE),npm run test:coverage,)
	$(if $(INT_COVERAGE),npm run test:integration:coverage,)
	@# Le jeton passe par l'environnement, jamais par la ligne de commande ni par l'écho de make.
	@# Scanner natif (@sonar/scan) : il télécharge son moteur et son JRE depuis le serveur local.
	@# Pas de scanner en Docker : son image n'existe qu'en amd64 et, émulée sur un Mac arm64, son
	@# analyseur JS/TS manque de mémoire.
	@SONAR_TOKEN="$${SONAR_TOKEN:-$$(cat "$(SONAR_TOKEN_FILE)")}" SONAR_HOST_URL=http://localhost:9000 \
	  npx --yes @sonar/scan@$(SONAR_SCAN_VERSION)
	@echo "→ Résultats : http://localhost:9000/dashboard?id=benevoles"

# ── Qualité ──────────────────────────────────────────────────────────────────

test: ## Lance la suite de tests (vitest)
	npm test

lint: ## Lint le code
	npm run lint

knip: ## Fichiers et dépendances inutilisés, dépendances non déclarées (knip.json)
	npm run knip

typecheck: ## Vérifie les types TypeScript (régénère d'abord le client Prisma : un client obsolète donne de faux échecs)
	npm run typecheck
