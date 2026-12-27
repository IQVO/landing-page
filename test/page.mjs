// Test harness: loads the built page into jsdom and runs one of the real src/assets/js scripts in
// it, with the clock, animation frames, media queries and IntersectionObserver under test control.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as fc from 'fast-check';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
// Scripts are stripped from the markup; load() evaluates the one under test from source.
// Sections without scripted state are dropped too: parsing is most of the cost of a run.
const html = (() => {
  const full = new JSDOM(read('dist/index.html'));
  full.window.document.querySelectorAll('script[src]').forEach((el) => el.remove());
  for (const el of full.window.document.querySelectorAll('main > section, footer')) {
    if (!el.querySelector('[data-map], [data-tabs], [data-swap]')) el.remove();
  }
  return full.serialize();
})();
const source = {};
// Windows of the current run, and whatever their scripts threw. jsdom swallows exceptions raised in
// event listeners, so they are collected here and fail the run.
const open = [];
const thrown = [];

export const params = () => ({
  numRuns: Number(process.env.FC_RUNS || 100),
  ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : {}),
});

export function load(...scripts) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => { if (e.type !== 'not-implemented') thrown.push(e); });
  const { window } = new JSDOM(html, { runScripts: 'outside-only', url: 'https://iqvo.test/', virtualConsole });
  open.push(window);
  const clock = { now: 0, seq: 0, timers: new Map() };
  const add = (fn, ms, every) => {
    clock.timers.set(++clock.seq, { fn, at: clock.now + ms, every });
    return clock.seq;
  };
  window.setTimeout = (fn, ms = 0) => add(fn, ms, 0);
  window.setInterval = (fn, ms) => add(fn, ms, ms);
  window.clearTimeout = window.clearInterval = (id) => { clock.timers.delete(id); };
  const frames = new Map();
  window.requestAnimationFrame = (fn) => { frames.set(++clock.seq, fn); return clock.seq; };
  window.cancelAnimationFrame = (id) => { frames.delete(id); };

  const media = new Map();
  window.matchMedia = (q) => {
    if (!media.has(q)) media.set(q, { matches: false, listeners: [], addEventListener(_, fn) { this.listeners.push(fn); } });
    return media.get(q);
  };
  const observers = [];
  window.IntersectionObserver = class {
    constructor(cb) { this.cb = cb; this.targets = new Set(); observers.push(this); }
    observe(el) { this.targets.add(el); }
    unobserve(el) { this.targets.delete(el); }
    disconnect() { this.targets.clear(); }
  };

  // jsdom is a "prerender" document (hidden = true); the page under test starts visible.
  Object.defineProperty(window.document, 'hidden', { configurable: true, value: false });

  for (const s of scripts) window.eval((source[s] ??= read(`src/assets/js/${s}.js`)));

  const advance = (ms) => {
    const end = clock.now + ms;
    for (;;) {
      let next = null;
      for (const [id, t] of clock.timers) if (t.at <= end && (!next || t.at < next[1].at || (t.at === next[1].at && id < next[0]))) next = [id, t];
      if (!next) break;
      const [id, t] = next;
      clock.now = t.at;
      if (t.every) t.at += t.every; else clock.timers.delete(id);
      t.fn();
    }
    clock.now = end;
  };
  const frame = (ts) => { const due = [...frames.values()]; frames.clear(); due.forEach((fn) => fn(ts)); return frames.size; };
  const intersect = (el, on) => observers.filter((o) => o.targets.has(el)).forEach((o) => o.cb([{ target: el, isIntersecting: on, intersectionRatio: on ? 1 : 0 }]));

  const doc = window.document;
  // jsdom cannot navigate; links are clicked for their listeners only.
  doc.addEventListener('click', (e) => { if (e.target.closest?.('a')) e.preventDefault(); });
  return {
    window,
    doc,
    advance,
    frame,
    intersect,
    $: (s) => doc.querySelector(s),
    $$: (s) => [...doc.querySelectorAll(s)],
    media: (q, matches) => { const m = window.matchMedia(q); m.matches = matches; m.listeners.forEach((fn) => fn(m)); },
    click: (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })),
    key: (el, key) => el.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    pointer: (el, type, pointerType = 'mouse') => {
      const e = new window.Event(type, { bubbles: type === 'pointerdown' });
      Object.defineProperty(e, 'pointerType', { value: pointerType });
      el.dispatchEvent(e);
    },
  };
}

// A command built from a label and a body. Every run is counted, so a test can prove that the
// generator reached each command at least once.
export function commands(seen) {
  return (label, run) => ({
    check: () => true,
    run(model, real) {
      seen.add(label.split(' ')[0]);
      run(model, real);
    },
    toString: () => label,
  });
}

// Always awaited: fast-check 5 may hand the run back as a promise, and an unawaited one would let
// the coverage assertion (and a counterexample) slip past the test. Each run closes its window and
// yields once, otherwise a thousand parsed pages stay on the heap.
export async function model(arbitraries, setup, constraints = { size: '+1' }) {
  await fc.assert(
    fc.asyncProperty(fc.commands(arbitraries, constraints), async (cmds) => {
      thrown.length = 0;
      try {
        fc.modelRun(setup, cmds);
        assert.deepEqual(thrown.map((e) => String(e.cause ?? e)), [], 'a page script threw');
      } finally {
        open.splice(0).forEach((w) => w.close());
        await new Promise((resolve) => setImmediate(resolve));
      }
    }),
    params(),
  );
}
