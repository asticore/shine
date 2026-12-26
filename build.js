#!/usr/bin/env node
/* Shine build — zero dependencies.
   Reads src/index.css, inlines each @import into its @layer, expands variant
   blocks, writes dist/shine.css + dist/shine.min.css.

   Variant blocks (in any source file):
     /* @variants responsive hover focus *\/
     .flex { display: flex; }
     /* @end *\/
   generates  .sm\:flex .md\:flex .lg\:flex .xl\:flex  (min-width media queries)
              .hover\:flex:hover   .focus\:flex:focus-visible   .print\:flex (@media print)

   Usage:
     node build.js                      full build
     node build.js --exclude=alert,badge   drop modules by file name
     node build.js --only=tokens,reset,base,button   keep only these
     node build.js --exclude=components/layout     "layout" and "extras" exist in both folders; the bare name means both
*/
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 };
const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v = ''] = a.replace(/^--/, '').split('=');
  return [k, v.split(',').filter(Boolean)];
}));

const index = fs.readFileSync(path.join(SRC, 'index.css'), 'utf8');
const layerDecl = (index.match(/@layer[^;{]+;/) || [''])[0];
const all = [...index.matchAll(/@import\s+url\(["']?([^"')]+)["']?\)\s+layer\(([^)]+)\);/g)]
  .map(m => ({ file: m[1], layer: m[2], name: path.basename(m[1], '.css'), id: m[1].replace(/^\.\/|\.css$/g, '') }));

// Refuse typos: a misspelled module would otherwise vanish from the build without a word
const unknown = [
  ...Object.keys(args).filter(k => k !== 'only' && k !== 'exclude').map(k => `--${k}`),
  ...[...(args.only || []), ...(args.exclude || [])].filter(n => !all.some(i => n === i.name || n === i.id)),
];
if (unknown.length) {
  console.error(`unknown: ${unknown.join(', ')}\nusage: node build.js [--only=a,b] [--exclude=a,b]\nmodules: ${all.map(i => i.id).join(', ')}`);
  process.exit(1);
}
const picked = (list, i) => list.includes(i.name) || list.includes(i.id);
const imports = all
  .filter(i => !args.exclude || !picked(args.exclude, i))
  .filter(i => !args.only || picked(args.only, i));

const VARIANTS = ['responsive', 'hover', 'focus', 'print', 'group-hover'];

// Split a selector list on top-level commas only (keeps :is(a, b) intact)
const splitSelectors = sel => {
  const parts = []; let depth = 0, cur = '';
  for (const ch of sel) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  return [...parts, cur];
};

const prefixSelector = (sel, prefix, pseudo = '') =>
  splitSelectors(sel).map(s => {
    const m = s.trim().match(/^\.((?:\\.|[\w-])+)([\s\S]*)$/);
    if (!m) throw new Error(`Variant blocks need class selectors, got: "${s.trim()}"`);
    return `.${prefix}\\:${m[1]}${pseudo}${m[2]}`;
  }).join(',');

const rulesOf = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(m => ({ sel: m[1].trim(), body: m[2].trim() }));

// Group by layer, preserving order
const layers = new Map();
const missing = [];
for (const imp of imports) {
  const file = path.join(SRC, imp.file);
  if (!fs.existsSync(file)) { missing.push(imp.file); continue; }
  let css = fs.readFileSync(file, 'utf8');
  if (!layers.has(imp.layer)) layers.set(imp.layer, { css: [], hover: [], focus: [], print: [], bp: Object.fromEntries(Object.keys(BREAKPOINTS).map(k => [k, []])) });
  const L = layers.get(imp.layer);
  css = css.replace(/\/\*\s*@variants([^*]*)\*\/([\s\S]*?)\/\*\s*@end\s*\*\//g, (_, kinds, block) => {
    const want = kinds.trim().split(/\s+/);
    const bad = want.filter(k => !VARIANTS.includes(k));
    if (bad.length) throw new Error(`${imp.file}: unknown variant "${bad.join(', ')}" (use ${VARIANTS.join(', ')})`);
    for (const r of rulesOf(block)) {
      if (want.includes('group-hover')) L.hover.push(splitSelectors(prefixSelector(r.sel, 'group-hover')).map(x => `.group:hover ${x}`).join(',') + `{${r.body}}`);
      if (want.includes('hover')) L.hover.push(`${prefixSelector(r.sel, 'hover', ':hover')}{${r.body}}`);
      if (want.includes('focus')) L.focus.push(`${prefixSelector(r.sel, 'focus', ':focus-visible')}{${r.body}}`);
      if (want.includes('print')) L.print.push(`${prefixSelector(r.sel, 'print')}{${r.body}}`);
      if (want.includes('responsive')) for (const bp in BREAKPOINTS) L.bp[bp].push(`${prefixSelector(r.sel, bp)}{${r.body}}`);
    }
    return block;
  });
  L.css.push(`/* ${imp.file} */\n${css.trim()}`);
}

const VERSION = require("./package.json").version;
let out = `/*! Shine CSS v${VERSION} | MIT | github.com/asticore/shine */\n${layerDecl}\n`;
for (const [name, L] of layers) {
  let body = L.css.join('\n\n');
  if (L.hover.length) body += `\n\n/* hover: */\n${L.hover.join('\n')}`;
  if (L.focus.length) body += `\n\n/* focus: */\n${L.focus.join('\n')}`;
  for (const bp in BREAKPOINTS) if (L.bp[bp].length)
    body += `\n\n@media (min-width: ${BREAKPOINTS[bp]}px) {\n${L.bp[bp].join('\n')}\n}`;
  if (L.print.length) body += `\n\n@media print {\n${L.print.join('\n')}\n}`;
  out += `\n@layer ${name} {\n${body}\n}\n`;
}

// Spaces around * and / are optional inside calc()/min()/max()/clamp() (only + and - need them)
const tightMath = css => {
  let out = '', i = 0;
  const re = /\b(?:calc|min|max|clamp)\(/g;
  for (let m; (m = re.exec(css)); ) {
    let d = 1, j = m.index + m[0].length;
    while (d && j < css.length) { const c = css[j++]; if (c === '(') d++; else if (c === ')') d--; }
    out += css.slice(i, m.index) + css.slice(m.index, j).replace(/ ?([*\/]) ?/g, '$1');
    i = re.lastIndex = j;
  }
  return out + css.slice(i);
};

const minify = css => tightMath(css
  .replace(/\/\*(?!!)[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};,>])\s*/g, '$1')
  .replace(/:\s+/g, ':')
  .replace(/;}/g, '}')
  .replace(/(?<![\d.\w-])0\.(?=\d)/g, '.')
  .replace(/(\[[\w-]+[~|^$*]?=)"(-?[a-zA-Z_][\w-]*)"\]/g, '$1$2]')
  .replace(/(rgb\([^)]*?) \/ /g, '$1/')
  .replace(/(?<=[{}]|^)([^{}]*)\{/g, (m, sel) => sel.replace(/ ([+~]) /g, '$1') + '{')
  .replace(/@media \(/g, '@media(')
  // Join neighbours with the same body, except vendor pseudo-elements: one unknown selector would drop the whole list
  .replace(/(?<=})([^{}@]+)\{([^{}]*)\}([^{}@]+)\{\2\}/g, (m, a, body, b) => /:-/.test(a + b) ? m : `${a},${b}{${body}}`)).trim();

fs.mkdirSync(DIST, { recursive: true });
const min = minify(out);
fs.writeFileSync(path.join(DIST, 'shine.css'), out);
fs.writeFileSync(path.join(DIST, 'shine.min.css'), min);

const kb = n => (n / 1024).toFixed(1) + ' KB';
const gz = zlib.gzipSync(min, { level: 9 }).length;
const br = zlib.brotliCompressSync(min).length;
if (missing.length) console.warn('missing (skipped):', missing.join(', '));
console.log(`dist/shine.min.css  ${kb(min.length)}  gzip ${kb(gz)}  brotli ${kb(br)}  (${imports.length - missing.length} modules)`);
const BUDGET_GZ = 17.5 * 1024;
if (gz > BUDGET_GZ) { console.error(`over gzip budget (${kb(BUDGET_GZ)})`); process.exitCode = 1; }

// Optional add-on: src/widgets.css -> dist/shine-widgets(.min).css (own budget, load after shine.css)
{
  const wIndex = fs.readFileSync(path.join(SRC, 'widgets.css'), 'utf8');
  const files = [...wIndex.matchAll(/@import\s+url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]);
  const body = files.map(f => `/* ${f} */\n${fs.readFileSync(path.join(SRC, f), 'utf8').trim()}`).join('\n\n');
  const wOut = `/*! Shine widgets v${VERSION} | MIT | github.com/asticore/shine */\n${layerDecl}\n\n@layer shine.components {\n${body}\n}\n`;
  const wMin = minify(wOut);
  fs.writeFileSync(path.join(DIST, 'shine-widgets.css'), wOut);
  fs.writeFileSync(path.join(DIST, 'shine-widgets.min.css'), wMin);
  const wgz = zlib.gzipSync(wMin, { level: 9 }).length;
  console.log(`dist/shine-widgets.min.css  ${kb(wMin.length)}  gzip ${kb(wgz)}  (${files.length} modules)`);
  const W_BUDGET = 6 * 1024;
  if (wgz > W_BUDGET) { console.error(`widgets over gzip budget (${kb(W_BUDGET)})`); process.exitCode = 1; }
}
