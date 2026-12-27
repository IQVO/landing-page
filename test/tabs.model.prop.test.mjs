// Model-based test of the incident-explorer tabs (app.js): the model is the selected index.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { commands, load, model } from './page.mjs';

const KEYS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: 'first', End: 'last', a: null };

test('tabs match their model', async () => {
  const seen = new Set();
  const cmd = commands(seen);
  const parts = (p) => {
    const wrap = p.$('[data-tabs]');
    const tabs = [...wrap.querySelectorAll('[data-tablist] [data-tab]')];
    return { tabs, panels: tabs.map((t) => p.doc.getElementById(t.getAttribute('aria-controls'))) };
  };
  const check = (m, p) => {
    const { tabs, panels } = parts(p);
    tabs.forEach((t, i) => {
      assert.equal(t.getAttribute('aria-selected'), String(i === m.sel), `tab ${i} aria-selected`);
      assert.equal(t.tabIndex, i === m.sel ? 0 : -1, `tab ${i} tabindex`);
      assert.equal(panels[i].hidden, i !== m.sel, `panel ${i} hidden`);
      assert.equal(panels[i].getAttribute('aria-labelledby'), t.id);
    });
  };

  await model([
    fc.nat(20).map((i) => cmd(`click ${i}`, (m, p) => {
      const { tabs } = parts(p);
      m.sel = i % tabs.length;
      p.click(tabs[m.sel]);
      check(m, p);
    })),
    fc.tuple(fc.nat(20), fc.constantFrom(...Object.keys(KEYS))).map(([i, k]) => cmd(`key ${i} ${k}`, (m, p) => {
      const { tabs } = parts(p);
      const from = i % tabs.length;
      const d = KEYS[k];
      p.key(tabs[from], k);
      if (d !== null) {
        m.sel = d === 'first' ? 0 : d === 'last' ? tabs.length - 1 : (from + d + tabs.length) % tabs.length;
        assert.equal(p.doc.activeElement, tabs[m.sel], 'arrow keys move focus with the selection');
      }
      check(m, p);
    })),
  ], () => {
    const real = load('app');
    assert.ok(parts(real).tabs.length > 1, 'the page has tabs to test');
    check({ sel: 0 }, real);
    return { model: { sel: 0 }, real };
  });

  assert.deepEqual([...seen].sort(), ['click', 'key']);
});
