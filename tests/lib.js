// Shared helpers: open a snippet with the built (minified) CSS, read styles, collect failures.
const fs = require('fs');
const path = require('path');
const playwright = require('playwright');

const DIST = path.join(__dirname, '..', 'dist');

async function withBrowsers(names, run) {
  let failed = 0;
  for (const name of names.length ? names : ['chromium']) {
    const browser = await playwright[name].launch();
    const fails = [];
    const check = (label, ok, got) => { if (!ok) fails.push(`${label}: got ${JSON.stringify(got)}`); };
    const tmp = path.join(DIST, `_test-${process.pid}.html`);
    // context options (viewport, forcedColors...) plus `html` = attributes for <html>
    const open = async (body, { html = '', ...options } = {}) => {
      fs.writeFileSync(tmp, `<!doctype html><html lang="en" ${html}><head><meta charset="utf-8"><title>Test</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="shine.min.css"><link rel="stylesheet" href="shine-widgets.min.css"><style>*,::before,::after{transition:none!important}</style></head><body><main>${body}</main></body></html>`);
      const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, ...options });
      const page = await context.newPage();
      await page.goto('file://' + tmp);
      page.css = (sel, prop, pseudo) => page.$eval(sel, (e, [prop, pseudo]) => getComputedStyle(e, pseudo)[prop], [prop, pseudo]);
      page.box = sel => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; });
      return page;
    };
    try {
      await run({ name, browser, open, check });
    } finally {
      await browser.close();
      fs.rmSync(tmp, { force: true });
    }
    console.log(`${path.basename(process.argv[1])} ${name}: ${fails.length ? 'FAIL' : 'ok'}`);
    fails.forEach(f => console.log('  - ' + f));
    failed += fails.length;
  }
  process.exitCode = failed ? 1 : 0;
}

module.exports = { withBrowsers };
