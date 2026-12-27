# Model-based tests

The page has no server or domain model. Its state is in the three scripts under `src/assets/js/`, and each
stateful part has a fast-check model test that drives the real script in jsdom over the built page.

Run: `npm ci && make prop` (1000 runs per property; CI job `prop-fuzz`, nightly 5000).
Replay a failure: `FC_SEED=<seed> make prop`.

## Model-based coverage

| Unit | Class | Test | Model |
|---|---|---|---|
| `map.js` event map | A | `test/map.model.prop.test.mjs` | colour mode, legend filter, selection, hover, idle tour, on-screen and tab visibility |
| `app.js` mobile menu | A | `test/menu.model.prop.test.mjs` | open or closed |
| `app.js` tabs | A | `test/tabs.model.prop.test.mjs` | selected index |
| `swap.js` model swap | A | `test/swap.model.prop.test.mjs` | selection and time since the last selection |
| `app.js` reveal, section highlight, bar growth; `boot.js` | E | none | one-way visual effects of the observers |

Not covered: the `prefers-reduced-motion` branches, and layout or CSS (jsdom has neither).
