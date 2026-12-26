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

  // Tables: a footer row keeps the table's own border style, and stacked rows keep their content beside the label
  p = await open(`<table class="table table-borderless"><tfoot><tr><td id="a">t</td></tr></tfoot></table><table class="table table-bordered"><tfoot><tr><td id="b">t</td></tr></tfoot></table>`);
  check('borderless table has no footer line', await p.css('#a', 'borderTopWidth') === '0px', await p.css('#a', 'borderTopWidth'));
  check('bordered table closes its last row', await p.css('#b', 'borderBottomWidth') === '1px', await p.css('#b', 'borderBottomWidth'));
  p = await open(`<table class="table table-stack"><tbody><tr id="r"><th id="h" scope="row">Ada</th><td data-label="Role"><b id="a">Lead</b> and <a id="b" href="#">more</a></td></tr></tbody></table>`, { viewport: { width: 375, height: 700 } });
  const [sa, sb] = [await p.box('#a'), await p.box('#b')];
  check('stacked cell keeps text and links on one line', Math.abs(sa.top - sb.top) < 2 && sa.left > 120, [sa, sb]);
  check('stacked row header fills the row', (await p.box('#h')).width > (await p.box('#r')).width - 5, await p.box('#h'));

  // Buttons
  p = await open(`${['sm', 'md', 'lg'].map(s => `<button class="btn btn-icon btn-${s}" id="${s}"><svg width="16" height="16"></svg></button>`).join('')}<button class="btn" id="ref">x</button><button class="btn btn-caret" id="caret" data-tooltip="More"></button><a class="btn" id="off" aria-disabled="true">x</a>`);
  const sizes = await Promise.all(['#sm', '#md', '#lg'].map(async s => (await p.box(s)).width));
  check('icon buttons follow btn-sm and btn-lg', sizes[0] < sizes[1] && sizes[1] < sizes[2], sizes);
  check('a lone caret button is as tall as a text button', Math.abs((await p.box('#caret')).height - (await p.box('#ref')).height) < 1, [await p.box('#caret'), await p.box('#ref')]);
  await p.hover('#caret');
  check('caret button keeps its caret and its tooltip', await p.css('#caret', 'rotate', '::before') === '45deg' && await p.css('#caret', 'rotate', '::after') === 'none', await p.css('#caret', 'rotate', '::after'));
  const off = await p.box('#off'), rest = await p.css('#off', 'backgroundColor');
  await p.mouse.move(off.left + 5, off.top + 5);
  await p.mouse.down();
  check('aria-disabled button does not react to a press', await p.css('#off', 'backgroundColor') === rest, await p.css('#off', 'backgroundColor'));
  await p.mouse.up();

  // Utilities
  p = await open(`<div class="backdrop-blur-xl"><div class="backdrop-saturate-150" id="a">x</div></div><div class="border border-white border-o-50" id="b">x</div><div class="prose"><h2 id="h">T</h2><h2 id="h2">T</h2></div>`);
  check('nested backdrop filter does not inherit the blur', !/blur\((?!0)/.test(await p.css('#a', 'backdropFilter')), await p.css('#a', 'backdropFilter'));
  check('border-o-50 works on border-white', /0\.5\)/.test(await p.css('#b', 'borderTopColor')), await p.css('#b', 'borderTopColor'));
  check('prose does not start with a gap', await p.css('#h', 'marginTop') === '0px' && parseFloat(await p.css('#h2', 'marginTop')) > 20, await p.css('#h', 'marginTop'));

  // Widgets
  p = await open(`<ol class="stepper"><li class="step"><i class="step-marker" id="m"></i></li><li class="step" id="s"><i class="step-marker"></i></li></ol><div class="skeleton skeleton-line" id="line"></div><div class="calendar"><button id="day" class="calendar-day range-start range-end">1</button></div>`);
  const mid = parseFloat(await p.css('#s', 'top', '::before')) + parseFloat(await p.css('#s', 'height', '::before')) / 2;
  check('stepper line meets the middle of the marker', mid === (await p.box('#m')).height / 2, mid);
  check('skeleton-line is 1px', (await p.box('#line')).height === 1, await p.box('#line'));
  check('one-day range keeps round corners', await p.css('#day', 'borderTopLeftRadius') !== '0px' && await p.css('#day', 'borderTopRightRadius') !== '0px', await p.css('#day', 'borderRadius'));

  // Opening a modal must not move the page (browsers without scroll timelines still reserve the gutter on short pages)
  if (await p.evaluate(() => CSS.supports('animation-timeline: scroll()'))) for (const height of [100, 3000]) {
    p = await open(`<div id="x" style="height:${height}px">x</div><dialog class="modal" id="m">hi</dialog>`);
    const before = await p.evaluate(() => [innerWidth, document.documentElement.clientWidth, document.querySelector('#x').offsetWidth]);
    if (height > 700 && before[0] === before[1]) continue; // this browser hides its scrollbar, so there is no width to keep
    await p.$eval('#m', d => d.showModal());
    await p.waitForTimeout(100);
    const open_ = await p.$eval('#x', e => e.offsetWidth);
    check(`modal does not move a ${height}px page`, open_ === before[2], [before, open_]);
  }

  p = await open(`<div class="grid grid-cols-2 gap-4"><div class="field"><span class="label">a</span><select class="select" id="s"><option>x</option></select></div><div class="field"><span class="label">b</span><textarea class="textarea" style="height:200px"></textarea></div></div>`);
  check('a field beside a taller one keeps its height', (await p.box('#s')).height < 50, await p.box('#s'));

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
  await home.click('[data-preset="brutal"]');
  const brutal = await home.$eval('#out-css', e => e.textContent);
  await home.click('[data-preset="mono"]');
  const mono = await home.$eval('#out-css', e => e.textContent);
  check('builder exports level 0 for corners and shadow', /--sh-radius: 0;/.test(brutal) && /--sh-elevation: none;/.test(mono), [brutal, mono]);
  check('homepage has no script errors', errors.length === 0, errors);
});
