// Renders the partner onboarding pages (data/onboarding.json, ADR 0008) under dist/onboarding/.
//   /onboarding/            who it is for, the two lanes, what is not here, glossary, how the calls were checked
//   /onboarding/vendor/     the vendor journey, step by step, call by call
//   /onboarding/seller/     the seller journey
//   /onboarding/calling/    the conventions every caller needs and where the gateway is
//   /onboarding/reference/  every operation the journeys use, linked to the generated API reference
// Documentation only: no script, no form, no request. Method, path, fields and responses come from the producers'
// OpenAPI documents through scripts/collect-onboarding.mjs; the prose comes from model/onboarding/.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dLong = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// `backticked` words in spec text become <code>; everything else is escaped
const rich = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const LANES = ['vendor', 'seller'];

export function onboardingView(data) {
  const c = data.counts;
  return { operations: c.operations, verified: c.verified, contexts: c.contexts, vendorSteps: c.steps.vendor, sellerSteps: c.steps.seller, gaps: c.gaps };
}

export function renderOnboarding({ data, cfg, updatedLabel, boards }) {
  const D = data;
  const pages = [];
  const docs = (p) => `${cfg.docsUrl}${p}`;
  const youAre = (lane, actor) => actor === lane;
  const stepHref = (lane, id) => `/onboarding/${lane}/#step-${id.toLowerCase()}`;
  const laneOf = (id) => (id.startsWith('V') ? 'vendor' : 'seller');
  const verifiedOn = D.verified.at ? dLong(D.verified.at) : null;

  // ------------------------------------------------------------ page shell
  const NAV = [['/onboarding/', 'Onboarding', 'hub'], ['/onboarding/vendor/', 'Vendor', 'vendor'], ['/onboarding/seller/', 'Seller', 'seller'], ['/onboarding/calling/', 'Calling the API', 'calling'], ['/onboarding/reference/', 'Reference', 'reference']];
  const layout = ({ path: p, title, description, current, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · IQVO partner onboarding</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0B1D2D">
<meta name="color-scheme" content="light">
${cfg.siteUrl ? `<link rel="canonical" href="${cfg.siteUrl}${p}">\n` : ''}<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/main.css">
<link rel="stylesheet" href="/assets/css/eng.css">
<link rel="stylesheet" href="/assets/css/onb.css">
</head>
<body class="eng onb">
<a class="skip" href="#main">Skip to content</a>
<div class="sticky">
<p class="banner" role="note">
  <strong>A study project.</strong>
  <span>Not a product, not production, not affiliated with any company.</span>
</p>
<header class="enav" id="top">
  <div class="wrap enav__in">
    <a class="brand" href="/" aria-label="IQVO Warehouse Systems, landing page">
      <img src="/assets/img/iqvo-logo.png" width="130" height="46" alt="IQVO Warehouse Systems">
    </a>
    <nav class="enav__nav" aria-label="Onboarding">
      <ul class="enav__links">
${NAV.map(([href, label, id]) => `        <li><a href="${href}"${id === current ? ' aria-current="page"' : ''}>${label}</a></li>`).join('\n')}
      </ul>
    </nav>
  </div>
</header>
</div>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap foot__grid">
    <div class="foot__brand">
      <img src="/assets/img/iqvo-logo.png" width="119" height="42" alt="IQVO Warehouse Systems" loading="lazy">
      <p class="foot__tag">Inventory + Queue + Value + Orchestration. A study of Domain-Driven Design with AI agents.</p>
    </div>
    <div class="foot__disc">
      <h2 class="mono foot__h">Disclaimer</h2>
      <p>This project is a domain-driven design study. It is not associated with, endorsed by or affiliated with any company, and it uses no company&rsquo;s code, data, logos or trademarks. All names, figures and examples are illustrative or synthetic.</p>
    </div>
    <div class="foot__made">
      <h2 class="mono foot__h">How these pages were made</h2>
      <p>The journeys were written by AI agents and directed by a human. Every method, path, field and response was read from the services&rsquo; own OpenAPI documents on <code>origin/develop</code> by <code>scripts/collect-onboarding.mjs</code> on ${esc(updatedLabel)}. There is no commercial service to sign up for.</p>
    </div>
  </div>
  <div class="wrap foot__base mono">
    <span>MIT licence</span>
    <a href="/">Landing page</a>
    <a href="/onboarding/">Onboarding</a>
    <a href="/eventstorming/">EventStorming</a>
    <a href="/briefings/">Executive briefings</a>
    <a href="#top">Back to top ↑</a>
  </div>
</footer>
</body>
</html>
`;
  const page = (p) => pages.push({ file: `${p.path.replace(/^\//, '')}index.html`, html: layout(p) });
  const crumbs = (label) => `<nav class="crumbs mono" aria-label="Breadcrumb"><ol><li><a href="/onboarding/">Onboarding</a></li><li><span aria-current="page">${esc(label)}</span></li></ol></nav>`;

  // ------------------------------------------------------------ shared pieces
  const who = (lane, actor) => {
    const [label] = D.actors[actor];
    return `<span class="who ${youAre(lane, actor) ? 'who--you' : 'who--net'}">${esc(youAre(lane, actor) ? 'You' : label)}</span>`;
  };
  const seen = (c) => (c.verified
    ? `<span class="seen seen--y" title="Answered ${c.verified} in the checked run">answered ${c.verified}</span>`
    : '<span class="seen seen--n">not run</span>');
  const verb = (m) => `<span class="verb verb--${m.toLowerCase()}">${m}</span>`;

  function curl(c) {
    const q = c.query ? `?${Object.entries(c.query).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}` : '';
    const lines = [`curl -X ${c.method} '${D.gateway}${c.url}${q}'`];
    if (c.idempotencyKey) lines.push('  -H "Idempotency-Key: $(uuidgen)"');
    if (c.example) {
      lines.push("  -H 'Content-Type: application/json'");
      lines.push(`  -d '${JSON.stringify(c.example, null, 2).replace(/'/g, "'\\''")}'`);
    }
    return lines.join(' \\\n');
  }

  function callHtml(c, lane, n) {
    const label = `${c.method} ${c.url}`;
    const query = c.params.filter((p) => p.in === 'query');
    const runnable = !c.hasBody || c.example;
    const fields = c.fields.length ? `
        <div class="tw" tabindex="0" role="region" aria-label="Request fields of ${esc(label)}"><table class="t t--onb">
          <thead><tr><th scope="col">Field</th><th scope="col">Needed</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>
          <tbody>${c.fields.map((f) => `
            <tr><th scope="row"><code>${esc(f.name)}</code></th><td>${f.required ? 'required' : 'optional'}</td><td>${esc(f.type)}</td><td>${[f.enum ? `One of ${f.enum.map((e) => `<code>${esc(e)}</code>`).join(', ')}.` : '', rich(f.text)].filter(Boolean).join(' ') || '—'}</td></tr>`).join('')}
          </tbody></table></div>` : '';
    const qs = query.length ? `
        <p class="call__q"><b>Query:</b> ${query.map((p) => `<code>${esc(p.name)}</code>${p.required ? ' (required)' : ''}`).join(', ')}.</p>` : '';
    return `
      <div class="call" id="call-${lane}-${n}">
        <p class="call__line">${verb(c.method)} <code class="call__url">${esc(c.url)}</code></p>
        <p class="call__meta mono">${esc(c.context)} · <code>${esc(c.operationId)}</code> · ${seen(c)} · <a href="${docs(c.docs)}" rel="noopener">full reference ↗</a></p>${c.note ? `
        <p class="call__note">${esc(c.note)}</p>` : ''}${qs}${fields}${runnable ? `
        <pre class="curl" tabindex="0" role="region" aria-label="Example request, ${esc(label)}"><code>${esc(curl(c))}</code></pre>` : `
        <p class="call__note">The request body is in the reference.</p>`}
        <ul class="resp" aria-label="Answers of ${esc(label)}">${c.responses.filter((r) => r.status < 500).map((r) => `
          <li><b class="resp__s resp__s--${r.status < 300 ? 'ok' : 'no'}">${r.status}</b><span>${rich(r.text)}</span></li>`).join('')}
        </ul>
      </div>`;
  }

  const tracker = (lane, { compact = false } = {}) => {
    const L = D.lanes[lane];
    return `<ol class="track${compact ? ' track--compact' : ''}">${L.steps.map((s, i) => `
      <li><a href="${stepHref(lane, s.id)}"><span class="track__n">${i + 1}</span><span class="track__t">${esc(s.title)}</span></a>${who(lane, s.actor)}</li>`).join('')}
    </ol>`;
  };

  // ------------------------------------------------------------ /onboarding/
  const C = D.counts;
  const laneCard = (lane) => {
    const L = D.lanes[lane];
    const mine = C.registrationByPartner[lane];
    const reg = C.registrationSteps[lane];
    return `
      <article class="lane">
        <p class="kicker">${esc(L.short)} lane</p>
        <h3>${esc(L.title)}</h3>
        <p>${esc(L.who)}</p>
        <dl class="lane__facts">
          <div><dt>steps</dt><dd>${L.steps.length}</dd></div>
          <div><dt>registration steps</dt><dd>${reg}</dd></div>
          <div><dt>of those, yours to call</dt><dd>${mine}</dd></div>
        </dl>
        <p class="lane__out"><b>When you are done:</b> ${esc(L.outcome)}</p>
        <p class="cta"><a class="btn btn--solid" href="/onboarding/${lane}/">Open the ${esc(L.short.toLowerCase())} steps</a></p>
      </article>`;
  };
  page({
    path: '/onboarding/', current: 'hub', title: 'Partner onboarding',
    description: `How another company would apply to the IQVO study network and start using it: ${C.steps.vendor} vendor steps and ${C.steps.seller} seller steps, with every API call named.`,
    body: `
<section class="ehero"><div class="wrap">
  <p class="kicker">Partner onboarding</p>
  <h1>Join the network, <em>call by call.</em></h1>
  <p class="lede">How another company would apply to this network, be approved and start using its warehousing: who makes each call, what to send, what comes back and what to do next.</p>
  <p class="callout"><strong>Read this first.</strong> This is the onboarding documentation of a study network. There is no commercial service and no public API address. ${esc(D.availability)} The pages describe the APIs as they are built, including what is missing: <a href="#not-here">${plural(C.gaps, 'gap')}, listed below</a>.</p>
  <dl class="engband engband--light" aria-label="These pages in numbers">
    <div><dt>vendor steps</dt><dd>${C.steps.vendor}</dd></div>
    <div><dt>seller steps</dt><dd>${C.steps.seller}</dd></div>
    <div><dt>API operations named</dt><dd>${C.operations}</dd></div>
    <div><dt>of those, run and answered</dt><dd>${C.verified}</dd></div>
    <div><dt>services behind them</dt><dd>${C.contexts}</dd></div>
  </dl>
</div></section>

<section class="esec esec--white" id="lanes"><div class="wrap">
  <h2>Pick your lane</h2>
  <p class="sec-lede">A partner is a vendor, a seller or both. Each lane is a numbered path with one action per step, and both start the same way: you apply, and a network partner manager reviews and decides.</p>
  <div class="lanes">${LANES.map(laneCard).join('')}
  </div>
  <p class="callout callout--plain"><strong>In a new network the vendor lane comes first.</strong> A seller can only send stock to an active node, and a node exists only after a vendor has registered it and the network has activated it. Nothing seeds receiving nodes.</p>
</div></section>

<section class="esec" id="steps"><div class="wrap">
  <h2>The two paths at a glance</h2>
  <p class="sec-lede">The label on each step says who makes the call. <span class="who who--you">You</span> is your own system. Any other label is the network acting for you.</p>
  <div class="cols cols--2">${LANES.map((lane) => `
    <div>
      <h3>${esc(D.lanes[lane].short)}: ${esc(D.lanes[lane].title.toLowerCase())}</h3>
      ${tracker(lane, { compact: true })}
    </div>`).join('')}
  </div>
</div></section>

<section class="esec esec--white" id="not-here"><div class="wrap">
  <h2>What is not here</h2>
  <p class="sec-lede">Partner programmes of large marketplaces share a familiar shape: sign-up, review, credentials, a sandbox. This network has an application and a review, both as API calls, and not the rest. It is better to know before you start.</p>
  <div class="tw" tabindex="0" role="region" aria-label="What is not here"><table class="t t--onb">
    <thead><tr><th scope="col">A partner programme usually has</th><th scope="col">This network has</th><th scope="col">What it means for you</th></tr></thead>
    <tbody>${D.gaps.map((g) => `
      <tr id="gap-${g.id.toLowerCase()}"><td>${esc(g.usual)}</td><td>${esc(g.here)}</td><td>${esc(g.means)}</td></tr>`).join('')}
    </tbody></table></div>
</div></section>

<section class="esec" id="services"><div class="wrap">
  <h2>The services you will talk to</h2>
  <div class="tw" tabindex="0" role="region" aria-label="The services"><table class="t t--onb">
    <thead><tr><th scope="col">Service</th><th scope="col">What it is</th><th scope="col">Gateway path</th><th scope="col">Operations used here</th></tr></thead>
    <tbody>${Object.entries(D.contexts).map(([id, c]) => `
      <tr><th scope="row"><a href="${boards.has(id) ? `/eventstorming/contexts/${id}/` : `${cfg.githubUrl}/${id}`}">${esc(id)}</a></th><td>${esc(c.purpose)}</td><td><code>${esc(c.prefix)}</code></td><td>${c.used} of ${c.operations}</td></tr>`).join('')}
    </tbody></table></div>
  <p class="muted">The conventions they share are on <a href="/onboarding/calling/">Calling the API</a>. Every operation named in the steps is listed on the <a href="/onboarding/reference/">reference page</a>.</p>
</div></section>

<section class="esec esec--white" id="verified"><div class="wrap">
  <h2>How the calls were checked</h2>
  ${verifiedOn ? `<p class="sec-lede">On ${esc(verifiedOn)} both journeys were run from the first call to the last. ${C.verified} of the ${C.operations} operations named on these pages answered with a success code in that run, and each carries an <span class="seen seen--y">answered</span> mark with the code it returned.</p>
  <p><b>What was run:</b> ${esc(D.verified.scope)}</p>
  <p>The other ${C.operations - C.verified} are marked <span class="seen seen--n">not run</span>. Their method, path and fields still come from the specification, but nobody watched them answer. The <a href="/onboarding/reference/">reference page</a> shows which they are.</p>` : '<p class="sec-lede">No run has been recorded. Every call is marked <span class="seen seen--n">not run</span>.</p>'}
</div></section>

<section class="esec" id="glossary"><div class="wrap">
  <h2>Words used on these pages</h2>
  <dl class="gloss">${D.glossary.map(([t, d]) => `
    <div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}
  </dl>
</div></section>`,
  });

  // ------------------------------------------------------------ /onboarding/<lane>/
  for (const lane of LANES) {
    const L = D.lanes[lane];
    const other = LANES.find((x) => x !== lane);
    let n = 0;
    const phases = [];
    for (const s of L.steps) { if (!phases.length || phases[phases.length - 1].id !== s.phase) phases.push({ id: s.phase, steps: [] }); phases[phases.length - 1].steps.push(s); }
    const stepHtml = (s, i) => {
      const next = L.steps[i + 1];
      return `
    <article class="step" id="step-${s.id.toLowerCase()}">
      <header class="step__head">
        <span class="step__n" aria-hidden="true">${i + 1}</span>
        <div>
          <h3><span class="visually-hidden">Step ${i + 1}: </span>${esc(s.title)}</h3>
          <p class="step__who">${who(lane, s.actor)} ${esc(D.actors[s.actor][1])}</p>
        </div>
      </header>
      <p class="step__why">${esc(s.why)}</p>${s.calls.map((c) => callHtml(c, lane, ++n)).join('')}${s.tips.length ? `
      <ul class="tips" aria-label="Tips">${s.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${s.keep ? `
      <p class="keep"><b>Keep:</b> <code>${esc(s.keep)}</code>. A later step needs it.</p>` : ''}
      <p class="step__next mono">${next ? `<a href="#step-${next.id.toLowerCase()}">Next: ${esc(next.title)} ↓</a>` : `<a href="/onboarding/${other}/">The ${esc(D.lanes[other].short.toLowerCase())} steps →</a>`}</p>
    </article>`;
    };
    let idx = 0;
    page({
      path: `/onboarding/${lane}/`, current: lane, title: `${L.short} onboarding`,
      description: `${L.title}: ${L.steps.length} steps, each with who makes the call, the request and the answers.`,
      body: `
<section class="ehero ehero--sm"><div class="wrap">
  ${crumbs(`${L.short} steps`)}
  <p class="kicker">${esc(L.short)} lane · ${plural(L.steps.length, 'step')}</p>
  <h1>${esc(L.title)}</h1>
  <p class="lede">${esc(L.who)}</p>
  <p class="callout"><strong>You apply; the network decides.</strong> Of the ${plural(C.registrationSteps[lane], 'registration step')}, ${C.registrationByPartner[lane]} are yours to call. The label on each step says who calls. There is no authentication and no public API address: the examples use the study&rsquo;s local gateway, <code>${esc(D.gateway)}</code>. ${esc(D.availability)}</p>
</div></section>

<section class="esec esec--white" id="before"><div class="wrap">
  <div class="cols cols--2">
    <div>
      <h2>Before you start</h2>
      <ul class="ticks ticks--plain">${L.prerequisites.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <p class="muted">The rules that apply to every call are on <a href="/onboarding/calling/">Calling the API</a>.</p>
    </div>
    <div>
      <h2>The steps</h2>
      ${tracker(lane)}
    </div>
  </div>
</div></section>
${phases.map((ph) => `
<section class="esec" id="phase-${ph.id}"><div class="wrap">
  <h2>${esc(D.phases[ph.id])}</h2>${ph.steps.map((s) => stepHtml(s, idx++)).join('')}
</div></section>`).join('')}

<section class="esec esec--white" id="done"><div class="wrap">
  <h2>When you are done</h2>
  <p class="sec-lede">${esc(L.outcome)}</p>
  <p class="cta"><a class="btn btn--solid" href="/onboarding/${other}/">Open the ${esc(D.lanes[other].short.toLowerCase())} steps</a> <a class="btn btn--ghost" href="/onboarding/reference/">Every operation in one table</a></p>
</div></section>`,
    });
  }

  // ------------------------------------------------------------ /onboarding/calling/
  page({
    path: '/onboarding/calling/', current: 'calling', title: 'Calling the API',
    description: 'The rules every call to the IQVO study network follows: idempotency keys, problem documents, asynchronous vendor writes, paging, and where the gateway is.',
    body: `
<section class="ehero ehero--sm"><div class="wrap">
  ${crumbs('Calling the API')}
  <p class="kicker">Calling the API</p>
  <h1>The rules every call follows</h1>
  <p class="lede">${C.contexts} services, one set of conventions. Read this once and the steps become short.</p>
</div></section>

<section class="esec esec--white" id="where"><div class="wrap">
  <h2>Where the API is</h2>
  <p class="sec-lede">There is no public address. The gateway runs on the study&rsquo;s local cluster and the examples on these pages call it at <code>${esc(D.gateway)}</code>. ${esc(D.availability)} To try a call you run the fleet yourself; the <a href="${cfg.githubUrl}/warehouse-infra" rel="noopener">warehouse-infra repository ↗</a> holds the deployment.</p>
  <div class="tw" tabindex="0" role="region" aria-label="The services and their conventions"><table class="t t--onb">
    <thead><tr><th scope="col">Service</th><th scope="col">Gateway path</th><th scope="col">Writes that take a key</th><th scope="col">Asynchronous writes</th><th scope="col">Operations with a rate limit</th><th scope="col">Authentication</th></tr></thead>
    <tbody>${Object.entries(D.contexts).map(([id, c]) => `
      <tr><th scope="row">${esc(id)}</th><td><code>${esc(c.prefix)}</code></td><td>${c.writesWithKey} of ${c.writes}</td><td>${c.asyncWrites}</td><td>${c.rateLimited} of ${c.operations}</td><td>${c.authenticated ? 'declared' : 'none'}</td></tr>`).join('')}
    </tbody></table></div>
  <p class="muted">Counted from each service&rsquo;s OpenAPI document. A rate-limited operation answers <code>429</code> with a <code>Retry-After</code> header; wait that long and send the same request again.</p>
</div></section>

<section class="esec" id="conventions"><div class="wrap">
  <h2>Conventions</h2>
  <div class="conv">${D.conventions.map((c) => `
    <article id="${esc(c.id)}"><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></article>`).join('')}
  </div>
</div></section>

<section class="esec esec--white" id="examples"><div class="wrap">
  <h2>Reading the examples</h2>
  <ul class="ticks ticks--plain">
    <li>A part of a path in braces, such as <code>{nodeId}</code>, is a value you got from an earlier step. Replace it, braces included.</li>
    <li><code>$(uuidgen)</code> makes a new idempotency key each time the command runs. Keep the value yourself when you want a retry to be recognised.</li>
    <li>The ids in the request bodies are examples. Yours will differ.</li>
    <li>Answers in the 500 range are left out of the lists: they mean the service failed, and the request can be sent again.</li>
  </ul>
  <p class="cta"><a class="btn btn--solid" href="/onboarding/vendor/">Vendor steps</a> <a class="btn btn--ghost" href="/onboarding/seller/">Seller steps</a></p>
</div></section>`,
  });

  // ------------------------------------------------------------ /onboarding/reference/
  page({
    path: '/onboarding/reference/', current: 'reference', title: 'Operations reference',
    description: `The ${C.operations} API operations the onboarding steps use, with the step that uses each and a link to its full reference.`,
    body: `
<section class="ehero ehero--sm"><div class="wrap">
  ${crumbs('Reference')}
  <p class="kicker">Reference · ${plural(C.operations, 'operation')}</p>
  <h1>Every operation the steps use</h1>
  <p class="lede">One row per operation, grouped by service. The link at the end of a row opens the generated reference with the full request and response schemas.</p>
</div></section>

<section class="esec esec--white" id="operations"><div class="wrap">${Object.entries(D.contexts).map(([id, c]) => `
  <h2 id="ref-${id}">${esc(id)}</h2>
  <p class="muted">${esc(c.purpose)} Read at revision <code>${esc(c.revision)}</code>.</p>
  <div class="tw" tabindex="0" role="region" aria-label="Operations of ${esc(id)}"><table class="t t--onb t--ref">
    <thead><tr><th scope="col">Operation</th><th scope="col">What it does</th><th scope="col">Used in</th><th scope="col">Key</th><th scope="col">Checked</th><th scope="col">Reference</th></tr></thead>
    <tbody>${D.reference.filter((r) => r.context === id).map((r) => `
      <tr id="op-${esc(r.operationId)}"><th scope="row">${verb(r.method)} <code>${esc(r.url)}</code></th><td>${esc(r.summary.replace(/\s*\([A-Za-z]+\)$/, ''))}${r.async ? ' <span class="tag">async</span>' : ''}</td><td>${r.steps.map((s) => `<a href="${stepHref(laneOf(s), s)}">${esc(s)}</a>`).join(', ')}</td><td>${r.method === 'GET' ? '—' : (r.idempotencyKey ? 'yes' : 'no')}</td><td>${seen(r)}</td><td><a href="${docs(r.docs)}" rel="noopener"><code>${esc(r.operationId)}</code> ↗</a></td></tr>`).join('')}
    </tbody></table></div>`).join('')}
  <p class="muted"><b>Key</b> says whether a write takes an Idempotency-Key. <b>Checked</b> is the success code the operation returned in the run described on the <a href="/onboarding/#verified">overview</a>, or &ldquo;not run&rdquo;.</p>
</div></section>`,
  });

  return pages;
}
