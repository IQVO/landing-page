// Model-based test of the event map (map.js). The model holds the interaction state (colour mode,
// legend filter, selection, hover, idle tour) and derives from the real #map-data what every node,
// edge, legend button and the info panel must show.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { commands, load, model } from './page.mjs';

const strategy = (n) => (n.k === 'Core' ? 'Core' : n.k.startsWith('Generic') ? 'Generic' : 'Supporting');
const MODES = {
  domain: { keys: ['wms', 'wes', 'retail-network', 'storefront'], pick: (n) => n.d },
  strategy: { keys: ['Core', 'Supporting', 'Generic'], pick: strategy },
  agents: { keys: ['mcp', 'a2a'], pick: (n) => (n.m ? 'mcp' : 'a2a') },
};
const MODE_NAMES = Object.keys(MODES);

function setup() {
  const real = load('map');
  const { nodes, edges } = JSON.parse(real.doc.getElementById('map-data').textContent);
  const order = nodes.map((_, i) => i).sort((a, b) => (nodes[a].d + nodes[a].id).localeCompare(nodes[b].d + nodes[b].id));
  const m = {
    nodes, edges, order, core: order.filter((i) => nodes[i].k === 'Core'),
    mode: 'domain', filter: null, sel: null, hover: null, tour: null,
    engaged: false, now: 0, tourPos: 0, visible: true, hidden: false,
  };
  return { model: m, real };
}

const focusOf = (m) => m.hover ?? m.sel ?? m.tour;

function check(m, p) {
  const focus = focusOf(m);
  const near = new Set(focus === null ? [] : m.edges.flatMap(([a, b]) => (a === focus ? [b] : b === focus ? [a] : [])));
  const pick = MODES[m.mode].pick;
  const has = (el, c) => el.classList.contains(c);

  p.$$('[data-map-stage] .map-node').forEach((g, i) => {
    const dim = focus !== null ? i !== focus && !near.has(i) : m.filter !== null && pick(m.nodes[i]) !== m.filter;
    assert.equal(has(g, 'is-sel'), i === focus, `node ${i} is-sel`);
    assert.equal(has(g, 'is-near'), near.has(i), `node ${i} is-near`);
    assert.equal(has(g, 'is-dim'), dim, `node ${i} is-dim`);
  });
  p.$$('[data-map-stage] .map-edge').forEach((path, i) => {
    const [a, b] = m.edges[i];
    const on = focus !== null && (a === focus || b === focus);
    const dim = focus !== null ? !on : m.filter !== null && pick(m.nodes[a]) !== m.filter && pick(m.nodes[b]) !== m.filter;
    assert.equal(has(path, 'is-on'), on, `edge ${i} is-on`);
    assert.equal(has(path, 'is-dim'), dim, `edge ${i} is-dim`);
  });

  p.$$('[data-map] [data-mode]').forEach((b) => assert.equal(b.getAttribute('aria-checked'), String(b.dataset.mode === m.mode)));
  const legend = p.$$('[data-map-legend] button');
  assert.deepEqual(legend.map((b) => b.getAttribute('aria-pressed')), MODES[m.mode].keys.map((k) => String(k === m.filter)));
  legend.forEach((b, i) => {
    const count = m.nodes.filter((n) => pick(n) === MODES[m.mode].keys[i]).length;
    assert.ok(b.textContent.endsWith(` · ${count}`), `legend "${b.textContent}" counts ${count}`);
  });

  const name = p.$('[data-map-info] .hud__name');
  assert.equal(name?.textContent ?? null, focus === null ? null : m.nodes[focus].id);
  for (const a of p.$$('[data-map-info] a')) assert.match(a.getAttribute('href'), /^(https?:\/\/|#$)/);
}

// The first interaction with the card ends the idle tour for good.
const engage = (m) => { m.engaged = true; m.tour = null; };

const seen = new Set();
const cmd = commands(seen);
const step = (label, fn) => cmd(label, (m, p) => { fn(m, p); check(m, p); });
const node = (m, p, i) => { const k = i % m.nodes.length; return [k, p.$$('[data-map-stage] .map-node')[k]]; };
const idx = fc.nat(200);

const all = [
  { name: 'hover', arb: fc.tuple(idx, fc.constantFrom('mouse', 'touch')).map(([i, type]) => step(`hover ${i} ${type}`, (m, p) => {
      const [k, g] = node(m, p, i);
      p.pointer(g, 'pointerenter', type);
      if (type === 'mouse') m.hover = k;
    })) },
  { name: 'unhover', arb: fc.tuple(idx, fc.constantFrom('mouse', 'touch')).map(([i, type]) => step(`unhover ${i} ${type}`, (m, p) => {
      p.pointer(node(m, p, i)[1], 'pointerleave', type);
      if (type === 'mouse') m.hover = null;
    })) },
  { name: 'tap', arb: fc.tuple(idx, fc.boolean()).map(([i, again]) => step(`tap ${i} ${again}`, (m, p) => {
      const [k, g] = node(m, p, again && m.sel !== null ? m.sel : i);
      p.pointer(g, 'pointerdown');
      engage(m);
      p.click(g);
      m.sel = m.sel === k ? null : k;
      m.hover = null;
    })) },
  { name: 'background', arb: fc.constant(step('background', (m, p) => { p.click(p.$('[data-map-stage] svg')); m.sel = null; })) },
  { name: 'mode', arb: fc.constantFrom(...MODE_NAMES).map((mode) => step(`mode ${mode}`, (m, p) => {
      p.click(p.$(`[data-map] [data-mode="${mode}"]`));
      m.mode = mode;
      m.filter = null;
    })) },
  { name: 'modekey', arb: fc.tuple(fc.nat(2), fc.constantFrom('ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'x')).map(([i, key]) => step(`modekey ${i} ${key}`, (m, p) => {
      p.key(p.$(`[data-map] [data-mode="${MODE_NAMES[i]}"]`), key);
      engage(m);
      if (key === 'x') return;
      const d = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
      m.mode = MODE_NAMES[(i + d + 3) % 3];
      m.filter = null;
      assert.equal(p.doc.activeElement.dataset.mode, m.mode);
    })) },
  { name: 'legend', arb: fc.nat(3).map((i) => step(`legend ${i}`, (m, p) => {
      const keys = MODES[m.mode].keys;
      const k = i % keys.length;
      p.click(p.$$('[data-map-legend] button')[k]);
      m.filter = m.filter === keys[k] ? null : keys[k];
      m.sel = null;
    })) },
  // A keyboard user tabs to a legend button and presses it: focus must stay on it.
  { name: 'legendkey', arb: fc.nat(3).map((i) => step(`legendkey ${i}`, (m, p) => {
      const keys = MODES[m.mode].keys;
      const k = i % keys.length;
      const button = p.$$('[data-map-legend] button')[k];
      button.focus();
      engage(m);
      p.click(button);
      m.filter = m.filter === keys[k] ? null : keys[k];
      m.sel = null;
      assert.equal(p.doc.activeElement, p.$$('[data-map-legend] button')[k], 'focus stays on the pressed legend button');
    })) },
  { name: 'arrows', arb: fc.constantFrom('ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End', 'Escape', 'x').map((key) => step(`arrows ${key}`, (m, p) => {
      p.key(p.$('[data-map-stage]'), key);
      engage(m);
      const n = m.order.length;
      const pos = m.sel === null ? -1 : m.order.indexOf(m.sel);
      if (key === 'Escape') m.sel = null;
      else if (key !== 'x') {
        const next = key === 'Home' ? 0 : key === 'End' ? n - 1
          : key === 'ArrowRight' || key === 'ArrowDown' ? (pos + 1) % n : (pos - 1 + n) % n;
        m.sel = m.order[next];
        m.hover = null;
      }
    })) },
  { name: 'wait', arb: fc.oneof(fc.nat(10000), fc.constantFrom(1399, 1400, 4200)).map((ms) => step(`wait ${ms}`, (m, p) => {
      p.advance(ms);
      // Tour steps fall at 1400 ms (once) and then every 4200 ms.
      const times = [1400];
      for (let t = 4200; t <= m.now + ms; t += 4200) times.push(t);
      for (const t of times.sort((a, b) => a - b)) {
        if (t <= m.now || t > m.now + ms) continue;
        if (!m.engaged && m.visible && !m.hidden && m.sel === null && m.hover === null) m.tour = m.core[m.tourPos++ % m.core.length];
      }
      m.now += ms;
    })) },
  { name: 'scroll', arb: fc.boolean().map((on) => step(`scroll ${on}`, (m, p) => { p.intersect(p.$('[data-map-stage]'), on); m.visible = on; })) },
  { name: 'visibility', arb: fc.boolean().map((hidden) => step(`visibility ${hidden}`, (m, p) => {
      Object.defineProperty(p.doc, 'hidden', { configurable: true, value: hidden });
      p.doc.dispatchEvent(new p.window.Event('visibilitychange'));
      m.hidden = hidden;
    })) },
  { name: 'frame', arb: fc.nat(5000).map((ts) => step(`frame ${ts}`, (m, p) => {
      const running = m.visible && !m.hidden;
      assert.equal(p.frame(ts), running ? 1 : 0, 'one animation frame pending exactly while visible');
      const pulses = p.$$('.map-pulse').length;
      assert.ok(running ? pulses <= 10 : pulses === 0, `${pulses} pulses`);
    })) },
];
// Commands that never engage the card. A uniform mix ends the idle tour within a few steps, so the
// tour gets a property of its own where it stays alive.
const PASSIVE = ['hover', 'unhover', 'background', 'mode', 'legend', 'wait', 'scroll', 'visibility', 'frame'];

// Every step checks every node and edge, so sequences are capped to keep the job short.
const SHORT = { maxCommands: 30, size: 'max' };

const fresh = () => {
  const s = setup();
  assert.ok(s.model.nodes.length > 1 && s.model.core.length > 0, 'the map has data to test');
  check(s.model, s.real);
  return s;
};

test('event map matches its model', async () => {
  seen.clear();
  await model(all.map((a) => a.arb), fresh, SHORT);
  assert.deepEqual([...seen].sort(), [...PASSIVE, 'arrows', 'legendkey', 'modekey', 'tap'].sort());
});

test('idle tour matches its model while nobody takes over', async () => {
  seen.clear();
  const passive = all.filter((a) => PASSIVE.includes(a.name)).map((a) => a.arb);
  await model(passive, fresh, SHORT);
  assert.deepEqual([...seen].sort(), [...PASSIVE].sort());
});
