# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SlackData is a **better, open-source replacement for [SlackDB](https://slackdb.com/)** — a community database of slackline gear. Goals vs SlackDB: stronger/simpler backend, modern UX design, and an account system (manufacturer accounts with edit access, general user accounts with suggest access, admin accounts for approvals).

Current state: FastAPI + SQLModel + SQLite backend, plus a React/TypeScript/Vite frontend that is well underway (Phases 1–8 of [docs/PLAN.md](../docs/PLAN.md) are done: listing, filters, search/sort, detail, compare, manufacturers). There is a pytest suite (795 tests) and a Cypress e2e suite, and the public read-only catalogue is **live at https://slackdata.org** (Phase 1). **CI runs on every PR** (`.github/workflows/ci.yml`): pytest with a dynamodb-local service, the frontend build/lint/unit suite, and Cypress against both real servers.

**Stack:** Python ≥3.10 backend (FastAPI, SQLModel, SQLite) + React/TypeScript/Vite frontend (in progress).

**Docs layout:** the repo root holds only `README.md`, [ARCHITECTURE.md](../ARCHITECTURE.md) (the system overview and the index of every document), and `MANUFACTURER_API.md`, a stub pointing to `docs/MANUFACTURER_API.md`, kept because brands were sent links to the old path. Do not delete it or put content in it. Everything else is under `docs/`: `docs/live-editing/` (the live-editing plan and phases), `docs/plans/` (earlier plans), `docs/research/` (data research passes), and DESIGN / PLAN / BACKLOG / DEPLOY / MANUFACTURER_API / SAFETY_AND_ACCURACY at `docs/` top level. A new doc goes in the matching folder and gets a row in ARCHITECTURE.md § 10, not a file at the root.

## Product Vision

### What SlackDB has (reference for what to replicate/improve)

- **Homepage:** Stats dashboard (gear counts by type, knowledge/images/manufacturers/communities totals), edit-suggestions panel, latest-activity feed showing contributor actions.
- **Gear listings** (9 types: webbings, weblocks, leash rings, grips, rope brakes, line sliders, starter kits, trickline kits, tree protectors): Card or table view per item with image, rating, manufacturer, title, key specs. Text search, dynamic spec filters, continent filters, sort controls, and a **Compare** feature (add multiple items → side-by-side comparison view). Actions per item: Show details, Compare, Read reviews, Write review.
- **Gear detail page:** Full spec sheet, user ratings/reviews, images, contributor attribution.
- **Manufacturers:** List view + map view. Per entry: name, rating/review count, slackline-focused flag, year founded, website/socials, gear inventory counts by type. Continent + category filters. "Add Manufacturer" CTA.
- **Knowledge base:** Community-contributed articles tagged to gear types, filterable.
- **User accounts:** Contribution tracking, edit-suggestion workflow, community ratings with pros/cons.
- **Multi-currency support**, data-accuracy disclaimer.

### What we're building differently

- Cleaner backend (already done — FastAPI/SQLModel vs SlackDB's stack).
- Modern, polished UI — SlackDB's design is dated; ours should feel contemporary.
- Structured account tiers: **manufacturer** (full edit rights on their gear), **general user** (suggest edits, community ratings), **admin** (approve suggestions, manage users).
- Better data integrity: approval workflow before changes go live.

## Frontend (in progress)

**Live status + the phase-by-phase roadmap live in [docs/PLAN.md](../docs/PLAN.md) — read it first.** It is the
single source of truth for where the build is and what's next. The visual/UX spec is in
[docs/DESIGN.md](../docs/DESIGN.md).

Directory: `frontend/` at repo root. Built **TDD against the real backend** (localhost:8000) via a
red-first Cypress suite — not mock data.

**Tech:** React 19, TypeScript, Vite, Tailwind v4, react-router-dom v7. `erasableSyntaxOnly` tsconfig
→ no TS `enum`s / parameter-properties; use string-literal unions + `as const` arrays.

Key screens to design (in priority order):
1. Gear listing page (filterable, sortable cards/table per gear type)
2. Gear detail page (full spec sheet)
3. Manufacturers listing + detail
4. Homepage / dashboard
5. Compare view
6. Account pages (login/signup/profile) — lower priority, account system comes later

**Design reference:** climbing-gear.com (crashpads page screenshot). Carry over the design language only — all content/categories come from slackline data.

Visual design spec:
- Light gray page background; white cards with ~12–16px border radius and subtle drop shadow; 3-column card grid default
- **Left filter sidebar** (~280px): collapsible section groups, pill/chip toggle buttons (not checkboxes), small-caps section labels with colored dot accents
- **Card anatomy** (top → bottom): category badge pill top-left (coral/amber), large centered product image, brand name in small all-caps, bold product name, inline key specs row, feature tag pills (light gray bg), price in warm amber/orange, then Save / Alert / Compare as outlined pill buttons with icons
- **Top nav**: gear-type tabs (Webbings, Weblocks, Leash Rings, Grips, Rollers, Tree Protectors, Starter Kits, Trickline Kits)
- **Above grid**: search bar left, Cards | Detailed view toggle, item count, SORT BY dropdown right
- Accent: warm amber/orange for prices and active CTAs; coral for category badges; otherwise white/light gray
- Rounded consistently throughout — cards, pills, buttons, badges all share the same radius

## Commands

```bash
# Setup with uv (creates .venv)
uv sync
source .venv/bin/activate
# Setup with pip (creates venv)
python3 -m venv venv && source venv/bin/activate && pip install '-e.[dev]'

# Run the dev server — MUST cd into slack_data first; database.db is created in CWD
cd slack_data
fastapi dev main.py            # → http://127.0.0.1:8000  (/docs for interactive OpenAPI)

# Lint (ruff is the only dev dependency; no ruff config file exists in repo)
ruff check .
```

CI runs all of this on every PR (`.github/workflows/ci.yml`), but it is the last check, not the first — run them yourself before pushing:

```bash
python -m pytest tests/ -q          # 795 backend tests, 776 run + 19 DynamoDB skips (26 files: gear types, loaders, read-only guard,
                                    #   submissions, auth, manufacturer API, live server, DynamoDB,
                                    #   manufacturer contact emails, seed ids, infra route/throttle
                                    #   agreement, brand onboarding, co-listings)
# tests/test_live_api.py boots FOUR real uvicorn processes (local-dev, hosted
# READ_ONLY, hosted with no baked catalogue, and hosted-with-the-ISA-pool) and hits them over HTTP. It builds its
# own minimal catalogue, so it adds ~9s and needs no seeded database.db, no network.
#
# tests/test_dynamo_stores.py runs the DynamoDB repositories against a real
# DynamoDB — otherwise those paths first execute in production. It builds its
# tables FROM infra/serverless.yml, so template/code drift fails here. Skips
# cleanly without boto3 or without the container, so the default dev environment
# still gets a green run (15 skip, and the 2 template-drift checks still run):
docker run -d --name ddb-local -p 8765:8000 amazon/dynamodb-local
pip install '-e.[aws]'      # boto3; the app still imports it lazily
cd frontend && npm run build        # tsc -b + vite build
cd frontend && npm run lint         # oxlint
cd frontend && npm run test:unit    # 276 unit tests — node:test on the pure utils, no servers, no deps
# Cypress e2e (25 specs) needs BOTH servers up — see docs/PLAN.md → "Running things"
cd frontend && env -u ELECTRON_RUN_AS_NODE npx cypress run --spec cypress/e2e/<spec>.cy.ts
# (the `env -u` is required under VS Code, or Cypress dies with SIGILL / exit 132)

# In CI the e2e job is SHARDED — seven runners, packed by measured spec duration
# from frontend/cypress/shards.json, starting alongside pytest rather than after
# it. Adding a spec to cypress/e2e/ means adding it to that manifest, or it
# silently never runs; `npm run shards` (also run by test:unit and by CI before
# the matrix is built) is what stops that.
cd frontend && npm run shards       # every spec is in exactly one shard
# When the shards drift apart in CI, refresh the times from a green run and repack
# (reads the run's Cypress summaries through `gh`; --shards N changes the count):
cd frontend && npm run shards:pack -- --from-run <run id>

# isa_certified.json is DERIVED from isa_approved_data.csv (the raw ISA
# approved-gear capture, committed as provenance). Edit or re-scrape the CSV,
# then rebuild; only the per-certificate `match` blocks are hand-written, and a
# rebuild keeps them. New certificates are reported with an empty match.
python3 scripts/build_isa_certified.py            # rewrite isa_certified.json
python3 scripts/build_isa_certified.py --check    # exit 1 if the JSON is stale

# Locally, "dev-person-token:<name>" signs in as an ordinary account of that name
# (no role) — what manufacturer_accounts.cy.ts uses to ask for a brand. Never hosted.

# admin_triage.cy.ts needs a submissions store it hasn't already filled. The
# triage list is a queue — oldest first, one page of 50 — so fixtures the spec
# creates land at the bottom and drop off the page once ~50 pending rows have
# accumulated across runs. Start the API against a scratch file for test runs:
cd slack_data && SUBMISSIONS_DB_PATH=/tmp/cypress-submissions.db fastapi dev main.py

# editing.cy.ts and changes.cy.ts edit the catalogue through /edit, which
# needs STORE MODE (CI runs every spec this way). Fill a scratch store, then:
CATALOG_STORE_PATH=/tmp/cypress-catalog.db python -m slack_data.catalogue.importer --apply
cd slack_data && CATALOG_SOURCE=store CATALOG_STORE_PATH=/tmp/cypress-catalog.db \
  SUBMISSIONS_DB_PATH=/tmp/cypress-submissions.db fastapi dev main.py

# The manufacturer API needs a registered brand client before any token works.
# Locally the store is a SQLite file (BRAND_CLIENTS_DB_PATH, default
# brand_clients.db in the CWD), and the dev credential is
# "<MANUFACTURER_DEV_TOKEN>:<client_id>":
python -m slack_data.manufacturers.register --client-id dev-client --brand "Balance Community"
curl -H 'Authorization: Bearer dev-manufacturer-token:dev-client' localhost:8000/manufacturer/me
```

`test:unit` runs `node --experimental-strip-types --test tests/unit/*.test.ts` — Node 22 strips the
types itself, so there is **no test framework dependency**. It covers the arithmetic that is
invisible in a screenshot (slider domains, currency precision); anything about the DOM belongs in
Cypress. `frontend/tests/` has its own tsconfig (`types: ["node"]`) exactly like `cypress/` does, so
it stays out of `tsc -b`.

The README's install snippet says `uv venv` then `source venv/bin/activate`, but `uv` actually creates `.venv` — use `source .venv/bin/activate` for the uv path.

## Commits and pull requests

- **Claude is credited once per PR, never per commit.** Commits carry **no** `Co-Authored-By`
  trailer. The PR description ends with a single
  `Co-Authored-By: Claude <model> <noreply@anthropic.com>` line, and nothing else by way of
  attribution. PRs are squash-merged, so per-commit trailers would pile up in the merged commit.
- **A PR holds one piece of work.** Unrelated changes sitting in the same working tree (a data
  fix, a runbook edit, another session's feature) stay out of it and get their own PR, even when
  they touch the same files. Stage by hunk rather than by file.
- **Commits are granular and logical inside a PR**: few PRs, several commits each.

## Architecture

```
Root *.json seed files
  → slack_data/load_data/load_*.py   (one importer per gear type)
  → database.db (SQLite)             via
  → slack_data/models/*.py           (SQLModel table models)
  → slack_data/api/routers/*.py      (FastAPI CRUD routers)
  → HTTP clients / OpenAPI /docs
```

### Key files

| File | Role |
|------|------|
| `slack_data/main.py` | FastAPI app factory; lifespan seeding; router registration |
| `slack_data/database.py` | `DATABASE_ENGINE`, `get_session()`, `SessionDep`, `create_db_and_tables()` |
| `slack_data/models/brands.py` | `Brand` model + `get_brand()` upsert helper (central entity) |
| `slack_data/models/<type>.py` | SQLModel schemas per gear type |
| `slack_data/load_data/load_gear.py` | The one loader for all ten gear types: seed entry ↔ row (`to_row` / `to_entry`), the `GEAR` registry |
| `slack_data/load_data/_seed_io.py` | `read_seed_json()` / `seed_path()` / `to_bool()` / `require_seed_id()` — shared by every loader |
| `slack_data/load_data/brand_ids.py` | `catalog_id` from `manufacturers.json` — the stable `Brand.id`, read lazily |
| `scripts/backfill_seed_ids.py` | Writes/verifies the explicit ids in the seeds; `--check` for CI |
| `slack_data/load_data/load_isa_certifications.py` | The **only** place `isa_certified` is set — from `isa_certified.json`, exact matches only (see § ISA certifications) |
| `scripts/build_isa_certified.py` | Rebuilds `isa_certified.json` from the committed ISA capture `isa_approved_data.csv`, keeping each hand-written `match` block (keyed by `cert_id`); `--check` exits 1 on drift |
| `slack_data/api/routers/_crud.py` | `crud_router()` — the CRUD factory every gear router is built from |
| `slack_data/api/routers/<type>_router.py` | One `crud_router(...)` call per gear type |
| `slack_data/api/routing.py` | Router registration + the READ_ONLY write-route filter (see below) |
| `slack_data/utilities/` | shared enums/helpers (currency, country, materials, ISA warnings) |
| `slack_data/load_data/load_seller_brands.py` | Resolves each gear row's `gear_sellers` names; the one place a seller-only `Brand` is created |
| `slack_data/models/submissions.py` | Submission schemas — **pydantic, not SQLModel**; never in the catalogue DB |
| `slack_data/submissions/` | The submission store: `repository.py` (Protocol + SQLite + in-memory), `dynamo.py`, `store.py` (env selection), `fields.py` (allowed field names, derived from the models) |
| `slack_data/api/auth.py` | ISA **ID** token verification (`verify_isa_token`) + the people lookup and admin bootstrap (`require_person` / `require_admin`), manufacturer API keys (`require_manufacturer`), and the local dev-token modes |
| `slack_data/deployment.py` | `is_hosted()` — the one answer every fail-closed guard asks (dev tokens, captcha) |
| `slack_data/models/people.py`, `slack_data/people/` | The people store (live editing phase 1): one record per ISA account, roles, the sign-in notice. Protocol + SQLite + in-memory + DynamoDB, chosen by `PEOPLE_TABLE` / `PEOPLE_DB_PATH` |
| `slack_data/models/changes.py`, `slack_data/changelog/` | The change log: append-only (no update/delete in the Protocol; conditional puts), public via `GET /changes`. `writer.py` writes a change and its record in one DynamoDB transaction. `CHANGELOG_TABLE` / `CHANGELOG_DB_PATH` |
| `slack_data/catalogue/` | The catalogue store (live editing phase 2): one document per seed entry, the importer + shadow check (`python -m slack_data.catalogue.importer [--apply|--check]`), the in-memory build, and the live catalogue read when `CATALOG_SOURCE=store`. See docs/live-editing/PHASE_2.md |
| `slack_data/api/routers/catalogue_router.py`, `export/` | Public `GET /catalogue/{collection}` (each seed file, rebuilt from the store byte for byte) and the daily export script + workflow for the data repo |
| `slack_data/api/routers/people_router.py` | `/me`, `/me/notice`, `/me/name` (the public name is typed in by the person, since the ISA token gives SlackData none, and can be changed once for life), `/admin/admins`, `/admin/roles`, public `/changes` — a writable router, no catalogue session |
| `slack_data/catalogue/seed_import.py` | **Seed changes into a live store** (2026-10-21): what a pull request adds to the seeds — new entries with their photos, and new values of fields the change log shows the site never changed — written through the edit path, logged as `import` under an admin; a field changed on the site, or a key the site gave to another entry, is left and reported. `python -m slack_data.catalogue.seed_import [--check | --as <ISA id> --media-bucket NAME --apply]`. docs/DEPLOY.md § A2 |
| `slack_data/catalogue/edits.py`, `api/routers/edit_router.py` | Live editing (phase 3): `/edit/*`, admins only — edit, create, merge, revert, brands (no hide: D81). Each change is written with its log records in one transaction (`changelog/writer.py`), refused with the current entry on a stale `rev`; a rename re-points ISA matches. Needs store mode. Every edit bumps `_meta/edits`, and `importer --apply` then refuses to overwrite the store. See docs/live-editing/PHASE_3.md |
| `slack_data/models/brand_clients.py` | `BrandClient` / `BrandPermission` / `ManufacturerPrincipal` — the account linkage `Brand` never had |
| `slack_data/manufacturers/` | The manufacturer API's stores: `clients.py` (Protocol + SQLite + in-memory), `dynamo.py`, `store.py`, `matching.py` (gear identity), `register.py` (onboarding CLI), `onboard.py` (the CLI's other half — dossier, key minting, ledger, end-to-end proof) |
| `slack_data/media/` | Photos, manuals and logos as data (live editing phase 4, docs/live-editing/PHASE_4.md): `kinds.py` (types decided from the bytes, limits), `store.py` (Protocol + filesystem store + keys), `s3.py` (uploads + media buckets), `edits.py` (the whole-list media edit), `manifest.py` (`GET /media/manifest`), `migrate.py` (the one-off move from `frontend/public/`) |
| `slack_data/catalogue/rights.py` | **Who may change what** (phase 5): admins anything; a person with brand links (`Person.brands`) their own brands' products and entries, never a product's `brand` / `gear_sellers`, merges or new brands. Checked inside every operation in `catalogue/edits.py` and `media/edits.py`, so routes, revert and the machine API share one rule |
| `slack_data/brand_requests/`, `api/routers/brand_requests_router.py` | "I represent this brand" (D5): requests in their own store (`BRAND_REQUESTS_TABLE` / `BRAND_REQUESTS_DB_PATH`), the admin queue, approve (logged `brand.link`), unlink (`brand.unlink`) |
| `api/routers/brand_keys_router.py` | A brand's API keys on the site (D64), for its manufacturers and admins; each action logged on the brand, never the secret |
| `slack_data/manufacturers/apply.py` | The machine API applied live (phase 5): the values as sent, last write wins, planned against one read and written in transactions, all or nothing; a key is recorded as `KEY_<client id>` |
| `media/` | **The dev snapshot of the media store** (P4-F): what local dev and CI serve beneath anything uploaded locally (`MEDIA_DIR`, default `media-local/`). Keys mirror the bucket's: `<type>/<id>/<media id>-480.webp` / `-1600.webp`, `<type>/<id>/<media id>-<title>.pdf`, `brands/<catalog_id>/…`. The seeds' `photos` / `manuals` / `logo` keys name these files. Refreshed deliberately in its own PR with `python export/export_catalogue.py --out . --snapshot` |

There are `__init__.py` files in `models/`, `api/`, and `utilities/`. No `tests/`, no `.github/`, no Docker, no migrations (SQLModel `create_all` only).

### Startup & seeding (`main.py` lifespan)

1. `create_db_and_tables()` creates the SQLite engine and all tables. It raises if called twice (`DATABASE_ENGINE` is a module global).
2. For each gear type: `select(<Model>).first()` — **if the table is empty**, run the matching `load_*(session)`.
3. **Seeding is one-shot.** Once any row exists for a gear type, its JSON is never re-read. To re-seed after editing JSON: delete `slack_data/database.db` and restart the server.

**Store mode (live editing phase 2).** With `CATALOG_SOURCE=store` the catalogue is not seeded from
the files at all: it is built into memory from the catalogue store and rebuilt whenever the store's
version moves, so an edit is served on the next request with no restart. Without it, everything
below applies unchanged. While the store runs in shadow, a seed edit also needs
`python -m slack_data.catalogue.importer --apply` against the store, and `--check` must be clean.

**Editing a seed `*.json` is not finished until the database is re-seeded and the server restarted.**
Because seeding is one-shot, a running dev server keeps serving the *old* rows — so the change looks
like it did nothing, in the API and on the site. Every edit to a root `*.json` (gear seeds,
`manufacturers.json`, `isa_gear_warnings.json`, `isa_certified.json`) ends with:

```bash
rm -f slack_data/database.db
cd slack_data && fastapi dev main.py    # re-seeds on boot; watch the log for loader errors
```

Do this yourself as the last step of the change, don't just tell the user to — the loaders are where
a bad seed value surfaces (unknown brand, unparseable currency, a name that no longer matches an ISA
match block), and those errors are only visible on a re-seed. Then confirm the new data is actually
served (`curl localhost:8000/<prefix>/<id>`) before reporting the work done.

`database.py` creates the engine with `echo=True`, so SQL is logged verbosely on every run.

### Data model

**`Brand`** (`models/brands.py`) is the central entity (manufacturers). Every gear type links to it via a `brand_id` FK. `Brand` holds a `_<type>` `Relationship` for each gear type plus a `@computed_field` returning member names.

**`get_brand(session, brand_cache, item)`** — upserts a brand by `item["brand"]` name (creating the row if missing) and caches the resulting id in a per-load `brand_cache` dict. The gear loader resolves every entry's `brand` through this.

**Per-gear-type class shape** (every gear type follows this):
- `Base<X>(SQLModel)` — shared fields
- `<X>(Base<X>, table=True)` — DB table; adds `brand` Relationship + a `brand_name` computed field
- `<X>Public` — API response model (includes `brand_name`)
- `<X>Create` / `<X>Update` — write schemas

Per-model enums (e.g. `FiberMaterial`, `ConnectionType`, `TensioningType`) live in the model file. Cross-cutting enums live in `slack_data/utilities/`: `currencies.py` (`Currency`, `get_currency()`), `countries.py` (`Country`), `materials.py` (`MetalMaterial`, `RollerMaterial`, `get_metal_material()`), `isa_warnings.py` (`ISAWarning`).

There are **no cross-links between gear types** — kits do not FK to specific webbing/weblock rows; they only link to a brand.

Every gear type carries an **`active: bool | None`** field on its `Base<X>` (so it flows to `Public`/`Create`/`Update`): `True` = still sold, `False` = historic/discontinued, `None` = unknown. It is baked into each root `<type>s.json` seed (one `"active"` key per item) and mapped through the loaders like any other field — sourced from a one-off web-verification pass (227 active / 271 historic across 498 items as of 2026-07-31). That pass's working set lives in `gear_status/`, which is **gitignored** — it is local provenance, not tracked input, and nothing at runtime reads it. The frontend shows a red "Historic" card badge when `active === false`, and scopes the listing with an **ALL / CURRENT / HISTORIC** bubble at the top of the filter sidebar (defaults to ALL — see docs/DESIGN.md § Left Filter Sidebar).

### Active models (wired into `main.py`)

| Model | Table / router prefix | JSON seed | ~Count |
|-------|-----------------------|-----------|--------|
| Brand | `/brand` | (auto-created from gear loads) | — |
| Webbing | `/webbing` | `webbings.json` | 245 |
| Weblock | `/weblock` | `weblocks.json` | 127 |
| Roller | `/roller` | `rollers.json` | 21 |
| LeashRing | `/leashring` | `leashrings.json` | 37 |
| Grip | `/grip` | `grips.json` | 20 |
| TreePro | `/treepro` | `treepros.json` | 33 |
| StarterKit | `/starterkit` | `starterkits.json` | 64 |
| TricklineKit | `/tricklinekit` | `tricklinekits.json` | 10 |
| Connector | `/connector` | `connectors.json` | 141 |
| Leash | `/leash` | `leashes.json` | 43 |
| ISAGearWarning | `/isawarning` | `isa_gear_warnings.json` | 88 |
| ISAGearCertification | `/isacertification` | `isa_certified.json` | 22 |

**Connectors** (`models/connectors.py`) are the newest type: shackles, carabiners, quicklinks
and soft shackles, as one model with three filter axes, `connector_style`, `closure` and
`material` (`ConnectorMaterial`, which includes Dyneema/HMPE). The decisions behind the fields are in
docs/BACKLOG.md § "Connectors as a gear type". The candidates in docs/research/CONNECTORS_REVIEW.md were reviewed
on the frontend and approved on 2026-10-11:
- ids 1–17 are slackline-specific connectors;
- ids from 18 are generic stock hardware.

Three candidates with too little data and no photos were moved to the local staging file instead,
`candidates/connectors.json` (ids 9069, 9115, 9116; see `candidates/stage.py`).

**Leashes** (`models/leashes.py`) are the newest type, seeded 2026-10-17 from the research and
review in docs/research/LEASHES_REVIEW.md, which holds every design decision. One row per length (and, for three
leashes, per ring or construction option), with the rows of one leash sharing `product_group`. `breaking_strength` is the leash's own stated strength; where the maker
states two, it holds the lower. `ring_options` (`[{leashring_id, count}]`) is the first link from
one gear type to another: `load_gear.check_ring_options` refuses an id that is not a leash ring.
`leashes` is the one collection that is not its router prefix plus "s", so `crud_router` takes
`collection=` and `edits.api_type` maps it. Leashes are editable like every other type: on the
site, through the manufacturer API (which carries `ring_options` as JSON text, as it does a
webbing's `stretch`), and through the seller pass. The edit form offers `ring_options` as kind
`rings` (one `<ring id> x <count>` per line, the leash rings to pick from as its options), and
`catalogue/edits.py` refuses a ring that is not a listed leash ring, and a merge of a ring a leash
names: stored, either would fail every rebuild. Locally the media manifest also lists the photos of
staged candidates (ids >= 9000, `media/manifest.py` `staged_documents`, seed-files mode only), which
`candidates/stage_photos.py` encodes from the originals in `candidates/images/<collection>/<id>/`.

**Generic parts several shops sell are grouped, not merged.** Each shop's listing stays its own row
with that shop's stated specs, price and link, and rows for the same part share `product_group`.
The value is the group's key and display name: shape + size + material, e.g. "D Shackle 8mm,
Stainless". Steel is never named (no connector name says "Steel"; galvanized and zinc-plated
count as steel), and a row of unknown material never groups. A captive pin does not split a group: it is the `captive_pin` flag (default false),
shown per shop in the vendor table. The group is set only where at least two shops sell
the part, and it is not correctable (`_EXCLUDED`). `frontend/src/utils/groups.ts` handles three
things:
- **The listing:** a group collapses to one card after filtering and before sorting. A group stays
  when any shop matches the filters. The card's numbers are the minimum over the matching shops,
  and it displays them as ranges.
- **The detail page:** a member's page renders the part. Its spec sheet holds only the fields
  every shop agrees on (`_varies`), and `VendorTable` lists each shop as it states itself.
- **Cypress:** a test that counts cards against API rows uses `listingUnits()`
  (`cypress/support/listing.ts`).

**`product_group` is on every gear type**, not just connectors, for a product whose specs depend
on its maker or batch: one row per version, each with its own specs, grouped exactly like the
shops above. The first is webbing `Reggae` (Slack.fr id 155, Slack Inov id 249). `groups.ts` keeps
one union list of numeric/text fields for all types; `VendorTable.tsx` has per-type columns,
shows a `version` column when any member has one (how batches are told apart), and never
overlays stretch curves: a webbing group's spec sheet shows one curve (the opened member's, else
the longest), since versions of one webbing are nearly always one curve. Van Beest (Green Pin) is
filed as the maker, with the shops that sell it as `gear_sellers`. Peguet (Maillon Rapide) was too
until 2026-10-12; its quicklinks are now generic parts, one row per shop, grouped as above.

### ISA gear warnings

`isa_gear_warnings.json` (root, 83 entries: 82 scraped from the ISA's warnings database, one added by hand) is loaded by
`load_data/load_isa_warnings.py`, which **runs last in `seed.py`** — it addresses gear by primary
key, so every gear table must already be populated. Each entry carries a hand-adjudicated `match`
block (`gearType` / `gearIds` / `gearNames` / `confidence` / `note`) mapping it onto our catalogue;
ids are **verified against the recorded `"<brand> <name>"`** before use, so seed-order drift is
reported instead of silently re-pointing a recall. The pass writes two things:

1. `isa_warning` (the `ISAWarning` enum) onto the gear row — worst severity wins. Only
   webbing / weblock / roller / leashring / grip / connector / leash have the column.
2. One `ISAGearWarning` row per (entry x matched gear id) — `models/isa_gear_warnings.py`, served
   read-only by `/isawarning` — holding the full entry (description, solution, parsed date, source
   links, in-production flag, match confidence). It has **no FK**: `(gear_type, gear_id)` is the
   link, because a warning can land on any of five tables.

Seeding is gated on the `ISAGearWarning` table being empty. Six entries match nothing we hold —
tracked in docs/BACKLOG.md.

### ISA certifications

**Certification is derived, never hand-set.** The gear seeds carry no certification flag; a row is
ISA certified if and only if an entry in `isa_certified.json` matches it. **Since live editing phase 7**
([docs/live-editing/PHASE_7.md](../docs/live-editing/PHASE_7.md)) the entries — certificates and warnings — live in
the catalogue store and admins edit them on the site (`/admin/isa`, `slack_data/catalogue/isa.py`):
correct a field, set the match by picking products (names are derived, never typed), add an entry the
ISA has not listed (`slackdata-<n>`), retire one. Each is a log record flagged `safety`. A fresh capture
of the ISA's lists goes in with `python -m slack_data.catalogue.isa_import` (new entries unmatched,
with a `suggested_match` that is never applied). That file is the ISA's
approved-gear list (one entry per certificate), built from the committed raw capture
`isa_approved_data.csv` by `scripts/build_isa_certified.py`, with the same hand-adjudicated `match`
block as the warnings (the script keeps them across rebuilds). See
[PR #83](https://github.com/International-Slackline-Association/SlackData/pull/83) for what changed, and the [plan it was built from](https://github.com/International-Slackline-Association/SlackData/blob/5be24c10402cd1917d83385a9af001c142b622cc/ISA_CERTIFICATION_PLAN.md) (since
deleted) for the decisions behind it.

`load_data/load_isa_certifications.py` runs right after the warnings pass, gated on the
`ISAGearCertification` table being empty, and verifies ids against `"<brand> <name>"` the same way.
Its rules:

- **Only `exact` matches certify.** Anything else is reported and skipped.
- **Webbing and Webbing – Sewn Loop certificates** both certify the webbing row; **Intermittent
  Connection** certificates never do (the build leaves them unmatched, and the loader refuses them
  even if matched). Superseded certificates stay unmatched — newest only.
- **Seven types can be certified**: webbing / weblock / roller / leashring / grip / connector /
  leash (ISA:52 is the Highline Connector standard; ISA:37 certifies a leash tether or a sewn set). Kits and tree protectors have no certification
  field at all.

It writes, per certified row: `isa_certified = True`; `isa_certificate`, the primary certificate
number (on webbing the plain Webbing one, else the Sewn Loop one), which is what picks the stamp
image; and on **webbing only** `isa_class` — the certificate's letter (`ISA:41:A+` → `A+`), or, when
no certificate carries one, the letter its breaking strength earns (A+ ≥ 40, A ≥ 30, B ≥ 26,
C ≥ 22 kN, inclusive). Plus one `ISAGearCertification` row per (certificate × gear id) —
`models/isa_gear_certifications.py`, served read-only by `/isacertification` — with the full
certificate (standard version, lab, test date, manual, pictures as links). No FK, as with warnings.

All three gear-row fields are in `_EXCLUDED` (`submissions/fields.py`): certification is the ISA's
to state, and a hand-edit would be overwritten on the next seed. The old computed webbing
`classification` is gone. 28 rows are certified today: 18 before leashes (the 18th is connector 1,
the KingPin shackle) and 10 leash rows from four ISA:37 certificates. 6 certificates match nothing
(Intermittent Connection, one superseded) — tracked in docs/BACKLOG.md.

### Gear descriptions

Every gear seed can carry a `description`, loaded as-is and rendered on the detail page under the
specs, labelled "Manufacturer Description:". So it is the **maker's own product blurb, verbatim** —
never our paraphrase or translation. Leave out warning labels, ALL-CAPS disclaimers, site-wide
footer/legal text, stock notices and spec lists; trim only at the start or end, never splice out
the middle; whitespace may be tidied. English only: use the brand's English page, and if there is
none, leave the field unset. A shop's copy of the maker's text is fine.

### Co-listings — one product, several sellers

`brand_id` on a gear row says who **makes** the thing. It could not say "…and
Spider Slacklines sells the same webbing on their own site", which is true of
most of the Slack Inov range: the two companies co-list each other's gear, each
with their own product page. **`gear_sellers`**, a column on every gear model,
is that second statement — a list of seller brand NAMES, stored on the product.

- **The gear row stays one row.** A second row per seller would split the things
  that must not split — a correction filed against one copy, or an ISA recall
  landing on it, would leave the other displayed with a clean record. (That
  failure was live for the EQB/Spider `Bandit SH`/`SL` twins until they were
  merged; see below.) Ids are untouched, and so is every id already recorded in an ISA
  match block, a manufacturer credential or a bookmarked link.
- **It lives beside the item, in the item's own seed.** `"gear_sellers":
  ["Slack Inov"]` sits next to `"brand"` in `webbings.json`, `weblocks.json` and
  the rest — not in a side file of `(gear_type, gear_id)` cross-references,
  which is a second thing to keep in step with the seeds and a fresh chance to
  mistype an id on every line. The trade is deliberate: there is no per-seller
  price, product URL or stock flag, because a name is all we actually hold (see
  the provenance below).
- **A JSON column** (`list[str] | None`, `sa_column=Column(JSON)`), so a row
  with no sellers holds JSON `null`, not SQL NULL — filter it in Python, never
  with `.is_not(None)` in SQL. `[]` is never written: null is "none recorded".
- **Names are resolved at seed time**, by `load_data/load_seller_brands.py`,
  which runs **after every gear loader and just before the brand enrichment**
  (it reads the rows they wrote, and it can create a brand the enrichment must
  then reach). It canonicalizes each name (`weblocks.json` spells one maker
  "Spider slacklines"; the frontend compares against `brand_name`, so a variant
  matches nothing and errors nowhere), and reports-then-drops three things: a
  name with no `manufacturers.json` entry, a maker listed among its own sellers,
  and a duplicate. One bad name costs that name, not the boot.
- **A seller that makes nothing we hold is created there**, from its
  `catalog_id` in `manufacturers.json`. This is the one place a `Brand` row is
  born outside a gear loader, and it has to be: a shop that resells and
  manufactures nothing has no product to arrive with, so it would otherwise be
  the single kind of brand co-listings cannot name. `brand_catalog_id()` bounds
  it — an unrecognised name is a typo far more often than a new shop. Such a
  brand shows on the directory page with zero items, because inventory counts
  group gear rows by maker and know nothing about sellers.
- **Nobody may edit it through the API.** `gear_sellers` is in `_EXCLUDED` in
  `submissions/fields.py`, so it is absent from the manufacturer API (and was from
  the retired public suggestion box), and only admins change it on the site: who resells a product is ours to record, a maker
  does not get to declare (or delete) a competitor's shelf, and `changes` is a
  dict of strings that could not carry a list anyway.

**On the frontend** the sellers arrive with the item — no second fetch, no
index — and `utils/sellers.ts` is one function (`brandsFor`: maker first, then
the sellers, deduped). Two surfaces read it:

- the listing sidebar's **Brand** filter, whose pills match an item's maker
  *plus* every brand co-listing it (`config/brandGroup.ts`, via the derived
  `brands` field the listing page attaches);
- **"Also sold by"** on the gear detail page
  (`components/gear/AlsoSoldBy.tsx`, rendered by `GearDetailBody.tsx` under the
  price and above the ISA certification block) — each shop's name, linked to its
  brand page. docs/DESIGN.md § Also sold by.

Seeded today: **93 co-listings**, from six sources with very different
provenance.

- **Slack Inov ↔ Spider Slacklines**, 61: the two companies each sell the
  other's entire range, so every item made by one names the other, across all
  eight gear types. Recorded in bulk from the operator's statement, not from a
  per-product scrape — which is precisely why a name is the whole claim. No
  price, URL or per-shop stock flag is stored for any co-listing: none was
  sourced, and "does this shop still stock it" is a different question from the
  product's own `active`, which for a fair part of this range is `false`.
- **Aki Slacklines** sells 8 Landcruising webbings (White Magic, Unicorn, Wizard,
  Wave Tube, Wave Tube 19, Verve Red, Wave Tube 32 (Matrix Outer), Aloha/Tidal). Aki's founder
  founded and ran Landcruising (2008–2018), and Aki carried on part of the range.
  Recorded per product from the Wayback copies of Aki's shops, one way only: Aki
  sells Landcruising's webbing, not the reverse. White Magic and Unicorn were
  each held twice, once under each brand (rows 6+209, 7+210); on 2026-10-05 the
  Aki rows were folded into the Landcruising ones, along with their photos, so
  ids 209 and 210 no longer exist. Matrix Outer (115) and Aki's Wave Tube 32
  (152) proved to be one webbing and were merged on 2026-10-12 as
  `Wave Tube 32 (Matrix Outer)`, id 115, so id 152 no longer exists. Verve
  35mm is not co-listed: no Aki listing for it was found.
- **Spider Slacklines** sells EQB's `Bandit SH` and `Bandit SL` (weblocks 13,
  15). Each was held twice, once per brand (13+14, 15+16), and the ISA Bandit
  warning reached only the EQB copies. On 2026-10-07 the Spider rows were folded
  into the EQB ones, so ids 14 and 16 no longer exist. The Spider rows had named
  Slack Inov as a seller (from the bulk Slack Inov ↔ Spider entry above); that
  was not carried over, since it was a claim about Spider's range, not EQB's.
  Spider also sells EQB's `Paddle SH` (weblock 61) as its "Paddle Linelock": on
  2026-10-08 that Spider row (id 60, same 317 g / 14 kN / 50 kN) was folded into
  the EQB one the same way, Slack Inov seller dropped, and its two photos moved
  onto `eqb_paddle-sh` as `-2` and `-3`.
- **Slacktivity** sells four grips made by others: Slack Pro!'s LineGrip Alu G4,
  LineGrip G5 and HighlineGrip G2 (grips 1, 6, 9; Andy Riedrich's LineGrip in a
  "Black Edition") and Souz's Snatch 2.2 (grip 2). Recorded on 2026-10-08 from
  Slacktivity's own shop pages, live and archived.
- **Slack Pro!** sells Slack.fr's `Neon Light` (webbing 100). It was held twice,
  once per brand (100+154, same 25 mm / 57 g/m); on 2026-10-08 the Slack Pro!
  row was folded into the Slack.fr one, Slack.fr's specs kept, and its photo
  moved onto `slackfr_neon-light` as `-3`, so id 154 no longer exists.
- **SlackTech** (US, closed) sold 12 products made by others that we hold:
  BC's Aero 1 and Type 18 MKII, Slackline Industries' CoreTek and Sugoi
  (webbings 9, 18, 132, 133), the LineGrip Alu G4 (grip 1), Slackline
  Industries' BOSS LINE, TRICK LINE, BASE LINE and PLAY LINE kits and Gibbon's
  Jibline (trickline kits 8, 11, 16, starter kits 15, 51), YogaSlackers' eLine
  Light Kit (starter kit 25) and Van Beest's Green Pin 1/2" shackle (connector
  43). Recorded on 2026-10-17 from the Wayback copies of slacklinetechnology.com
  (2014–2019). Its own hardware (steel leash rings, quicklinks, shackles, oval
  carabiners, tree padding) is held as SlackTech rows.

**Not done here:** a redirect for merged rows (the Landcruising/Aki,
EQB/Spider `Bandit` and `Paddle`, Slack.fr/Slack Pro! `Neon Light`, and Matrix Outer/Wave Tube 32 pairs were merged without one, so their old ids 404), and anything on the **card** — the card shows the maker, because the
specs are the maker's, and inventory counts still assume one row is one product,
so a seller-only brand would read as "0 items" on the manufacturers page
however much it sells. (SlackX was that case until 2026-10-07, when it and
Radrigs became one brand, `SlackX (formerly RadRigs)` — SlackX continues the
RadRigs line, so it is the maker, not a seller.) See docs/BACKLOG.md.

### Read-only mode (`api/routing.py`)

Hosted, the catalogue is a SQLite baked into the Lambda image and opened `mode=ro&immutable=1`, so
writes cannot work. `register_routers(app, read_only=READ_ONLY)` therefore **does not mount the
`POST`/`PATCH`/`DELETE` routes at all** when `READ_ONLY` — they answer 405 and are absent from the
OpenAPI schema, rather than 403-ing per route. `/docs`, `/redoc` and `/openapi.json` are off too
(`ENABLE_DOCS=true` re-enables them). Local dev is unaffected: `READ_ONLY` is false, every route
mounts, and the loaders/tests work as before.

`tests/conftest.py` builds its app through the same `register_routers`, so the tests exercise the
routes production serves. `tests/test_read_only.py` is the regression guard — if a refactor of
`main.py` reinstates the write routes hosted, it fails there.

### Submissions (Phase 2) — a second, writable store

**The public "suggest a correction" box was retired in live editing phase 6** (D56,
[docs/live-editing/PHASE_6.md](../docs/live-editing/PHASE_6.md)): anyone with an ISA account edits instead, so
`POST /submissions`, its Turnstile captcha, honeypot and throttle are gone. What remains is the
store and the admin triage (`GET`/`PATCH /submissions`): suggestions sent before the switch-off,
until they are handled or expire, and the manufacturer API's photo-link to-dos. **A submission is a
note to the admin, not an edit** — the admin opens the item, edits it live, then marks the row
handled (`applied`). No JSON patch is applied by hand any more. See
[docs/plans/SUBMISSIONS_PLAN.md](../docs/plans/SUBMISSIONS_PLAN.md) for the history.

The important structural point: `register_routers` splits its routers in two. `CATALOG_ROUTERS` lose
their writes under `READ_ONLY`; `WRITABLE_ROUTERS` mount in full in every mode, because they write to
a **different database** — DynamoDB hosted, a separate SQLite file locally.

- **The submissions router takes no `SessionDep`.** Reaching for the catalogue session would pass
  every local test (where SQLite is writable) and fail on the live site. `tests/test_submissions.py`
  asserts it explicitly by wiring `get_session` to a dependency that raises.
- **Which store** is chosen by env var in `submissions/store.py`: `SUBMISSIONS_TABLE` → DynamoDB,
  otherwise `SUBMISSIONS_DB_PATH` (default `submissions.db` in the CWD). boto3 is imported lazily, so
  the suite and Cypress run with no AWS credentials and no boto3 installed.
- **Ids are monotonic ULIDs** (`utilities/ulid.py`), so sorting by primary key *is* sorting by
  creation time — which is the triage queue's whole contract ("pending, oldest first"). Monotonic
  within a millisecond, deliberately: plain ULIDs tie on a burst.
- **Correctable field names are derived**, never written down — `submissions/fields.py` reads each
  gear type's real `<X>Update` schema. `tests/test_frontend_contract.py` then checks the frontend's
  form offers only names that list contains.
- **Append-only.** The repository Protocol has no `delete`, and the hosted IAM role is not granted
  `dynamodb:DeleteItem`. Expiry is DynamoDB's TTL on `expires_at`.
- **No IP or user-agent was stored** — an anonymous suggestion box that logs IPs is not one.

### The manufacturer API (Phase 4) — brands updating their own gear

`POST /manufacturer/gear`, authenticated per brand. **We publish; they call.**
See [docs/plans/MANUFACTURER_API_PLAN.md](../docs/plans/MANUFACTURER_API_PLAN.md).

It reuses the submissions pipeline rather than forking it: an update becomes an
ordinary `Submission` with `kind="manufacturer"`, validated against the same
derived field list (`submissions/fields.py`). What differs is trust and shape.

- **Applied live since phase 5** when the site reads the catalogue store
  (`manufacturers/apply.py`, `may_write_directly()`); the rest of this section
  is the queue it falls back to without the store.
- **Auto-approved on arrival.** The sender makes the product, so there is no
  decision left — only the JSON edit and the redeploy. Records are stored
  `APPROVED`, which (via `expiry_for`) means they **never expire**: it is work
  outstanding. The admin's remaining move is "Mark handled" — or "Reject
  instead", which exists precisely because nobody judged it on the way in.
- **One call, N products, N records, one `batch_id`.** The review unit is one
  product's JSON patch; triage regroups them (`frontend/src/utils/batches.ts`).
  **Resolution is all-or-nothing**: if any item fails to match, nothing is
  stored, so that retry is always safe. The *writes* are a loop rather than a
  transaction (no `dynamodb:TransactWriteItems` is granted), so a store failure
  part-way answers 502 naming how many landed and the `batch_id` — a blind retry
  there duplicates them.
- **Identity is verify-then-self-heal** (`manufacturers/matching.py`), and it
  applies to the *brand* as well as the gear. `verify_brand()` runs on every
  route: `brand_id` is a seed-order autoincrement just like a gear id, and
  `register.py` resolves it against the operator's local catalogue, so a drifted
  id would otherwise hand a credential another company's inventory rather than
  erroring. A mismatch with the stored `brand_name` is a 503, not a guess.
  For the gear itself — ids drift with seed order, names collide, and we hold no
  SKU column. So: a brand
  discovers our ids from `GET /manufacturer/gear`, sends `gear_id` + `name`
  back, we check the id is **theirs** and that the name still agrees, fall back
  to matching the name within their own brand when it doesn't, refuse ambiguity
  rather than guessing, and **echo the resolved id back** so their mapping
  corrects itself. Same guard as `load_isa_warnings.py`.
- **`manufacturer_sku` is stored but matches nothing yet** — recorded now so
  brands never have to re-send it, and so it can be promoted into the root
  `*.json` later.
- **An API key, not a token** (docs/live-editing/PLAN.md D63–D65). A brand sends
  `Authorization: Bearer <client_id>:<secret>`; `verify_api_key` compares the
  secret against the `slackdata-brand-clients-*` record in constant time, and
  the record maps `client_id` → `brand_id`, which is what makes revocation one
  PutItem instead of a redeploy. The secret is stored readable (D64) so brands
  can later see it in their account — so that table never goes in the export.
  Until 2026-10 these were Cognito client-credentials clients in SlackData's
  own pool; that pool is retired (D62) and `onboard.py` now mints keys locally.
- **This router *does* take a `SessionDep`** — unlike `submissions_router` — and
  reads through it only, to answer "which of your products is this?". Reads are
  fine hosted; a write would pass every local test and fail live.
  `tests/test_manufacturer_api.py` wires a session whose writes raise.
- **Full write rights are designed for, not built.** `BrandPermission.WRITE`
  exists and is not honoured: `may_write_directly()` returns False structurally,
  because the hosted catalogue physically cannot be written. The per-item
  response already reports `applied: true/false`, so the day it flips, brands'
  integrations need no new field — and a test pins the current answer so the
  flip is deliberate.
- **Photos arrive as links, never as files.** `image_urls` on an item (up to
  `MAX_IMAGE_URLS`, http(s), added never replaced) is stored on the
  `Submission` and **not fetched by the API**, which leaves no outbound request
  to abuse. **Photos are uploaded by hand** (live editing phase 4): an admin
  opens each link from the triage row and adds the photo on the item's page,
  through Photos and manuals. Nothing in the repo downloads photos any more —
  the scripts that gathered them were removed with the old image trees. See
  docs/plans/MANUFACTURER_API_PLAN.md § Step 4 — photos as links.

Onboarding is a **CLI, not a route** (`python -m slack_data.manufacturers.register`):
minting credentials decides whose data a token can change, it happens a dozen
times a year, and an endpoint for it would be a permanent attack surface.

Sign-in (`api/auth.py`) is the ISA account: SlackData has no user pool of its own (D62), only an
app client the ISA made in its `isa-users` pool (D61). Three modes: `ISA_USER_POOL_ID` set → verify
the RS256 **ID** token against the pool's JWKS with `aud` = our client, then read the person's roles
from the people store on every request; unset **and hosted** → reject everything with 503, never
fall through; unset and local → a static `ADMIN_DEV_TOKEN`, which is a stored local admin. The first
admins come from `ADMIN_BOOTSTRAP_EMAILS` (verified ISA emails, from the deployer's shell — never in
the repo), granted once and logged; after that admins grant admins on `/admin`. That middle row is why the dev token is safe to have in
the repo. "Hosted" is `slack_data/deployment.py`'s `is_hosted()`: any one of the Lambda runtime's
`AWS_LAMBDA_FUNCTION_NAME`, `SLACKDATA_DEPLOYMENT=hosted` (set by `Dockerfile.lambda` and
`infra/serverless.yml`) or `READ_ONLY`. It no longer rests on `CATALOG_DB_PATH` alone, because live
editing stops baking the catalogue (docs/live-editing/PHASE_0.md). The captcha's fail-closed check asks
the same function.

### Non-model routers

`/fx/rates` (`api/routers/fx_router.py` + `utilities/fx.py`) — EUR-based exchange rates for the
frontend's display layer. **No model, no table, no DB access**, so it is safe under the hosted
read-only catalog. Rates are cached in a module-level dict with a TTL (the only cache available on
Lambda's read-only filesystem) and every failure path falls back to a baked-in table with
`stale: true` — a 5xx here would blank the price on every card. Prices themselves are **never**
converted in storage; see docs/DESIGN.md § Currency & Prices.

### In-progress models (branch `bungees_ringpadding`)

`Bungee` (`models/bungees.py`) and `RingPadding` (`models/ringpadding.py`) have models defined but **no seed JSON, no loader, no router, and no `Brand` back-reference** — intentionally, because no source data exists yet. They are not imported in `main.py`. To wire one up once data exists: add the `Brand._<type>` Relationship + computed field, a `<type>s.json`, a loader, a router, and register both in `main.py`.

## Loader pattern (`load_data/load_gear.py`)

**A gear seed entry is the item in the model's own vocabulary** (live editing phase 3, P3-A): the
`<X>Create` field names and enum values, plus `id` and `brand` (the maker's name) — `"id", "name",
"brand"` first, then the model's field order, unset fields left out. One loader,
`load_gear(session, collection)`, reads every type; `GEAR` maps a collection to its table model and
`Create` schema. Not in an entry: `brand_id` (resolved from `brand`), and the ISA's statements
(`isa_warning`, `isa_certified`, `isa_certificate`, `isa_class` — derived on every build). An entry
naming any other field is refused (`UnknownField`), never dropped. `to_entry` is `to_row`'s exact
inverse — `tests/test_loaders.py` round-trips every real entry — because the edit path writes
entries back.

Until 2026-10-13 each type had its own loader translating a scraped shape (`priceMeter`,
`breakingStrength`, weblocks' nested `specifications`/`pricing`, `manufacturer` as the brand key …).
`scripts/convert_gear_seeds.py` rewrote the seeds once through those loaders, and its `--check`
proved the built catalogue identical, every row of every table. The loaders are gone; the
translation is in git history.

Two exceptions to "the model's shape":
- **`stretch` on webbing** is a list of `{kn, percent}` in the seed and a JSON string on the model
  (`JSON_TEXT_FIELDS`).
- **`unmodelled`** holds what the old seeds carried that no model field does — the weblocks' SlackDB
  scrape (WLL, diverter diameter, efficiency, usage, its URLs) and four roller dimensions — kept
  verbatim, never loaded or edited. Promoting a value from it is a model change.

`[]` is never stored (null is "none recorded"). Reading the file and locating the repo root live in
`load_data/_seed_io.py` (`read_seed_json`, `seed_path`, `seed_sources`, `require_seed_id`).

**Every seed item carries an explicit `id`** — the first key in each object, in all eight gear
seeds — and the loaders assign it rather than letting SQLite autoincrement
(`_seed_io.require_seed_id`, called right after each `model_validate`). It is the catalogue's stable
identity: an id used to be a statement about where an item sat in its file, so inserting one product
mid-file shifted every id after it and silently re-pointed ISA warning match blocks, brand
credentials, submitted corrections and bookmarked links. A missing id is a hard error, never a
fallback to autoincrement.

**Brands work the same way**, one level up: `Brand.id` comes from `catalog_id` in
`manufacturers.json` via `load_data/brand_ids.py`, which `get_brand()` calls when it creates a row.
Left to autoincrement, a brand's id recorded which gear file named it first — and a manufacturer
credential is scoped by `brand_id`, so that drift hands one company another's inventory. All 76
entries have a `catalog_id`, including manufacturers we hold no gear for, so their first product
renumbers nothing. A gear seed naming a brand with no entry is refused (`UnknownBrand`).

`scripts/backfill_seed_ids.py` wrote today's assignment into the seeds — nothing was renumbered, so
every id already recorded anywhere stayed correct — and is also how a newly appended item or
manufacturer gets the next free number (`--check` verifies, exit 1 on drift).
`tests/test_seed_ids.py` holds the invariants, including a full seed of the real files and one that
loads `grips.json` **backwards** — the only check that fails if a loader goes back to letting SQLite
choose.

**Webbing `price` is per meter**, not per item; the field name doesn't say so. On tree protectors
`price_unit` says `single` or `pair`.

Timestamps (`release_date`) are unix milliseconds (`int | None`).

## Router pattern (`api/routers/<type>_router.py`)

**Every catalogue router is one call to `crud_router()`** (`api/routers/_crud.py`) — the nine of
them were byte-identical apart from names, so the five handlers are written once and parameterised
by model. A router file is now:

```python
from slack_data.api.routers._crud import crud_router
from slack_data.models.grips import Grip, GripCreate, GripPublic, GripUpdate

grip_router = crud_router(
    prefix="grip", model=Grip,
    create_model=GripCreate, public_model=GripPublic, update_model=GripUpdate,
)
```

What it builds, using `SessionDep`:
- `POST /` — `<X>.model_validate(create)`, add, commit, refresh
- `GET /` — paginated: `offset` (`ge=0`, default 0), `limit` (`le=100`, default 10)
- `GET /{<prefix>_id}` — 404 if missing
- `PATCH /{<prefix>_id}` — `model_dump(exclude_unset=True)` then `setattr` each field
- `DELETE /{<prefix>_id}` — returns `{"ok": True}`

`prefix` drives the URL prefix, the OpenAPI tag, the `{<prefix>_id}` path parameter and the handler
names (hence the `operationId`s); the 404 label is the model's class name. The path parameter and
the handler names are **published API surface** — `_crud.py` goes to some trouble to keep them
per-type rather than generic, and `tests/test_read_only.py` asserts the exact path template.

Register every new router in `main.py` via `app.include_router(...)`, and add it to
`CATALOG_ROUTERS` in `api/routing.py` so read-only mode strips its writes.

`isa_warning_router`, `isa_certification_router`, `fx_router` and `submissions_router` are hand-written — they are not CRUD over
a gear table.

### The API Gateway route/throttle invariant

`infra/serverless.yml` throttles three routes by name, and API Gateway rejects a `RouteSettings` key
whose route does not exist. Two ways that breaks, both of which took down a deploy on 2026-08-25:
the stage updating before the routes are created (fixed with an explicit `DependsOn`), and two route
keys normalising to one CloudFormation logical id (`POST /submissions` and `POST /submissions/`, so
the un-slashed one is now hand-declared in `resources.Resources`). `infra/check-routes.py` checks
both on the source — no AWS credentials, no `serverless package` — and is run by both
`infra/preflight.sh` and `tests/test_infra_routes.py`. **Adding a throttled route means adding it to
`RouteSettings` and to `HttpApiStage.DependsOn`.**

## Adding a new gear type (checklist)

1. **Model** — `models/<type>.py`: `Base<X>`, `<X>(table=True)`, `<X>Public`/`<X>Create`/`<X>Update`, enums, `brand` Relationship.
2. **Brand** — add `Brand._<type>` Relationship + `@computed_field` list in `brands.py`.
3. **JSON** — `<type>s.json` at repo root (array of objects in the model's field names), each with
   an explicit `id` (first key) and a `brand` that has an entry in `manufacturers.json`.
4. **Loader** — add the type to `GEAR` in `load_data/load_gear.py` (load order is its order), and
   to `COLLECTIONS` in `catalogue/documents.py`.
5. **Router** — `api/routers/<type>_router.py`: one `crud_router(...)` call.
6. **Wire up** — `include_router` in `main.py` (seeding follows `GEAR`).
7. **Ids** — add the file to `SEEDS` in `scripts/backfill_seed_ids.py`, to `SEEDS`/`MODELS` in
   `tests/test_seed_ids.py`, then run the script to number the new items.
8. **Re-seed** — delete `slack_data/database.db`, restart.

## Frontend ↔ Backend contract rule

**Always read the model files before writing frontend code that depends on field names, types, or enums.** Do not rely on docs/DESIGN.md, .claude/CLAUDE.md summaries, memory, or previous session history as the source of truth for the data schema. The canonical source is the Python model files in `slack_data/models/`. This applies to:

- Filter group definitions (which fields are filterable, what their enum values are)
- Spec row definitions on detail pages (field names, units, nullability)
- Card anatomy (which fields to display inline, which are always-present vs optional)
- TypeScript type definitions (must mirror the `Public` schema exactly)
- Cypress test assertions (data-field attributes, expected values)

Before writing any of the above, open the relevant `models/<type>.py` and `utilities/` files and read them. Do not assume — verify.

## Conventions

- Imports are absolute (`from slack_data....`).
- `manufacturers.json` (80 entries) at root **is loaded — but as an enrichment pass, not a creator**. Brand rows are still created on the fly by `get_brand()` with only a name; `load_manufacturers.py` then backfills `country` / `year_founded` / `website` / `socials` / `contact_email` / `active` / `slackline_focused` onto the rows that already exist, matching on `canonical_brand()`. Its `catalog_id` **is** read at creation time, though — that is where `Brand.id` comes from (see § Loader pattern). It never inserts a brand (an entry with no matching row means we hold no gear for that manufacturer — `load_seller_brands.py` is the one pass that will insert one, for a seller-only brand). It **must run after every pass that creates a brand row** — the gear loaders and the seller-name pass, and is gated on "no brand has a country yet" rather than on an empty table. `contact_email` is the one field here that is **ours, not SlackDB's** — scraped from each manufacturer's own site (38/77 as of 2026-09-02; the rest publish a contact form only, or have no site left). `metadata.email_source` in the JSON records that provenance.
- **Spider Slacklines data: default to their US Shopify, slacklines.us.** spider-slacklines.com
  (and slack-inov.com, the same shop platform) sit behind a Cloudflare challenge and answer 403 to
  scripts. Most of the old Wayback snapshots are dead or outdated, so don't spend time on them.
  slacklines.us is open, and Shopify serves it as JSON:
  `https://slacklines.us/products.json?limit=250&page=N` gives the whole catalogue (~108 products),
  and `https://slacklines.us/products/<handle>.json` gives one product. Each product carries
  variants (size and Spider's ref as `sku`, e.g. `LHSO2`), the description HTML, and every photo as
  a `cdn.shopify.com` URL (`images[].src`). `variant_ids` on an image says which size it shows.
  Photos are no longer gathered by script: save the ones wanted and upload them on the item's page
  (Photos and manuals), which resizes them. No screenshots are needed. Prices there are USD; for EUR
  prices or a still-sold check, list the rows and ask the operator. Products only on Spider's EU
  shop (e.g. the D shackles) need a browser.
- Country is stored as the `Country` enum's **full display name** (`"Germany"`), not an ISO code; `get_country()` in `utilities/countries.py` maps the sources' alpha-2 codes onto the enum.
- `BrandPublic` only declares `webbings` in its response schema — other gear lists exist on the ORM model via `@computed_field` but may not serialize in API responses.
- No auth — all endpoints are open.
- Known small artifacts: some routers carry a copy-paste variable name (`heroes`); a `reccomended_line_length` typo in the bungee model.

## What to ignore

- `venv/`, `.venv/` — local environments (dependencies)
- `database.db` / `*.db` — generated SQLite, recreated at runtime
- `slackdata.egg-info/`, `uv.lock` (unless changing deps), `.git/`
- Full contents of `webbings.json` / `weblocks.json` (~120–155 KB) — read one item for the schema, not the whole file
