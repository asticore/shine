// Build options and package contents. Works on a temporary copy, so dist/ is never touched.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shine-'));
try {
  for (const f of ['src', 'build.js', 'package.json']) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true });
  const build = (...args) => {
    const r = spawnSync(process.execPath, ['build.js', ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, err: r.stderr, css: fs.existsSync(path.join(dir, 'dist/shine.css')) ? fs.readFileSync(path.join(dir, 'dist/shine.css'), 'utf8') : '' };
  };
  let r = build('--exclude=components/layout');
  assert.equal(r.code, 0, r.err);
  assert(!r.css.includes('.stack {') && r.css.includes('.flex{'), 'a folder name drops only that module');
  r = build('--exclude=layout');
  assert(!r.css.includes('.stack {') && !r.css.includes('.flex{'), 'a bare name drops both modules');
  r = build('--only=tokens,button');
  assert(r.css.includes('.btn {') && !r.css.includes('.card {'), '--only keeps the named modules');
  for (const bad of ['--only=buton', '--exclude=alrt', '--exlude=alert']) {
    r = build(bad);
    assert(r.code === 1 && /unknown/.test(r.err), `${bad} must fail`);
  }

  const { exports: map } = require('../package.json');
  for (const [key, file] of Object.entries(map)) if (!key.includes('*')) assert(fs.existsSync(path.join(root, file)), `export ${key} points to a missing file`);
  for (const id of ['shine-css', 'shine-css/widgets', 'shine-css/dist/shine-widgets.css', 'shine-css/src/index.css']) require.resolve(id);

  // Every variable the CSS reads is either set in tokens/knobs or listed in the reference as optional
  const strip = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const css = strip('dist/shine.css') + strip('dist/shine-widgets.css');
  const optional = fs.readFileSync(path.join(root, 'docs/reference.html'), 'utf8');
  const names = re => new Set([...css.matchAll(re)].map(m => m[1]));
  const set = names(/(--[\w-]+)\s*:/g), used = names(/var\((--[\w-]+)/g);
  for (const v of used) assert(set.has(v) || new RegExp(`<code[^>]*>${v}<`).test(optional), `${v} is read but neither set nor documented`);
  for (const v of set) assert(used.has(v), `${v} is set but never read`);
  console.log('build.js: ok');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
