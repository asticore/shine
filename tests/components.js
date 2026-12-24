// Behavior of components and widgets that a class list cannot show.
// Usage: node tests/components.js [chromium|firefox|webkit ...]
const path = require('path');
const { withBrowsers } = require('./lib');

withBrowsers(process.argv.slice(2), async ({ browser, open, check }) => {
  let p = await open(['btn', 'card', 'alert', 'flex', 'grid'].map(c => `<div class="${c}" hidden>x</div>`).join(''));
  const shown = await p.$$eval('[hidden]', els => els.filter(e => getComputedStyle(e).display !== 'none').map(e => e.className));
  check('[hidden] hides every component', shown.length === 0, shown);

  p = await open(`<div class="relative" style="width:400px;height:400px"><div id="a" class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" style="width:100px;height:100px"></div></div>`);
  let b = await p.box('#a');
  check('translate x + y center together', Math.abs(b.left - 150) < 1 && Math.abs(b.top - 150) < 1, b);

  p = await open(`<div class="card" id="c" style="width:400px"><div class="card-body">x<a class="stretched-link" id="l" href="#">x</a></div><div class="card-footer" style="height:100px">x</div></div>
    <div class="card"><ul><li id="li" style="height:50px"><a class="stretched-link" id="l2" href="#">x</a></li></ul></div>`);
  check('stretched-link covers the whole card', parseFloat(await p.css('#l', 'height', '::after')) >= (await p.box('#c')).height - 3, await p.css('#l', 'height', '::after'));
  check('stretched-link in a list item stays in it', await p.css('#l2', 'height', '::after') === '50px', await p.css('#l2', 'height', '::after'));

  p = await open(`<div id="w" class="table-wrap max-h-64" style="width:300px"><table class="table table-fixed table-sticky-col" style="width:900px"><thead><tr><th id="corner" style="width:120px">Corner</th><th>B</th><th>C</th><th>D</th></tr></thead><tbody>${'<tr><td>r</td><td>1</td><td>2</td><td>3</td></tr>'.repeat(20)}</tbody></table></div>`);
  await p.$eval('#w', e => { e.scrollLeft = 250; e.scrollTop = 60; });
  const covered = await p.$eval('#corner', e => { const r = e.getBoundingClientRect(); return [.1, .5, .9].map(f => document.elementFromPoint(r.left + r.width * f, r.top + 10).id); });
  check('pinned table corner stays on top', covered.every(id => id === 'corner'), covered);
  await p.emulateMedia({ media: 'print' });
  const pr = await p.$eval('#w', e => [e.clientHeight, e.scrollHeight]);
  check('scrolling table prints in full', pr[0] >= pr[1] - 1, pr);

  const theme = `<div id="t" class="card" data-theme="THEME">x</div>`;
  const ref = await open(theme.replace('THEME', 'light'));
  const want = [await ref.css('#t', 'boxShadow'), await ref.css('#t', 'color')];
  for (const t of ['light', 'auto']) {
    p = await open(theme.replace('THEME', t), { html: 'data-theme="dark"', colorScheme: 'light' });
    const got = [await p.css('#t', 'boxShadow'), await p.css('#t', 'color')];
    check(`data-theme=${t} resets inside a dark page`, String(got) === String(want), got);
  }
  p = await open(theme.replace('THEME', 'auto'), { colorScheme: 'dark' });
  check('data-theme=auto follows a dark OS', (await p.css('#t', 'color')) !== want[1], await p.css('#t', 'color'));

  p = await open(`<dialog class="modal" id="m"><div class="modal-header" id="h">h</div><div class="modal-body">${'<p>x</p>'.repeat(60)}</div><div class="modal-footer" id="f"><button class="btn">OK</button></div></dialog>`);
  await p.$eval('#m', d => d.showModal());
  const [m, h, f] = [await p.box('#m'), await p.box('#h'), await p.box('#f')];
  check('long modal keeps header and footer in view', h.top >= m.top && h.top < m.top + 5 && f.bottom <= m.bottom && f.bottom > m.bottom - 5, [m, h, f]);

  p = await open(`<button id="a" class="btn" style="margin:150px" data-tooltip="A fairly long tooltip that explains what this button does in more detail than one line">x</button>`);
  await p.hover('#a');
  check('long tooltip wraps', parseFloat(await p.css('#a', 'width', '::after')) <= 256, await p.css('#a', 'width', '::after'));

  p = await open(`<div class="center"><div class="calendar"><div class="calendar-grid">${'<button class="calendar-day">1</button>'.repeat(35)}</div></div></div>`, { viewport: { width: 320, height: 700 } });
  const cal = await p.$eval('.calendar-grid', e => [e.clientWidth, e.scrollWidth]);
  check('calendar fits a 320px phone', cal[1] <= cal[0], cal);

  // The docs homepage: hero columns side by side on desktop, no sideways scroll on phones
  const home = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = [];
  home.on('pageerror', e => errors.push(String(e)));
  await home.goto('file://' + path.join(__dirname, '../docs/index.html'));
  const hero = await home.$$eval('#top .container > div', els => els.map(e => Math.round(e.getBoundingClientRect().width)));
  check('homepage hero uses the full width', hero[0] > 550 && hero[1] > 300, hero);
  await home.setViewportSize({ width: 360, height: 740 });
  const sw = await home.evaluate(() => document.documentElement.scrollWidth);
  check('homepage fits a 360px phone', sw <= 360, sw);
  // The theme builder survives a damaged share link, and light colors do not leak into the dark theme
  await home.goto('about:blank');
  await home.goto('file://' + path.join(__dirname, '../docs/index.html') + '#b=%');
  await home.$eval('[name="ls.bg"]', e => { e.value = '#ffeeee'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const css = await home.$eval('#out-css', e => e.textContent);
  check('builder export keeps the dark background', /\[data-theme="dark"\] \{\s*--sh-bg: #0b0f19/.test(css), css);
  check('homepage has no script errors', errors.length === 0, errors);
});
