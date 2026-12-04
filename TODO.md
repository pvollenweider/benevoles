# TODO — benevol.app contribution tracker

## High priority

- [x] Read project context and roadmap (analyzed `context_benevolt_app.md`, docs, specs)
- [x] Prepare roadmap (plan.md created in session workspace)
- [x] Create root TODO.md — done in this work
- [x] Create bugs/lessons-learned file in docs/ — done in this work
- [x] Set up LFM organization fork, sync with `main` — fork `La-Famille-Maghen/benevoles` exists, branch `fix/1569-drop-export-helpers` created from `main`
- [x] Install local environment (`make dev-setup`, `make dev`) — `npm install` completed, dev server ready
- [x] Validate local CI green (`make typecheck`, `make lint`, `npm run test:coverage`) — `tsc --noEmit` ✓, `eslint` ✓, targeted tests 10/10 ✓ (full suite has pre-existing env failures)
- [x] Comment on issues #1586, #1569, #1592 to request assignment — #1569 assigned to @maghen-rostant, PR #1637 opened
- [x] Open 3 branches (one per issue) up to date with `main` — `fix/1569-drop-export-helpers` pushed to origin
- [ ] Develop and submit the 3 first PRs (#1586, #1569, #1592) one at a time — #1569 PR #1637 open, awaiting review; #1586 and #1592 pending
- [ ] Internal DINIS review before any PR submission
- [ ] End-of-month report with LFM referent

## Medium priority

- Verify `docs/FEATURES.md` and `docs/fonctionnalites.md` are up to date
- Check impact on videos/documentation screenshots for each change
- Prepare PR template + pre-submission checklist
- Document RACI matrix for the 9 LFM volunteers
- Test self-hosting guide on a clean machine (Infra/Cloud pool)

## Low priority

- Propose workflow/tools/documentation improvements
- Regenerate impacted videos if applicable
- Keep CHANGELOG up to date at each release
