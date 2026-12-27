// Model-based test of "swap the model" (swap.js): a selection plus a staged animation. The point of
// the model is interruption: a second selection must cancel every timer of the first.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { commands, load, model } from './page.mjs';

const KEYS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: null };

test('model swap matches its model', async () => {
  const seen = new Set();
  const cmd = commands(seen);
  const models = (p) => p.$$('[data-swap] .model');
  const check = (m, p) => {
    const all = models(p);
    const stages = p.$$('[data-swap] .stage');
    const name = all[m.sel].dataset.model;
    all.forEach((el, i) => {
      assert.equal(el.getAttribute('aria-checked'), String(i === m.sel), `model ${i} aria-checked`);
      assert.equal(el.tabIndex, i === m.sel ? 0 : -1, `model ${i} tabindex`);
    });
    const done = m.since === null || m.since >= 90 + stages.length * 130 + 60;
    stages.forEach((s, i) => {
      const lit = m.since === null || m.since >= 90 + i * 130;
      assert.equal(s.classList.contains('is-lit'), lit, `stage ${i} lit after ${m.since}ms`);
    });
    const verdict = p.$('[data-swap-verdict]').textContent;
    if (done) assert.ok(verdict.startsWith(`✓ ${name}:`), `verdict "${verdict}" is about ${name}`);
    else assert.equal(verdict, `Running ${name} through the same gates…`);
    assert.equal(p.$('[data-swap-name]').textContent.trim(), name);
  };
  const step = (label, fn) => cmd(label, (m, p) => { fn(m, p); check(m, p); });
  const select = (m, i) => { m.sel = i; m.since = 0; };

  await model([
    fc.nat(20).map((i) => step(`click ${i}`, (m, p) => {
      const all = models(p);
      select(m, i % all.length);
      p.click(all[m.sel]);
    })),
    fc.tuple(fc.nat(20), fc.constantFrom(...Object.keys(KEYS))).map(([i, k]) => step(`key ${i} ${k}`, (m, p) => {
      const all = models(p);
      const from = i % all.length;
      p.key(all[from], k);
      if (KEYS[k] !== null) {
        select(m, (from + KEYS[k] + all.length) % all.length);
        assert.equal(p.doc.activeElement, all[m.sel]);
      }
    })),
    fc.oneof(fc.nat(1200), fc.constantFrom(89, 90, 929, 930)).map((ms) => step(`wait ${ms}`, (m, p) => {
      p.advance(ms);
      if (m.since !== null) m.since += ms;
    })),
  ], () => {
    const real = load('app', 'swap');
    check({ sel: 0, since: null }, real);
    return { model: { sel: 0, since: null }, real };
  });

  assert.deepEqual([...seen].sort(), ['click', 'key', 'wait']);
});
