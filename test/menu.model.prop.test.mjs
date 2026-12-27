// Model-based test of the mobile menu (app.js): the model is one boolean.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { commands, load, model } from './page.mjs';

const WIDE = '(min-width: 1001px)';

test('mobile menu matches its model', async () => {
  const seen = new Set();
  const cmd = commands(seen);
  const check = (m, p) => {
    assert.equal(p.$('.nav').classList.contains('is-open'), m.open);
    assert.equal(p.$('.nav__toggle').getAttribute('aria-expanded'), String(m.open));
  };
  const step = (label, fn) => cmd(label, (m, p) => { fn(m, p); check(m, p); });

  await model([
    fc.constant(step('toggle', (m, p) => { p.click(p.$('.nav__toggle')); m.open = !m.open; })),
    fc.nat(20).map((i) => step(`link ${i}`, (m, p) => {
      const links = p.$$('.nav__menu a');
      p.click(links[i % links.length]);
      m.open = false;
    })),
    fc.constantFrom('Escape', 'Enter', 'Tab').map((k) => step(`key ${k}`, (m, p) => {
      const wasOpen = m.open;
      p.doc.body.focus();
      p.key(p.doc.body, k);
      if (k === 'Escape' && wasOpen) {
        m.open = false;
        assert.equal(p.doc.activeElement, p.$('.nav__toggle'), 'Escape returns focus to the toggle');
      }
    })),
    fc.boolean().map((wide) => step(`resize ${wide}`, (m, p) => { p.media(WIDE, wide); m.open = false; })),
  ], () => ({ model: { open: false }, real: load('app') }));

  assert.deepEqual([...seen].sort(), ['key', 'link', 'resize', 'toggle']);
});
