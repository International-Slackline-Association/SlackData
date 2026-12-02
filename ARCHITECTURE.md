# Architecture

How SlackData is put together, and where every other document lives. Start here; each section
links to the document that holds the detail.

SlackData is an open, community-maintained database of slackline gear, run by the ISA at
[slackdata.org](https://slackdata.org). It is the successor to [SlackDB](https://slackdb.com/).

---

## 1. The system at a glance

```
                       ┌──────────────────────────── slackdata.org (CloudFront) ───────────────────────────┐
                       │                                                                                    │
  browser ──────────▶  │  /*      → S3 web bucket   React + TypeScript + Vite app (frontend/)               │
                       │  /api/*  → API Gateway → Lambda   FastAPI app (slack_data/)                        │
                       │  media   → S3 media bucket  photos, manuals, logos                                 │
                       └────────────────────────────────────────────────────────────────────────────────────┘
                                                        │
                       ┌────────────────────────────────┼─────────────────────────────────┐
                       ▼                                ▼                                 ▼
               catalogue store                  people, change log,               ISA user pool (Cognito)
               (DynamoDB, one doc               brand requests, brand             sign-in only: SlackData
               per gear entry)                  API keys, submissions             has no pool of its own
                                                (DynamoDB tables)
  brand integrations ──▶ /api/manufacturer/*  (API key per brand)
  daily export ────────▶ public data repo     (the catalogue as JSON, rebuilt from the store)
```

Locally, every DynamoDB table is a SQLite file in the working directory and media is served from
`media/`, so the whole stack runs with no AWS account.

## 2. Where the catalogue comes from

There are two ways the API gets its catalogue, chosen by `CATALOG_SOURCE`:

| Mode | Source | Used by |
|---|---|---|
| **Seed files** (default) | The root `*.json` seeds, loaded once into `slack_data/database.db` (SQLite) on first boot | Local development, most tests |
| **Store** (`CATALOG_SOURCE=store`) | The catalogue store: one document per seed entry, built into memory and rebuilt whenever the store's version moves, so an edit shows on the next request | Production, CI's editing specs |

In production the site reads the store, and edits made on the site live there. The seeds are the
starting point and the way a pull request adds new things: `python -m slack_data.catalogue.seed_import`
brings what a PR added into the live store without overwriting anything edited on the site
([docs/DEPLOY.md](docs/DEPLOY.md) § A2). A daily export writes the store back out as JSON, byte for
byte in the seed format.

**The seeds** (repo root): one file per gear type (`webbings.json`, `weblocks.json`, `rollers.json`,
`leashrings.json`, `grips.json`, `treepros.json`, `starterkits.json`, `tricklinekits.json`,
`connectors.json`, `leashes.json`), plus `manufacturers.json` (brands), `isa_certified.json` and
`isa_gear_warnings.json` (the ISA's lists, each entry with a hand-checked match onto our gear), and
`isa_approved_data.csv` (the raw ISA capture `isa_certified.json` is built from). Every entry has an
explicit, permanent `id`; ids are never reassigned.

**Gear types:** webbing, weblocks, rollers, leash rings, grips, tree protectors, starter kits,
trickline kits, connectors and leashes. Each gear row links to the brand that makes it; other shops
that sell the same product are listed on the row as `gear_sellers`, never as a second row.

## 3. Backend (`slack_data/`)

Python ≥3.10, FastAPI, SQLModel, SQLite locally and DynamoDB hosted.

| Package | Role |
|---|---|
| `main.py`, `database.py` | App factory, startup seeding, the SQLite engine |
| `models/` | One SQLModel file per gear type (`Base<X>` / `<X>` / `<X>Public` / `<X>Create` / `<X>Update`), plus brands, people, changes, submissions. **The schema is defined here and nowhere else.** |
| `load_data/` | One generic loader for every gear type (`load_gear.py`), brand enrichment, seller names, ISA certifications and warnings |
| `api/routers/` | One `crud_router()` call per gear type, plus hand-written routers for editing, media, people, brand requests and keys, the manufacturer API, the catalogue export, FX rates |
| `api/routing.py` | Router registration; read-only deployments do not mount catalogue write routes at all |
| `api/auth.py` | ISA ID-token verification, people and roles, brand API keys, local dev tokens |
| `catalogue/` | The catalogue store: importer, in-memory build, live editing (`edits.py`), who may change what (`rights.py`), ISA entries (`isa.py`), seed import |
| `changelog/` | The append-only public change log (`GET /changes`); every edit is written with its log record in one transaction |
| `people/`, `brand_requests/`, `manufacturers/`, `submissions/` | The other stores, each a Protocol with SQLite, in-memory and DynamoDB implementations |
| `media/` | Photos, manuals and logos: type checks from the bytes, resizing, the S3 and filesystem stores, the media manifest |
| `utilities/` | Shared enums and helpers: currency, country, materials, ISA warnings, ULIDs, FX |

Full conventions (loader and router patterns, adding a gear type, the data model) are in
[.claude/CLAUDE.md](.claude/CLAUDE.md).

## 4. Who can change what

Sign-in is the ISA account (the ISA's Cognito pool); SlackData stores one record per person with
their roles.

- **Anyone signed in** edits the catalogue live, within a rate cap. There is no approval queue; every
  change goes into the public change log and can be reverted.
- **Admins** can do anything, including merges, new brands, sellers, ISA matches, and blocking
  accounts.
- **Manufacturers** (people linked to a brand after an admin approves their request) edit their own
  brand's products, never another brand's or who resells them.
- **Brand integrations** call `POST /api/manufacturer/gear` with a per-brand API key; their updates
  apply live under the same rules. Contract: [docs/MANUFACTURER_API.md](docs/MANUFACTURER_API.md).

The one rule for all of these is `slack_data/catalogue/rights.py`. The design and its numbered decisions
are in [docs/live-editing/PLAN.md](docs/live-editing/PLAN.md).

## 5. ISA certifications and warnings

A product is ISA certified only if an entry in the ISA's approved-gear list matches it exactly;
nothing on a gear row is hand-set. Warnings (recalls) work the same way, worst severity wins.
Admins maintain the matches on the site at `/admin/isa`. Detail:
[docs/live-editing/PHASE_7.md](docs/live-editing/PHASE_7.md) and
[.claude/CLAUDE.md](.claude/CLAUDE.md) § ISA certifications.

## 6. Frontend (`frontend/`)

React 19, TypeScript, Vite, Tailwind v4, react-router v7. It reads everything from the API; there is
no mock data. Listing pages with filters, search, sort and grouping of shared parts; detail pages
with spec sheets, stretch curves, ISA status and "Also sold by"; compare; manufacturers; editing,
history and admin pages.

- Visual and UX spec, per-type filters and spec rows: [docs/DESIGN.md](docs/DESIGN.md)
- Build roadmap and status: [docs/PLAN.md](docs/PLAN.md)
- Setup: [frontend/README.md](frontend/README.md)

## 7. Hosting and deploy (`infra/`)

AWS in the ISA's account, `eu-central-1`, one Serverless Framework stack (`infra/serverless.yml`):
Lambda (the API image from `Dockerfile.lambda`), API Gateway, CloudFront, S3 (web, media, uploads)
and the DynamoDB tables. Two halves deploy independently: **A** is the API, data and
infrastructure, **B** is the frontend.

- Day-to-day deploy steps: [docs/DEPLOY.md](docs/DEPLOY.md)
- Full infrastructure guide, failure modes, first deploy: [infra/README.md](infra/README.md)
- IAM the Lambda needs: [infra/LAMBDA_ROLE_PERMISSIONS.md](infra/LAMBDA_ROLE_PERMISSIONS.md)

## 8. Testing and CI

CI (`.github/workflows/ci.yml`) runs on every PR: pytest (with a DynamoDB-local service, and live
uvicorn processes in hosted and local modes), the frontend build, lint and `node:test` unit suite,
and the Cypress e2e suite against both real servers, sharded across runners
(`frontend/cypress/shards.json`). Commands are in [.claude/CLAUDE.md](.claude/CLAUDE.md) § Commands.

## 9. Repository map

| Path | What it is |
|---|---|
| `slack_data/` | The API (section 3) |
| `frontend/` | The web app (section 6) |
| `tests/` | The pytest suite |
| `infra/` | AWS stack, deploy and verification scripts |
| `media/` | Development snapshot of the media store, keyed like the production bucket |
| `export/` | The daily catalogue export and its workflow for the public data repo |
| `scripts/` | One-off and maintenance scripts (seed ids, ISA list rebuild, catalogue DB build) |
| `candidates/` | Staging area for gear being researched, before it enters a seed |
| `slackdb_archive/` | A full archive of SlackDB's public data, the source most seeds were first built from |
| `manufacturer_files/` | Data files brands sent us |
| `postman/` | Postman collection for the manufacturer API |
| `*.json` (root) | The seeds (section 2) |
| `docs/` | Everything below |

## 10. Documentation index

**Using and running SlackData**

| Document | What it holds |
|---|---|
| [README.md](README.md) | Quick start for the full local stack |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Which half to deploy and the exact commands |
| [docs/MANUFACTURER_API.md](docs/MANUFACTURER_API.md) | The API contract for brands (tests hold the API to it) |
| [docs/SAFETY_AND_ACCURACY.md](docs/SAFETY_AND_ACCURACY.md) | Source text for the site's safety and data-accuracy notices |
| [infra/README.md](infra/README.md) | Infrastructure in depth |
| [infra/onboarded-brands.md](infra/onboarded-brands.md) | Ledger of brands given API keys |

**Design and planning**

| Document | What it holds |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | Frontend visual and UX spec |
| [docs/PLAN.md](docs/PLAN.md) | Frontend roadmap and build status |
| [docs/BACKLOG.md](docs/BACKLOG.md) | Open engineering and data tasks |

**Live editing** ([docs/live-editing/](docs/live-editing/)): how the catalogue moved from
hand-edited JSON to editing on the site with ISA accounts.

| Document | What it holds |
|---|---|
| [PLAN.md](docs/live-editing/PLAN.md) | The design and every numbered decision |
| [PROPOSAL.md](docs/live-editing/PROPOSAL.md) | The non-technical proposal to the ISA |
| [PHASE_0.md](docs/live-editing/PHASE_0.md) | Groundwork and what was asked of the ISA |
| [PHASE_1.md](docs/live-editing/PHASE_1.md) | ISA sign-in, people store, API keys |
| [PHASE_2.md](docs/live-editing/PHASE_2.md) | The catalogue store and the daily export |
| [PHASE_3.md](docs/live-editing/PHASE_3.md) | Live editing for admins, history, revert, merge |
| [PHASE_4.md](docs/live-editing/PHASE_4.md) | Photo and manual uploads, the media store |
| [PHASE_5.md](docs/live-editing/PHASE_5.md) | Manufacturer accounts |
| [PHASE_6.md](docs/live-editing/PHASE_6.md) | Editing open to every ISA account |
| [PHASE_7.md](docs/live-editing/PHASE_7.md) | ISA certificates and warnings edited by admins |
| [CHANGES.md](docs/live-editing/CHANGES.md) | What phases 0–2 changed and how each part was verified |

**Earlier plans** ([docs/plans/](docs/plans/)): kept as the record of why things are built the way
they are.

| Document | What it holds |
|---|---|
| [SUBMISSIONS_PLAN.md](docs/plans/SUBMISSIONS_PLAN.md) | The suggest-a-correction box and admin triage (superseded by live editing) |
| [MANUFACTURER_API_PLAN.md](docs/plans/MANUFACTURER_API_PLAN.md) | How the manufacturer API was designed |
| [E2E_PERFORMANCE_PLAN.md](docs/plans/E2E_PERFORMANCE_PLAN.md) | Making the Cypress suite fast |

**Data research** ([docs/research/](docs/research/)): research passes behind the seed data.

| Document | What it holds |
|---|---|
| [CONNECTORS_REVIEW.md](docs/research/CONNECTORS_REVIEW.md) | Candidate connectors and the decisions on them |
| [LEASHES_REVIEW.md](docs/research/LEASHES_REVIEW.md) | Leash research and the leash data structure |
| [MISSING_GEAR_REVIEW.md](docs/research/MISSING_GEAR_REVIEW.md) | Products the manufacturers sell that we do not hold yet |
| [MISSING_IMAGES.md](docs/research/MISSING_IMAGES.md) | Gear with no photo |
| [slackdb.md](docs/research/slackdb.md) | SlackDB's API and how to diff against it |
| [slackdb_archive/README.md](slackdb_archive/README.md) | What the SlackDB archive holds |

**For AI coding agents**

| Document | What it holds |
|---|---|
| [.claude/CLAUDE.md](.claude/CLAUDE.md) | Working instructions and detailed conventions for Claude Code (loaded automatically) |
