# landing-page

The public landing page for **IQVO** (Inventory + Queue + Value + Orchestration): a static site, served by nginx, that
explains the project as a Domain-Driven Design study and as an open experiment in AI agents, persistent memory and harness
engineering across different LLMs. It owns marketing copy, the IQVO visual presentation and a small set of numbers it counts
from the other repositories. It does **not** own any domain model, API or documentation content: the documentation lives in
[warehouse-docs](https://github.com/IQVO/warehouse-docs) and this page links to it.

## Disclaimer

This project is a domain-driven design study. It is not associated with, endorsed by or affiliated with any company, and it uses no company's code, data, logos or trademarks. All names, figures and examples are illustrative or synthetic.

## Documentation

This README and the two ADRs are the whole documentation. The page itself is the product; the sections it contains:

| Section | What it says | Where the content comes from |
|---|---|---|
| Hero + event map | The question, the numbers, an interactive map of every bounded context | `data/facts.json` (contexts, routes, MCP/A2A surface) |
| 01 Experiment | The five variables: domain, agents, memory, harness, model | hand-written, links into warehouse-docs |
| 02 Models | Swap the LLM, keep the gates; git co-author trailer counts per model | `data/facts.json` (`ai.coAuthorTrailers`) |
| 03 AI usage | Who decides, who does, who checks; what git can prove; known limits | hand-written + `data/facts.json` |
| 04 Harness | Where each sensor runs, incidents that became tests, our own eval results | `warehouse-harness-template` (`HARNESS.md`, `INCIDENTS.md`, `EVALS.md`) |
| 05 Memory | The layers of durable knowledge and how long each survives | hand-written + `data/facts.json` (ADR and incident counts) |
| 06 Ecosystem | Six properties that make the system agent-friendly | hand-written + `data/facts.json` |
| 07 Engineering | The engineering study in five numbers, links to it | `data/engineering.json` |
| 08 Architecture | The architecture assessment in five numbers, links to it | `data/architecture.json` |
| 09 Clean code | The clean-code assessment in five numbers, links to it | `data/cleancode.json` |
| 10 Briefings | The executive briefings in five numbers, links to them | `data/briefings.json` |
| 11 EventStorming | The nine sticky colours, one real row, the counts, links to the big picture and the boards | `data/eventstorming.json` |
| 12 Onboarding | The partner onboarding pages in five numbers, links to the two lanes | `data/onboarding.json` |
| 13 Docs | Links to the documentation and the GitHub organisation | `site.config.json` |

The **engineering study** (`/engineering/`, [ADR 0003](docs/adr/0003-engineering-study-pages.md)) is generated, not written:

| Page | What it shows |
|---|---|
| `/engineering/` | Fleet KPIs; commits, PRs and CI per month and per ISO week; every project's commits and merged PRs per month; the quality scorecard; method and blind spots |
| `/engineering/weeks/<YYYY-Www>/` | One software-engineering report per ISO week: DORA-style proxies with week-on-week deltas, flow, quality signals, risks left open (still-red workflows, PRs open over 7 days, PRs over 1,000 lines), per program and per project, releases, every merged PR |
| `/engineering/projects/<repo>/` | One study per repository: score and its seven signals, lifetime KPIs, per-month table and chart, weekly commits/PRs/CI, tracked lines by class, churn, harness checklist, busiest workflows, recent PRs and releases |

The **architecture assessment** (`/architecture/`, [ADR 0004](docs/adr/0004-architecture-assessment-pages.md)) is generated the same way. It scores every repository against ten architectural fitness functions (Ford / Parsons / Kua; utility-tree shape after the SEI's ATAM): ports-and-adapters layout, domain purity, adapter symmetry, contract-first APIs, event-naming grammar, in-repo architecture tests, decision records, MCP isolation, test investment and CI green. `/architecture/` is the fleet matrix and method; `/architecture/projects/<repo>/` shows each project's checks, measured values, evidence and computed risk lines. `make architecture` recounts it from the sibling clones plus the same day's `engineering.json`; n/a checks are published as n/a.

The **clean-code assessment** (`/cleancode/`, [ADR 0007](docs/adr/0007-clean-code-assessment-pages.md)) is generated the same way. It measures every repository against ten clean-code checks: gofmt-clean tree, small functions (≤ 60 lines), flat control flow (nesting ≤ 4), small files (≤ 800 lines), documented API surface (≥ 90% of exported symbols), idiomatic names, debt markers (TODO/FIXME/HACK/XXX), duplicate function bodies, lint wired into CI and lefthook pre-commit hygiene. Seven checks come from `scripts/cleancode_scan.go` (a stdlib Go parser over an extracted `git archive` of each repository), three from git and the Makefiles/configs/workflows; `make cleancode` recounts them. `/cleancode/` is the matrix and method; `/cleancode/projects/<repo>/` shows each project's checks, measured values and evidence. Tests are excluded from the size checks; golint's stutter rule is counted but not scored (the CloudEvents grammar mandates entity-first event names).

The **executive briefings** (`/briefings/`, [ADR 0005](docs/adr/0005-executive-briefing-pages.md)) quote the reveal.js decks committed in each repository (`executive/index.html`) and present them per program — WMS/WES, retail network, yard management and storefront — on landing-template pages. Each program page draws its event-flow diagram from the context registry's real routes and each briefed project draws its hexagon from the counted adapters; contexts without a deck are listed as "not yet briefed". `make briefings` recounts from the sibling clones plus the day's `engineering.json`/`architecture.json`.

The **EventStorming pages** (`/eventstorming/`, [ADR 0006](docs/adr/0006-eventstorming-pages.md)) apply Alberto Brandolini's method to the whole ecosystem in the official sticky colours: a hub with the colour legend and a **big picture** wall of ten phases that touches every bounded context, then **one board per context** (`/eventstorming/contexts/<id>/`) with the pivotal events, every row (trigger, rule or facts, command, aggregate, events, who reacts next), hot spots and opportunities. The boards are a reconstruction from code and documentation, not a workshop. The hand-authored models live in `model/eventstorming/` (one JSON per context plus `ecosystem.json`); `make eventstorming` validates every sticky against `origin/develop` of the sibling repositories (events against AsyncAPI, commands against OpenAPI, aggregates against `internal/domain`, evidence paths against the git tree) and writes `data/eventstorming.json`. `node scripts/collect-eventstorming.mjs --digest <context>` prints what the sources say about one context and `--check <file>` validates one model.

The **partner onboarding pages** (`/onboarding/`, [ADR 0008](docs/adr/0008-partner-onboarding-pages.md)) tell another company, step by step and call by call, how it would apply to the retail network, be approved and start using it: a vendor lane (operate a node) and a seller lane (store stock), the conventions every call follows and a reference of every operation used. The journeys are hand-authored in `model/onboarding/` and carry only prose, an `operationId` per call and an example body; `make onboarding` reads the method, path, fields and responses from each producer's `apis/openapi.yaml` and the gateway path from `warehouse-infra` on `origin/develop`, validates every example against its schema and writes `data/onboarding.json` (needs `python3` with PyYAML). The pages are documentation only (no script, no form), label every step with who makes the call, and list what the network does not have: a sign-up page, identity checks, credentials, a public API host. Both lanes start with the partner's application (`partner-onboarding`, released and not yet deployed). `node scripts/collect-onboarding.mjs --check <file>` validates one journey; `--record <transcript.json>` turns a hand run of the journeys into `model/onboarding/verified.json`, the source of the "answered" marks.

## Architecture

No framework, no runtime dependency, no bundler. Node is used only for three small scripts; the shipped artifact is plain
HTML, CSS and JS plus self-hosted fonts.

```
src/                    what ships
  index.html            template: {{placeholders}} are filled from data/facts.json + site.config.json
  404.html
  assets/css/main.css   one stylesheet; tokens lifted from the IQVO logo
  assets/js/            boot.js (html.js flag), app.js (nav, reveal, tabs, bars), map.js, swap.js
  assets/fonts/         Bricolage Grotesque, Instrument Serif (italic), JetBrains Mono (SIL OFL, latin subset)
  assets/img/           iqvo-logo.png (transparent lockup), iqvo-mark.svg (vectorised mark)
data/facts.json         GENERATED by scripts/collect-facts.mjs, committed so builds work anywhere
data/engineering.json   GENERATED by scripts/collect-engineering.mjs (git + GitHub API), committed likewise
data/architecture.json  GENERATED by scripts/collect-architecture.mjs (git trees + engineering.json), committed likewise
data/cleancode.json     GENERATED by scripts/collect-cleancode.mjs (git trees + cleancode_scan.go + engineering.json), committed likewise
data/onboarding.json    GENERATED by scripts/collect-onboarding.mjs (producer OpenAPI documents + gateway paths), committed likewise
model/onboarding/       hand-authored journeys (prose + operationId + example body) and verified.json (which calls a hand run saw answer)
scripts/
  collect-facts.mjs     counts everything from the sibling repos; lays out the map deterministically
  collect-engineering.mjs  commits, PRs, CI runs, releases, lines and harness per repo, per ISO week and month
  collect-architecture.mjs  fitness-function results per repo: layout, domain purity, adapters, contracts, events, arch tests, ADRs, MCP, tests, CI
  engineering.mjs       renders the engineering study (overview, weekly reports, project studies) as static HTML + SVG
  architecture.mjs      renders the architecture assessment (overview + one page per project)
  cleancode_scan.go     counts the Go clean-code facts for one extracted repository tree (parser, no type info)
  collect-cleancode.mjs clean-code checks per repo: gofmt, sizes, docs, naming, markers, duplication, lint/hooks
  cleancode.mjs         renders the clean-code assessment (overview + one page per project)
  collect-briefings.mjs  parses the committed executive decks (speaker notes) and joins the day's counts
  briefings.mjs          renders the briefings hub + one landing page per program
  collect-eventstorming.mjs  proves every EventStorming board (model/eventstorming/*.json) against the sibling repos' sources
  eventstorming.mjs      renders the EventStorming hub, the big picture and one board per context
  collect-onboarding.mjs  proves every onboarding call (model/onboarding/*.json) against the producers' OpenAPI documents
  yaml_to_json.py        YAML -> JSON for that collector (PyYAML; Node has no YAML parser)
  onboarding.mjs         renders the onboarding overview, the two lanes, the conventions and the reference
  build.mjs             src/ -> dist/, content-hashes css/js, inlines the map data, renders /engineering/, /architecture/ and /cleancode/
  check.mjs             the gate: links, ids, a11y basics, CSP, size budget, facts consistency
  serve.mjs             dev preview only
  smoke.sh              nginx image smoke test
deploy/                 nginx.conf (container), nginx-host.example.conf (host install), security-headers.conf
design/og-image.html    source of src/og-image.jpg
```

Rules the build enforces (`scripts/check.mjs`): no external resource is ever loaded; no inline `<script>` or `style=""`, so the
strict CSP in `deploy/security-headers.conf` holds; every link target exists; every image has `alt`; one `<h1>`; the domain
counts sum to the context count; the map has exactly as many nodes and routes as the facts say; size budget (HTML 90 KiB,
CSS 90 KiB, JS 50 KiB, fonts 200 KiB, total 700 KiB; the generated `/engineering/` pages have their own: 4 MB of HTML, 250 KB per page; `/eventstorming/`: 2.5 MB, 180 KB per page; `/onboarding/`: 400 KB including its own stylesheet `onb.css`, 120 KB per page).
For the engineering study it also checks that every project and every week has its page, that per-project, per-month and per-week totals
add up to the fleet totals, and that each study page keeps the study-project banner and the verbatim disclaimer.

Accessibility: skip link, landmarks, visible focus, 44 px touch targets on coarse pointers, WCAG AA contrast on all text,
`prefers-reduced-motion` honoured (no pulses, no reveals, no stage animation), the map is operable by keyboard (arrow keys,
Home/End, Esc) and everything is readable with JavaScript disabled.

## Running it

```bash
make facts        # optional: recount from ../<repo> checkouts (reads origin/develop via git show)
make engineering  # optional: recount the engineering study (fetched ../ checkouts + GH_TOKEN or `gh auth`)
make check        # build + gate
make serve        # http://localhost:4173
make docker-test  # build the nginx image and smoke-test it read-only
make docker-run   # http://localhost:8080
```

| Setting | Where | Default | Effect |
|---|---|---|---|
| `SITE_URL` | env / `--build-arg` | `https://iqvo.cloud` (`site.config.json`) | Public origin, no trailing slash. Drives `canonical`, the Open Graph / Twitter tags, `sitemap.xml` and the `robots.txt` Sitemap line (all need absolute URLs). Empty in the config means those are omitted. |
| `DOCS_URL` | env / `--build-arg` | `https://iqvo.github.io/warehouse-docs` | Base of every documentation link. Point it at wherever the docs are served. |
| `docsUrl`, `githubUrl` | `site.config.json` | as above / `https://github.com/IQVO` | Same, for committed defaults. |
| `WS_ROOT` | env, `collect-facts` only | parent directory | Where the sibling repositories are checked out. |

## Deployment (nginx)

The page is public at **https://iqvo.cloud**, served by nginx. It is **not** published to GitHub Pages; CI verifies and publishes the image only.

Container (fleet-standard: `nginx-unprivileged`, uid 101, port 8080, digest-pinned bases shared with `ecosystem`):

```bash
docker build -t iqvo-landing-page --build-arg SITE_URL=https://iqvo.cloud .
docker run --rm -p 8080:8080 --read-only --tmpfs /tmp --tmpfs /var/cache/nginx --tmpfs /var/run iqvo-landing-page
```

Probes: `GET /healthz` returns `ok` (`Cache-Control: no-store`).

Host-installed nginx: `make build`, copy `dist/` to the web root and use `deploy/nginx-host.example.conf` plus
`deploy/security-headers.conf`. TLS and HSTS belong to the terminator and are deliberately not in these files.

Caching: css/js are content-hashed and served `immutable` for a year; fonts and images for 30 days; the HTML always
revalidates (`no-cache` + ETag), so a deploy is visible on the next request.

## Local development / quality gate

`make check` is the gate. Update the numbers with `make facts` (needs the sibling repositories fetched; it reads
`origin/develop`, never a working tree). `check.mjs` warns when `data/facts.json` is older than 45 days. Do not hand-edit
`data/facts.json` or any number in `src/index.html` that has a `{{placeholder}}`.

## Tests

`scripts/check.mjs` (offline, also run inside the Docker build) and `scripts/smoke.sh` (the built image). CI runs `make check`
then `make docker-test`. `node scripts/check.mjs --online` additionally HEADs every external link.

## Architecture Decision Records

| ADR | Decision |
|---|---|
| [0001](docs/adr/0001-static-html-on-nginx.md) | Static HTML/CSS/JS served by nginx; no Docusaurus, no framework, no GitHub Pages |
| [0002](docs/adr/0002-numbers-come-from-the-repositories.md) | Every figure on the page is counted from the repositories by a script |
| [0003](docs/adr/0003-engineering-study-pages.md) | A generated engineering study: one page per project, one report per ISO week |
| [0008](docs/adr/0008-partner-onboarding-pages.md) | Generated partner onboarding pages: two lanes, every call read from the producers' OpenAPI documents, documentation only |

## License

MIT. See [LICENSE](LICENSE). Fonts are SIL OFL 1.1; their licence texts ship next to the font files.
