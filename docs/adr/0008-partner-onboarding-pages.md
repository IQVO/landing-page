# ADR 0008: Partner onboarding pages under /onboarding/

- **Status**: Accepted
- **Date**: 2026-12-27
- **Context**: The fleet has two front doors for another company: `seller-inbound` (a seller sends
  stock into the network) and `vendor-connectivity` (a vendor operates nodes for it). Their
  OpenAPI references say what each operation does, but nothing told a newcomer the order of the
  calls, who makes each one, or what the network does not offer. The owner asked for a portal at
  `/onboarding`, shaped like the developer documentation of large marketplace partner
  programmes: a numbered path, one action per step, prerequisites, the request, the answers, the
  next step.
- **Decision**: Add generated pages at `/onboarding/`, built like the EventStorming section
  (ADR 0006). Hand-authored journeys live in `model/onboarding/` (`vendor.json`, `seller.json`,
  `portal.json`) and carry only prose, an `operationId` per call and an example body.
  `scripts/collect-onboarding.mjs` reads each producer's `apis/openapi.yaml` and the gateway path
  in `warehouse-infra` `helm-values/<context>.yaml` on `origin/develop`, resolves every
  `operationId` to its method, path, parameters, request fields and responses, and writes
  `data/onboarding.json`. `scripts/onboarding.mjs` renders five pages inside `build.mjs`: the
  overview, one page per lane, the shared conventions and an operations reference. No method,
  path, field or status code is typed into the model or the HTML.
- **What the collector refuses**: an unknown `operationId`; a context with no clone, no spec or
  no gateway route; an example body that misses a required field, carries a field the schema
  does not know (the services decode bodies strictly), breaks an enum or a pattern, or holds a
  GTIN or SSCC with a wrong GS1 check digit; an undeclared or missing required query parameter.
  On any of these it writes nothing.
- **Documentation only**: the site's CSP is `default-src 'none'` and nginx answers GET and HEAD
  (ADR 0001), so the pages make no request and hold no form. `check.mjs` fails on a `<script>`,
  `<form>`, `<input>`, `<button>` or `<iframe>` in them. A registration form would need a
  backend and a CSP change; that is a separate decision.
- **Honest about what is missing**: the fleet is a study with no authentication and no public
  API host, and both registration calls are made by a network partner manager, not by the
  partner. The pages keep the study banner and the verbatim disclaimer, label every step with
  who makes the call, use the local gateway address in every example, and carry a "What is not
  here" table of eight gaps against the usual shape of a partner programme. No outside company
  is named or linked. Catalogue ownership follows the `offer-availability` spec as built:
  network merchandising writes catalogue items and listings, the seller reads them.
- **"Answered" marks**: `model/onboarding/verified.json` records which operations returned a
  success code in a hand run of both journeys, with the date and the scope of the run.
  `collect-onboarding.mjs --record <transcript.json>` writes it from a run's transcript, mapping
  each call to its `operationId` through the specs, and the collector drops a mark whose
  operation or status the spec no longer declares. The first run (2026-12-27) used builds of
  `origin/develop` of the four services on one machine with their own Postgres and Kafka,
  called directly; it did not go through the gateway, and the pages say so. An operation
  without a mark is shown as "not run".
- **Consequences**: `make onboarding` refreshes the data (needs the fetched sibling clones and
  `python3` with PyYAML: Node has no YAML parser, and `scripts/yaml_to_json.py` is the one
  non-stdlib piece, as `go` is for the clean-code scan). It joins the full reports refresh.
  `check.mjs` gates the five pages (banner, disclaimer, every step and call equal to the data,
  the reference links, the counts on the overview and on the landing band, the "no
  authentication" sentence, and a failure if a spec starts declaring authentication) and gives
  them their own size budget: 400 KB for the HTML plus `onb.css`, 120 KB per page. `onb.css` is
  linked only from these pages, so it is weighed with them and not in the landing page's 90 KiB
  CSS budget; the gate fails if any other page links it. The landing page gains a § 12 band, a
  nav link, a reports-list entry and a footer link. `/onboarding` without the slash is
  redirected by nginx (`try_files $uri $uri/`, `absolute_redirect off`); the smoke test asserts
  it.
- **Not decided here**: real self-registration (an application that is reviewed and approved)
  is domain work in the fleet, not a page. The owner deferred it. (Superseded by the amendment
  below.)

## Amendment (2026-12-27): both lanes start with the application

- **Context**: `partner-onboarding` v0.1.0 was released. A company submits an application, a
  network partner manager starts the review and approves or rejects it, and
  `PartnerApplicationApproved` makes `seller-inbound` (v0.1.11) and `vendor-connectivity`
  (v0.1.17) open the accounts. It is registered in `warehouse-infra` and not yet deployed: the
  study cluster cannot run it at the time of writing.
- **Decision**: both lanes start with the application and the status reads; review and decision
  are shown as the partner manager's steps; the account appears from the approval event and is
  read back (`getVendor`; a seller has no account read, so `getSellerScorecard`).
  `onboardSeller` and `onboardVendor` leave the steps and stay named in a tip as the manager's
  direct way to open an account. Gaps G1 and G2 now say what is still missing: no sign-up page
  and no deployment; no identity check and no notification.
- **Released is not deployed**: `portal.json` carries one `availability` sentence, shown on the
  overview, both lanes and the conventions page, and `check.mjs` requires it on the first three.
  It also requires each lane to start with the partner's `submitApplication` and the approval to
  be the manager's. Remove the sentence only after the services run on the cluster.
- **Run**: the marks come from a second hand run (five services from `origin/develop`, own
  Postgres and Kafka, no gateway): both journeys, the accounts opened only by events, plus
  rejection, withdrawal and the duplicate-id refusal. The run also showed that
  `createInboundPlan` accepts a case-packed line that is not a whole number of cases, and an
  item that does not exist, although the `seller-inbound` API reference says the quantity is
  checked; the pages describe the behaviour seen, and the fix belongs to that service.
