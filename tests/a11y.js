// Accessibility: axe-core over every component and both docs pages, in light and dark,
// plus right-to-left layout and Windows high-contrast (forced colors).
// Usage: node tests/a11y.js [chromium|firefox|webkit ...]
const fs = require('fs');
const path = require('path');
const { withBrowsers } = require('./lib');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const RULES = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const TONES = ['primary', 'secondary', 'accent', 'success', 'warning', 'danger', 'info'];
const SURFACES = ['base', 'surface', 'surface-2'];

const audit = async page => {
  await page.evaluate(AXE);
  const violations = await page.evaluate(async RULES => (await axe.run(document, { runOnly: RULES, iframes: false })).violations, RULES);
  return violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 4).map(n => n.html.slice(0, 90) + ' ' + (n.any[0]?.data?.contrastRatio || '')).join(' | ')}`);
};

const tones = TONES.map(t => `<div class="tone-${t}">
  <span class="badge">b</span><span class="badge badge-solid">b</span><span class="badge badge-outline">b</span>
  <button class="btn">b</button><button class="btn btn-soft">b</button><button class="btn btn-outline">b</button><button class="btn btn-ghost">b</button><button class="btn btn-link">b</button>
  <div class="alert">a</div><div class="alert alert-solid">a</div><p class="eyebrow">e</p></div><p class="text-${t}">t</p>`).join('');
const rest = `<p class="text-muted">m</p><a class="link" href="#">l</a>
  <label class="label" for="x">L</label><input id="x" class="input is-invalid" aria-invalid="true" placeholder="p"><span class="hint">error</span>
  <ul class="tabs"><li><a href="#" aria-current="page">t</a></li><li><a href="#">t</a></li></ul>
  <div class="calendar"><button class="calendar-day outside">1</button><button class="calendar-day today">2</button><button class="calendar-day" aria-pressed="true">3</button></div>`;

withBrowsers(process.argv.slice(2), async ({ browser, open, check }) => {
  for (const theme of ['light', 'dark']) {
    for (const s of SURFACES) {
      const p = await open(`<div class="bg-${s}">${tones}${rest}</div>`, { html: `data-theme="${theme}"` });
      const v = await audit(p);
      check(`axe ${theme} on bg-${s}`, v.length === 0, v);
      // Hover is invisible to axe: measure it as a normal state
      await p.hover('.btn-link');
      const hover = await p.$eval('.btn-link', e => getComputedStyle(e).color);
      await p.mouse.move(0, 0);
      await p.$eval('.btn-link', (e, c) => { e.style.color = c; }, hover);
      const h = await audit(p);
      check(`btn-link hover ${theme} on bg-${s}`, h.length === 0, h);
    }
    for (const file of ['index', 'reference']) {
      const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, colorScheme: theme, reducedMotion: 'reduce' });
      const p = await context.newPage();
      await p.goto('file://' + path.join(__dirname, `../docs/${file}.html`));
      const v = await audit(p);
      check(`axe docs/${file} ${theme}`, v.length === 0, v);
    }
  }

  let p = await open(`<nav class="navbar"><a class="navbar-brand" href="#">B</a><a id="end" class="navbar-end" href="#">e</a></nav>
    <input type="checkbox" class="switch" checked id="s"><div class="menu"><a id="m" href="#">x</a></div>
    <details class="dropdown" open><summary id="dd">Open a menu</summary><div class="menu" id="dm">x</div></details>
    <div class="prose"><ul id="ul"><li>x</li></ul></div>`, { html: 'dir="rtl"' });
  check('rtl: navbar-end sits on the left', (await p.box('#end')).left < 30, await p.box('#end'));
  check('rtl: menu text starts right', await p.css('#m', 'textAlign') === 'start', await p.css('#m', 'textAlign'));
  check('rtl: dropdown aligns to the right edge', Math.abs((await p.box('#dm')).right - (await p.box('#dd')).right) < 1, [await p.box('#dm'), await p.box('#dd')]);
  check('rtl: list indent is on the right', parseFloat(await p.css('#ul', 'paddingRight')) > 0, await p.css('#ul', 'paddingRight'));
  check('rtl: checked switch thumb is on the left', parseFloat(await p.css('#s', 'left', '::before')) < 5, await p.css('#s', 'left', '::before'));

  p = await open(`<input type="checkbox" class="switch" id="off"><input type="checkbox" class="switch" id="on" checked><div class="segmented"><button aria-pressed="true" id="a">a</button><button id="b">b</button></div>`, { forcedColors: 'active' });
  if (await p.evaluate(() => matchMedia('(forced-colors: active)').matches)) {
    check('high contrast: switch has an edge', await p.css('#off', 'borderTopWidth') === '1px', await p.css('#off', 'borderTopWidth'));
    check('high contrast: switch on differs from off', (await p.css('#on', 'backgroundColor')) !== (await p.css('#off', 'backgroundColor')), await p.css('#on', 'backgroundColor'));
    check('high contrast: selected segment differs', (await p.css('#a', 'backgroundColor')) !== (await p.css('#b', 'backgroundColor')), await p.css('#a', 'backgroundColor'));
  }
});
