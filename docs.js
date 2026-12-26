#!/usr/bin/env node
/* Shine docs generator — zero dependencies.
   Reads src/*.css and writes docs/reference.html (fully static, crawlable HTML).
   Utilities, tokens, knobs, tones and component class lists are PARSED from the CSS,
   so the reference cannot drift. Only descriptions/examples below are hand-written;
   a class without a description prints a warning.
   Usage: node docs.js */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/\\(.)/g, '$1');
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const warnings = [];

/* ------------------------------------------------------------------ tokens */
const tokensCss = read('src/tokens.css');

function parseRoot(css) {
  const start = css.indexOf(':root {');
  const end = css.indexOf('\n}', start);
  const out = []; let group = '';
  for (const line of css.slice(start, end).split('\n')) {
    const g = line.match(/^\s*\/\*\s*-+\s*(.*?)\s*-*\s*\*\/\s*$/);
    if (g) { group = g[1]; continue; }
    const m = line.match(/^\s*(--sh-[\w-]+)\s*:\s*([^;]+);\s*(?:\/\*\s*(.*?)\s*\*\/)?/);
    if (m) out.push({ name: m[1], value: m[2].trim(), note: m[3] || '', group });
  }
  return out;
}
const tokens = parseRoot(tokensCss);

/* data-* knobs: attribute -> [{v, css}] */
const knobs = new Map();
for (const m of tokensCss.matchAll(/\[(data-[\w-]+)="([\w-]+)"\]\s*(?:\{([^}]*)\})/g)) {
  if (!knobs.has(m[1])) knobs.set(m[1], []);
  const decl = (m[3] || '').trim().replace(/^--sh-[\w-]+:\s*/, '').replace(/;$/, '').split(';')[0].trim();
  knobs.get(m[1]).push({ v: m[2], css: decl });
}
// `data-theme="auto"` only appears inside a media query; add it by hand if it was seen there.
if (/\[data-theme="auto"\]/.test(tokensCss) && !knobs.get('data-theme').some(x => x.v === 'auto')) knobs.get('data-theme').push({ v: 'auto', css: 'follows the OS setting' });

const tones = [...tokensCss.matchAll(/^\.tone-([\w-]+)/gm)].map(m => m[1]);

const KNOB_INFO = {
  'data-theme': ['Page background, surfaces, text, borders and shadows. A themed element paints its own background, so a dark section can sit inside a light page.', 'html or any section'],
  'data-radius': ['Corner level for every rounded thing: buttons, cards, inputs, modals and the rounded-* utilities.', 'html or any element'],
  'data-btn-radius': ['Corner level for buttons only (and pagination, tabs pills, close buttons). 5 makes pills.', 'any element'],
  'data-card-radius': ['Corner level for cards, modals, menus and accordions.', 'any element'],
  'data-input-radius': ['Corner level for text inputs, selects and textareas. 5 makes pills.', 'any element'],
  'data-shadow': ['Elevation of cards, from none (0) to very high (5). Also drives the shadow-elevation utility.', 'html or any element'],
  'data-density': ['Component padding multiplier: compact = .75, comfortable = 1.25, default = 1.', 'html or any element'],
};

/* ---------------------------------------------------------------- breakpoints / layers */
const buildJs = read('build.js');
const bpMatch = buildJs.match(/BREAKPOINTS\s*=\s*\{([^}]*)\}/);
const BREAKPOINTS = bpMatch ? Object.fromEntries([...bpMatch[1].matchAll(/(\w+)\s*:\s*(\d+)/g)].map(m => [m[1], +m[2]])) : { sm: 640, md: 768, lg: 1024, xl: 1280 };
const layerDecl = (read('src/index.css').match(/@layer[^;{]+;/) || ['@layer shine.tokens, shine.reset, shine.base, shine.components, shine.utilities;'])[0];

/* ---------------------------------------------------------------- components */
const COMPONENTS = [
  {
    id: 'layout', file: 'layout', title: 'Layout primitives',
    intro: 'Easy-to-use building blocks for spacing and page width. Gap, width and section padding follow <code>--sh-stack-gap</code>, <code>--sh-center-max</code> and <code>--sh-section-gap</code>; utilities such as <code>gap-2</code> or <code>py-4</code> override them.',
    desc: {
      stack: 'Vertical flex column with a consistent gap.', cluster: 'Wrapping horizontal row, vertically centered, with a gap.',
      center: 'Centered container with a max width and side padding.', section: 'Large vertical padding for a page section (scales with density, or set --sh-section-gap).',
      'full-bleed': 'Edge-to-edge band (100vw) inside a centered page. The body clips horizontal overflow.',
      'grid-hairline': 'Items separated by 1px lines instead of gaps. Use with grid or flex; direct children get the page background.',
      eyebrow: 'Small uppercase label above a heading, colored by the tone.',
      'display-1': 'Largest fluid hero heading (2.5rem to 4.5rem).', 'display-2': 'Large fluid hero heading (2rem to 3.5rem).', 'display-3': 'Medium fluid hero heading (1.75rem to 2.75rem).',
      banner: 'Thin announcement strip filled with the tone color; links inside are underlined.',
      segmented: 'Segmented switch: radio labels, or buttons with aria-pressed, aria-selected or .active.',
      active: 'Marks the selected button inside a .segmented switch (aria-pressed="true" does the same).',
    },
    examples: [{ html: `<div class="stack">
  <strong>Stack</strong>
  <p class="m-0">Children are spaced evenly.</p>
  <div class="cluster">
    <span class="badge">Cluster</span><span class="badge">of</span><span class="badge">items</span><button class="btn btn-sm">Action</button>
  </div>
</div>`, wrap: 'block' },
    { title: 'Eyebrow, display, banner, segmented, hairline grid, full-bleed', wrap: 'stack gap-6', html: `<div class="banner tone-accent"><span>Shine 1.1 is out.</span><a href="#c-layout">See what is new</a></div>
<div class="stack gap-2">
  <p class="eyebrow m-0">Layout</p>
  <h3 class="display-3 m-0">Fluid headings</h3>
</div>
<div class="segmented self-start" role="radiogroup" aria-label="Billing period">
  <label><input type="radio" name="ex-billing" checked> Monthly</label>
  <label><input type="radio" name="ex-billing"> Yearly</label>
</div>
<ul class="grid grid-cols-1 sm:grid-cols-3 grid-hairline list-none p-0 m-0">
  <li class="p-4">One</li><li class="p-4">Two</li><li class="p-4">Three</li>
</ul>
<div class="full-bleed bg-surface-2 py-6 text-center">Full-bleed band</div>` }],
  },
  {
    id: 'button', file: 'button', title: 'Button',
    intro: 'A <code>btn</code> is solid by default. Add a style (outline, soft, ghost, link), a size, and a tone class to recolor it.',
    desc: {
      btn: 'Base solid button. Works on button, a and summary.',
      'btn-sm': 'Smaller padding and text.', 'btn-lg': 'Larger padding and text.',
      'btn-outline': 'Transparent with a tone-colored border.', 'btn-soft': 'Light tinted background.',
      'btn-ghost': 'No background until hover.', 'btn-link': 'Looks like an underlined text link.',
      'btn-block': 'Full-width, block-level button.', 'btn-icon': 'Square button for a single icon or glyph.',
    },
    examples: [{ html: `<button class="btn">Solid</button>
<button class="btn btn-outline">Outline</button>
<button class="btn btn-soft tone-success">Soft</button>
<button class="btn btn-ghost">Ghost</button>
<button class="btn btn-link">Link</button>
<button class="btn btn-sm">Small</button>
<button class="btn btn-lg tone-danger">Large</button>
<button class="btn btn-icon" aria-label="Star">★</button>
<button class="btn" disabled>Disabled</button>` }],
  },
  {
    id: 'card', file: 'card', title: 'Card',
    intro: 'A bordered surface. Radius follows <code>data-card-radius</code>, elevation follows <code>data-shadow</code>.',
    desc: {
      card: 'Bordered surface with radius and shadow.', 'card-flat': 'Removes the shadow.',
      'card-header': 'Padded top area with a bottom border.', 'card-body': 'Padded main area.',
      'card-footer': 'Padded bottom area with a top border.', 'card-title': 'Heading style for a card.',
      'card-media': 'Full-width image at the top, rounded to match the card.',
    },
    examples: [{ html: `<article class="card">
  <div class="card-header"><h3 class="card-title">Title</h3></div>
  <div class="card-body">Body text. Radius and shadow follow the knobs.</div>
  <div class="card-footer"><button class="btn btn-sm">Save</button></div>
</article>` }],
  },
  {
    id: 'form', file: 'form', title: 'Form',
    intro: 'Native controls, styled. Wrap a label, control and hint in <code>field</code> for even spacing. Mark errors with <code>is-invalid</code> or <code>aria-invalid="true"</code>.',
    desc: {
      input: 'Text input.', select: 'Dropdown select with a custom arrow.', textarea: 'Multi-line text input.',
      'is-invalid': 'Red error state (aria-invalid="true" does the same). Turns the next hint red.',
      'input-sm': 'Smaller input.', 'input-lg': 'Larger input.',
      checkbox: 'Checkbox tinted with the tone.', radio: 'Radio button tinted with the tone.',
      switch: 'Toggle switch (use on a checkbox input).', label: 'Form label.',
      field: 'Groups label, control and hint in a tidy grid.', hint: 'Small helper text under a control.',
      'input-group': 'Joins inputs, buttons and addons into one bar with shared borders. Items must be direct children.',
      'input-addon': 'Muted text cell (a prefix, suffix or unit) inside an input-group.',
      range: 'Slider (use on input type=range), tinted with the tone.', file: 'File picker (use on input type=file) with a soft-button style.',
    },
    examples: [{ html: `<div class="field">
  <label class="label" for="ex-name">Name</label>
  <input class="input" id="ex-name" placeholder="Ada Lovelace">
  <span class="hint">Helper text</span>
</div>
<div class="field">
  <label class="label" for="ex-mail">Email</label>
  <input class="input is-invalid" id="ex-mail" value="nope" aria-invalid="true">
  <span class="hint">Enter a valid email</span>
</div>
<div class="field">
  <label class="label" for="ex-plan">Plan</label>
  <select class="select" id="ex-plan"><option>Free</option><option>Pro</option></select>
</div>
<div class="field">
  <label class="label" for="ex-msg">Message</label>
  <textarea class="textarea" id="ex-msg"></textarea>
</div>
<label class="flex items-center gap-2"><input type="checkbox" class="checkbox" checked> Checkbox</label>
<label class="flex items-center gap-2"><input type="radio" class="radio" name="ex-r" checked> Radio</label>
<label class="flex items-center gap-2"><input type="checkbox" class="switch" checked> Switch</label>
<div class="input-group">
  <span class="input-addon">https://</span>
  <input class="input" aria-label="Domain" placeholder="example.com">
  <button class="btn">Go</button>
</div>
<input type="range" class="range" aria-label="Volume" value="40">
<input type="file" class="file" aria-label="Upload file">`, wrap: 'grid grid-cols-1 md:grid-cols-2 gap-4' }],
  },
  {
    id: 'badge', file: 'badge', title: 'Badge, avatar, divider',
    intro: 'Small status chips, round avatars and separators. Badges take tone classes.',
    desc: {
      badge: 'Small tinted pill.', 'badge-solid': 'Solid tone fill.', 'badge-outline': 'Outlined, no fill.',
      avatar: 'Round box for initials or an image.', 'avatar-group': 'Overlapping row of avatars, each ringed in the page background. On a card, set style="--sh-avatar-ring:var(--sh-surface)".', divider: 'Horizontal rule; put text inside for a labelled divider.',
    },
    examples: [{ html: `<span class="badge">Default</span>
<span class="badge tone-success">Success</span>
<span class="badge badge-solid tone-danger">Solid</span>
<span class="badge badge-outline tone-info">Outline</span>
<span class="avatar">AB</span>
<div class="avatar-group"><span class="avatar">AB</span><span class="avatar">CD</span><span class="avatar">EF</span></div>
<hr class="divider w-full">
<div class="divider w-full">or</div>`, wrap: 'flex flex-wrap items-center gap-2' }],
  },
  {
    id: 'alert', file: 'alert', title: 'Alert and kbd',
    intro: 'Inline messages and keyboard keys. Alerts take tone classes.',
    desc: { alert: 'Tinted message box.', 'alert-solid': 'Solid tone fill.', 'alert-title': 'Bold first line.', kbd: 'Keyboard key cap.' },
    examples: [{ html: `<div class="alert tone-info"><span class="alert-title">Heads up</span> Soft alert.</div>
<div class="alert alert-solid tone-danger"><span class="alert-title">Failed</span> Solid alert.</div>
<p>Press <kbd class="kbd">Ctrl</kbd> + <kbd class="kbd">K</kbd></p>`, wrap: 'grid gap-3' }],
  },
  {
    id: 'overlay', file: 'overlay', title: 'Overlays: modal, offcanvas, dropdown, tooltip',
    intro: 'No JavaScript. Modals use <code>&lt;dialog&gt;</code> with <code>command</code> / <code>commandfor</code> (Invoker Commands). Offcanvas uses the Popover API. Dropdowns use <code>&lt;details&gt;</code>. Tooltips use a data attribute.',
    desc: {
      modal: 'Centered dialog. Put it on a &lt;dialog&gt;.', 'modal-sm': 'Narrower modal.', 'modal-lg': 'Wider modal.',
      'modal-full': 'Nearly full-screen modal.', 'modal-header': 'Top bar of a modal.', 'modal-body': 'Padded content of a modal.',
      'modal-footer': 'Bottom bar for action buttons.', offcanvas: 'Side panel that slides in. Put it on an element with the popover attribute.',
      'offcanvas-right': 'Slides in from the right.', 'offcanvas-top': 'Slides in from the top.', 'offcanvas-bottom': 'Slides in from the bottom.',
      'offcanvas-header': 'Top bar of an offcanvas.', 'offcanvas-body': 'Padded content of an offcanvas.',
      'btn-close': 'Round close button with a multiplication sign.', dropdown: 'Wrapper for a details/summary dropdown.',
      'dropdown-end': 'Aligns the menu to the right edge.', 'dropdown-menu': 'Popover menu: put on an element with popover, open with a popovertarget button. Closes on outside click and Esc.', 'dropdown-menu-end': 'Aligns a popover menu to the end edge of its button.', menu: 'Vertical list of links or buttons.',
      'menu-divider': 'Thin separator line between menu items.', active: 'Highlights the current menu or tab item.',
      toast: 'Notification box. On an element with popover="manual" it floats bottom-right; without popover it is a static notice. Tone sets the left border. Show one floating toast at a time; they share the same corner.',
      'toast-top': 'Positions the toast at the top.', 'toast-left': 'Positions the toast at the left.', 'toast-center': 'Centers the toast horizontally.',
      'data-tooltip': 'Attribute: text shown on hover or focus.', 'data-tooltip-pos': 'Attribute: top (default), bottom, left or right.',
    },
    examples: [
      { title: 'Toast', html: `<button class="btn" popovertarget="demo-toast">Show toast</button>
<div id="demo-toast" popover="manual" class="toast tone-success" role="status">
  <strong>Saved.</strong> Your changes are live.
  <button class="btn-close" popovertarget="demo-toast" popovertargetaction="hide" aria-label="Dismiss"></button>
</div>
<div class="toast tone-info">A static toast is just a card notice.</div>`, note: 'Showing needs a trigger: a <code>popovertarget</code> button works with no JS, but opening one automatically (after a save, say) needs <code>el.showPopover()</code>; popover="manual" does not auto-dismiss, so call <code>hidePopover()</code> after a timeout if you want that.' },
      { title: 'Modal', html: `<button class="btn" command="show-modal" commandfor="demo-modal">Open modal</button>
<dialog id="demo-modal" class="modal" closedby="any" aria-labelledby="demo-modal-title">
  <div class="modal-header">
    <h3 class="card-title" id="demo-modal-title">Modal title</h3>
    <button class="btn-close" command="close" commandfor="demo-modal" aria-label="Close"></button>
  </div>
  <div class="modal-body">Esc closes it; closedby="any" adds a click outside. Focus is trapped natively.</div>
  <div class="modal-footer">
    <button class="btn btn-ghost" command="close" commandfor="demo-modal">Cancel</button>
    <button class="btn" command="close" commandfor="demo-modal">OK</button>
  </div>
</dialog>`, note: 'Browsers without Invoker Commands: write <code>&lt;dialog class="modal" popover id="…"&gt;</code> and open it with <code>popovertarget="…"</code> instead; the CSS styles both.' },
      { title: 'Offcanvas', html: `<button class="btn" popovertarget="demo-oc">Open panel</button>
<aside id="demo-oc" popover class="offcanvas" aria-label="Demo panel">
  <div class="offcanvas-header">
    <strong>Panel</strong>
    <button class="btn-close" popovertarget="demo-oc" popovertargetaction="hide" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body">Slides in from the left. Add offcanvas-right, -top or -bottom to change the side.</div>
</aside>` },
      { title: 'Dropdown', html: `<details class="dropdown">
  <summary class="btn btn-outline">Menu</summary>
  <ul class="menu">
    <li><a href="#overlay" class="active">Profile</a></li>
    <li><a href="#overlay">Settings</a></li>
    <li><hr class="menu-divider"></li>
    <li><button type="button">Sign out</button></li>
  </ul>
</details>`, wrap: 'pb-16' },
      { title: 'Tooltip', html: `<button class="btn btn-outline" data-tooltip="Saved to your account">Hover me</button>
<button class="btn btn-outline" data-tooltip="Below" data-tooltip-pos="bottom">Bottom</button>
<button class="btn btn-outline" data-tooltip="Right" data-tooltip-pos="right">Right</button>`, wrap: 'flex flex-wrap items-center gap-6 py-6' },
    ],
  },
  {
    id: 'nav', file: 'nav', title: 'Navigation',
    intro: 'Navbar, breadcrumb, pagination and tabs. Use real <code>&lt;nav&gt;</code>, lists, and <code>aria-current="page"</code> for the active item.',
    desc: {
      navbar: 'Horizontal bar that wraps on small screens.', 'navbar-brand': 'Logo or site name link.',
      'navbar-nav': 'List of navbar links.', 'navbar-end': 'Pushes an item to the right edge.',
      breadcrumb: 'Slash-separated trail (use on ol/ul).', pagination: 'Row of page links (use on ul).',
      tabs: 'Underlined tab row (use on ul).', 'tabs-pills': 'Combine with tabs for pill-shaped tabs.',
      active: 'Marks the current tab or menu item (aria-current works too).',
    },
    examples: [{ html: `<nav class="navbar" aria-label="Demo">
  <a class="navbar-brand" href="#nav">Brand</a>
  <ul class="navbar-nav">
    <li><a href="#nav" aria-current="page">Home</a></li>
    <li><a href="#nav">Docs</a></li>
  </ul>
  <a class="navbar-end btn btn-sm" href="#nav">Sign in</a>
</nav>

<nav aria-label="Breadcrumb">
  <ol class="breadcrumb">
    <li><a href="#nav">Home</a></li>
    <li><a href="#nav">Docs</a></li>
    <li aria-current="page">Navigation</li>
  </ol>
</nav>

<ul class="tabs">
  <li><a href="#nav" aria-current="page">Overview</a></li>
  <li><a href="#nav">Usage</a></li>
  <li><a href="#nav">API</a></li>
</ul>

<ul class="tabs tabs-pills">
  <li><a href="#nav" aria-current="page">One</a></li>
  <li><a href="#nav">Two</a></li>
</ul>

<nav aria-label="Pages">
  <ul class="pagination">
    <li><a href="#nav">Prev</a></li>
    <li><a href="#nav" aria-current="page">1</a></li>
    <li><a href="#nav">2</a></li>
    <li><a href="#nav">Next</a></li>
  </ul>
</nav>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'content', file: 'content', title: 'Content: accordion, table, progress, meter, stat, prose',
    intro: 'Building blocks for documents. The accordion is plain <code>&lt;details&gt;</code>; the progress bar is a native <code>&lt;progress&gt;</code>; <code>prose</code> styles long-form HTML such as articles.',
    desc: {
      accordion: 'Bordered stack of &lt;details&gt; items with a chevron.', table: 'Full-width table with row borders.',
      'table-striped': 'Zebra rows.', 'table-hover': 'Highlights the row under the pointer.',
      'table-compact': 'Tighter cell padding.', 'table-wrap': 'Scroll container for a table. Give it max-h-64 or max-h-96 and the header row sticks. Add tabindex="0", role="region" and an aria-label so keyboard users can scroll it.',
      'table-bordered': 'Borders on every cell.', 'table-borderless': 'No cell borders.',
      'table-sticky-col': 'Pins the first column while the table scrolls sideways (inside .table-wrap).',
      'table-stack': 'On phones, each row becomes a card. Put data-label="Column" on every td.',
      'data-label': 'Attribute on a td: the column name shown in .table-stack mode.',
      active: 'Highlights a row or cell (also aria-selected="true" or any tone-* class).',
      progress: 'Rounded progress bar (use on &lt;progress&gt;).', prose: 'Styles plain h1-h4, p, lists, code, tables and quotes inside it.',
      meter: 'Gauge bar (use on &lt;meter&gt;); green, amber or red from low/high/optimum.',
      stat: 'Metric block: label, big value, description. Works inside a card.',
      'stat-label': 'Small muted label above the value.', 'stat-value': 'Large bold number.', 'stat-desc': 'Small muted note under the value.',
      'skip-link': 'Hidden link that appears on keyboard focus; place first in body.',
    },
    examples: [{ html: `<div class="accordion">
  <details open><summary>First item</summary><p>Opens and closes natively.</p></details>
  <details><summary>Second item</summary><p>More content.</p></details>
</div>

<div class="table-wrap max-h-64" tabindex="0" role="region" aria-label="Team">
  <table class="table table-striped table-hover table-stack">
    <caption>Team (sort arrows come from aria-sort; stacks into cards on phones)</caption>
    <thead><tr><th aria-sort="ascending">Name</th><th aria-sort="none">Role</th><th class="text-right">Commits</th></tr></thead>
    <tbody>
      <tr><td data-label="Name">Ada</td><td data-label="Role">Engineer</td><td data-label="Commits" class="text-right">1,204</td></tr>
      <tr class="tone-success"><td data-label="Name">Grace</td><td data-label="Role">Admiral</td><td data-label="Commits" class="text-right">982</td></tr>
      <tr aria-selected="true"><td data-label="Name">Alan</td><td data-label="Role">Researcher</td><td data-label="Commits" class="text-right">640</td></tr>
    </tbody>
    <tfoot><tr><td>Total</td><td></td><td class="text-right">2,826</td></tr></tfoot>
  </table>
</div>

<table class="table table-bordered table-compact">
  <thead><tr><th>Plan</th><th>Price</th></tr></thead>
  <tbody><tr><td>Free</td><td>$0</td></tr><tr class="tone-danger"><td>Legacy</td><td>Ends soon</td></tr></tbody>
</table>

<progress class="progress" value="60" max="100" aria-label="Upload"></progress>
<progress class="progress tone-success" value="30" max="100" aria-label="Done"></progress>

<meter class="meter" value="80" min="0" max="100" low="30" high="70" optimum="100" aria-label="Good"></meter>
<meter class="meter" value="50" min="0" max="100" low="30" high="70" optimum="100" aria-label="Fair"></meter>
<meter class="meter" value="15" min="0" max="100" low="30" high="70" optimum="100" aria-label="Poor"></meter>

<div class="card"><div class="card-body stat">
  <span class="stat-label">Revenue</span><span class="stat-value">$12,480</span><span class="stat-desc">+8% from last month</span>
</div></div>

<a class="skip-link" href="#main">Skip to content</a>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'extras', file: 'extras', title: 'Extras: list group, button group, floating label, carousel',
    intro: 'Small add-ons. The carousel is plain scroll-snap (link to item ids, no JS); the floating label needs <code>placeholder=" "</code> on the input.',
    desc: {
      'list-group': 'Bordered stacked list; a/button items get hover, [aria-current] or .active is solid.',
      'btn-group': 'Joins adjacent .btn elements into one segmented control.', 'btn-caret': 'Adds a down chevron; pair with popovertarget for a split button menu.', glass: 'Frosted-glass surface (blurred, translucent). Tune with --sh-glass-blur and --sh-glass-opacity.', 'modal-blur': 'Blurs the page behind an open modal.', 'btn-group-vertical': 'Button group stacked vertically.',
      floating: 'Wrapper whose label floats above the input when focused or filled.',
      carousel: 'Scroll-snap slider; each child fills the width.', 'carousel-peek': 'Items are 85% wide so the next one peeks in.',
      'carousel-hide-bar': 'Hides the carousel scrollbar.', 'stretched-link': 'Makes a link cover its whole positioned parent, such as a card.',
      indicator: 'Wrapper that pins an .indicator-item to its top-right corner.', 'indicator-item': 'Badge or dot placed on the corner of an .indicator.',
      dot: 'Small status dot colored by tone.', vr: 'Vertical rule for flex rows.', lead: 'Larger intro paragraph.', mark: 'Highlighted text (also styles the mark element).',
      active: 'With .list-group items: marks the current item.', btn: 'Used inside .btn-group.', input: 'Used inside .floating.', textarea: 'Used inside .floating.', card: 'Cards containing a .stretched-link become positioned.',
    },
    examples: [{ html: `<div class="btn-group">
  <button class="btn">Save</button>
  <button class="btn btn-caret" popovertarget="split-menu" aria-label="More save options"></button>
</div>
<div id="split-menu" popover class="menu dropdown-menu dropdown-menu-end">
  <a href="#extras">Save as…</a><a href="#extras">Export PDF</a>
</div>

<div class="card glass p-6">Frosted glass card</div>

<div class="list-group">
  <span>Plain item</span>
  <a href="#extras" aria-current="true">Current link</a>
  <a href="#extras">Link item</a>
</div>

<div class="btn-group"><button class="btn btn-outline">Left</button><button class="btn btn-outline">Middle</button><button class="btn btn-outline">Right</button></div>

<div class="floating"><input class="input" placeholder=" " id="fl-email"><label for="fl-email">Email</label></div>

<div class="carousel carousel-peek carousel-hide-bar gap-4">
  <div id="s1" class="card card-body">Slide 1 <a href="#s2">Next</a></div>
  <div id="s2" class="card card-body">Slide 2 <a href="#s1">Prev</a></div>
</div>

<div class="card card-body"><a class="stretched-link" href="#extras">Whole card is a link</a></div>

<div class="cluster"><span class="indicator"><span class="indicator-item badge badge-solid tone-danger">3</span><button class="btn">Inbox</button></span><span class="dot tone-success"></span> Online <span class="vr"></span> <mark>marked</mark></div>
<p class="lead">A lead paragraph.</p>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'datatable', file: 'datatable', title: 'Data table (widgets add-on)',
    intro: 'Extends <code>.table</code> for interactive grids. Load <code>dist/shine-widgets.min.css</code> after the core. Sort arrows come from <code>aria-sort</code>, selected rows from <code>aria-selected="true"</code>; Shine only styles, your script (or <a class="link underline" href="https://github.com/asticore/spark">Spark</a>) sets the attributes.',
    desc: {
      dt: 'Bordered, rounded wrapper for toolbar + table + pagination bar.', 'dt-toolbar': 'Row above the table for search, filters and the column menu.',
      'dt-pagebar': 'Row below the table: row count on one side, .pagination on the other.', 'dt-search': 'Flexible search field slot in the toolbar.',
      'dt-filters': 'Wrapping group of filter controls.', 'dt-spacer': 'Pushes the following toolbar items to the end.',
      'table-comfortable': 'Roomier cell padding (counterpart of table-compact).', 'table-sticky-head': 'Sticky header row when the table sits in a scrolling box.',
      'table-selectable': 'Pointer cursor, focus ring and a left accent on aria-selected rows.', 'dt-resize': 'Drag handle at the end of a th; JS sets the column width.',
      table: 'Core table, extended here with sort, selection and resize hooks.', 'table-wrap': 'Core scroll container; inside .dt it sits between toolbar and page bar.', pagination: 'Core pagination, tidied when placed in .dt-pagebar.', checkbox: 'Core checkbox, vertically centered in table cells.',
      'dt-empty': 'Centered empty state (icon, text, button) for a table with no rows.',
    },
    examples: [{ html: `<div class="dt">
  <div class="dt-toolbar"><input class="input dt-search" type="search" placeholder="Search"><div class="dt-filters"><button class="btn btn-sm btn-outline">Filters</button></div><span class="dt-spacer"></span><button class="btn btn-sm btn-outline">Columns</button></div>
  <div class="table-wrap">
    <table class="table table-hover table-selectable">
      <thead><tr><th aria-sort="ascending">Name<span class="dt-resize"></span></th><th aria-sort="none">Plan</th></tr></thead>
      <tbody><tr><td>Ada</td><td>Pro</td></tr><tr aria-selected="true"><td>Lin</td><td>Free</td></tr></tbody>
    </table>
  </div>
  <div class="dt-pagebar"><span>1-2 of 2</span><ul class="pagination"><li><span aria-current="page">1</span></li></ul></div>
</div>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'timeline', file: 'timeline', title: 'Timeline (widgets add-on)',
    intro: 'A list of events on a line. Default is vertical; add <code>timeline-alt</code> for alternating sides (from 640px) or <code>timeline-horizontal</code>. Markers hold text, an icon or an image; an empty marker is a dot.',
    desc: {
      timeline: 'Vertical list of events joined by a line.', 'timeline-item': 'One event.', 'timeline-marker': 'Round marker: icon, number, image or empty dot. Colored by the tone.',
      'timeline-date': 'Date or time label.', 'timeline-body': 'Event content.', 'timeline-alt': 'Alternate items left and right of a center line (640px and up).',
      'timeline-horizontal': 'Lay the events out in a row; scrolls sideways when tight.', pending: 'Future item: grey marker.',
    },
    examples: [{ html: `<ol class="timeline">
  <li class="timeline-item"><span class="timeline-marker tone-success">1</span><span class="timeline-date">Jan 2025</span><div class="timeline-body"><strong>Kickoff</strong><p>Project started.</p></div></li>
  <li class="timeline-item" aria-current="step"><span class="timeline-marker"></span><span class="timeline-date">Mar 2025</span><div class="timeline-body"><strong>Beta</strong></div></li>
  <li class="timeline-item pending"><span class="timeline-marker"></span><span class="timeline-date">Jun 2025</span><div class="timeline-body"><strong>Launch</strong></div></li>
</ol>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'stepper', file: 'stepper', title: 'Stepper (widgets add-on)',
    intro: 'Progress through steps. Horizontal by default; <code>stepper-vertical</code> stacks them. Mark states with <code>done</code>, <code>aria-current="step"</code> and <code>error</code>; an empty <code>step-marker</code> shows the step number, a tick (done) or "!" (error).',
    desc: {
      stepper: 'Row of steps with connectors.', step: 'One step. Add done, error or aria-current="step".', 'step-marker': 'Numbered circle; leave empty for auto number/tick/!.',
      'step-label': 'Step title.', 'step-desc': 'Optional small description.', 'stepper-vertical': 'Vertical steps with a connector down the side.',
      'stepper-sm': 'Small stepper.', 'stepper-lg': 'Large stepper.', done: 'Completed step.', error: 'Step with a problem (danger color).',
    },
    examples: [{ html: `<ol class="stepper">
  <li class="step done"><span class="step-marker"></span><span class="step-label">Account</span></li>
  <li class="step" aria-current="step"><span class="step-marker"></span><span class="step-label">Details</span></li>
  <li class="step error"><span class="step-marker"></span><span class="step-label">Payment</span></li>
  <li class="step"><span class="step-marker"></span><span class="step-label">Done</span></li>
</ol>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'rating', file: 'rating', title: 'Star rating (widgets add-on)',
    intro: 'Display: set <code>--sh-rating</code> (0-5, halves allowed) on a <code>.rating</code> span. Input: radio + label pairs inside <code>.rating-input</code>; every star up to the checked one lights. Color follows <code>--sh-rating-color</code> or the tone.',
    desc: { rating: 'Read-only stars; value from --sh-rating.', 'rating-input': 'Clickable stars from radio inputs and labels.', 'rating-half': 'Half-star steps (use 10 radio/label pairs).', 'rating-sm': 'Smaller stars.', 'rating-lg': 'Larger stars.' },
    examples: [{ html: `<span class="rating" role="img" aria-label="3.5 out of 5" style="--sh-rating:3.5"></span>
<div class="rating-input rating-lg" role="radiogroup" aria-label="Rate">
  <input type="radio" name="demo-r" id="dr1"><label for="dr1">1</label><input type="radio" name="demo-r" id="dr2"><label for="dr2">2</label><input type="radio" name="demo-r" id="dr3" checked><label for="dr3">3</label><input type="radio" name="demo-r" id="dr4"><label for="dr4">4</label><input type="radio" name="demo-r" id="dr5"><label for="dr5">5</label>
</div>` }],
  },
  {
    id: 'skeleton', file: 'skeleton', title: 'Skeleton (widgets add-on)',
    intro: 'Static grey placeholder shapes shown while content loads. They do not animate; for a moving shimmer use <a class="link underline" href="https://github.com/asticore/spark">Spark</a>.',
    desc: { skeleton: 'Grey placeholder block; hides its children.', 'skeleton-text': 'One line of text (last line of a group is shorter).', 'skeleton-title': 'Heading-sized bar.', 'skeleton-avatar': 'Round avatar placeholder.', 'skeleton-card': 'Card-sized block.', 'skeleton-line': 'Thin 1px rule.' },
    examples: [{ html: `<div class="flex gap-3 items-start" aria-busy="true"><span class="skeleton skeleton-avatar"></span><div class="flex-1"><span class="skeleton skeleton-title"></span><span class="skeleton skeleton-text"></span><span class="skeleton skeleton-text"></span></div></div>`, wrap: 'grid gap-5' }],
  },
  {
    id: 'calendar', file: 'calendar', title: 'Calendar (widgets add-on)',
    intro: 'Month grid of 7 columns. Week start is just the order of the weekday headers and the leading blank/outside days in your markup. Days are buttons with <code>aria-pressed="true"</code> when selected, <code>today</code>, <code>outside</code>, <code>has-event</code> or range classes.',
    desc: { calendar: 'Bordered month box.', 'calendar-head': 'Title row (month name, prev/next buttons).', 'calendar-grid': '7-column grid for weekday names and days.', 'calendar-dow': 'Weekday column heading.', 'calendar-day': 'A day cell (button).', today: 'Outlines today (or aria-current="date").', outside: 'Day from the neighbouring month.', 'in-range': 'Day inside a selected range.', 'range-start': 'First day of a range.', 'range-end': 'Last day of a range.', selected: 'Selected day (aria-pressed="true" does the same; use aria-selected="true" on role="gridcell").', 'has-event': 'Adds an event dot under the number.', 'calendar-dots': 'Several event dots in a row.' },
    examples: [{ html: `<div class="calendar">
  <div class="calendar-head"><button class="btn btn-sm btn-ghost" aria-label="Previous month">&lsaquo;</button><span>March 2025</span><button class="btn btn-sm btn-ghost" aria-label="Next month">&rsaquo;</button></div>
  <div class="calendar-grid">
    <span class="calendar-dow">Mo</span><span class="calendar-dow">Tu</span><span class="calendar-dow">We</span><span class="calendar-dow">Th</span><span class="calendar-dow">Fr</span><span class="calendar-dow">Sa</span><span class="calendar-dow">Su</span>
    <button class="calendar-day outside">24</button><button class="calendar-day outside">25</button><button class="calendar-day outside">26</button><button class="calendar-day outside">27</button><button class="calendar-day outside">28</button><button class="calendar-day">1</button><button class="calendar-day">2</button>
    <button class="calendar-day today has-event">3</button><button class="calendar-day range-start">4</button><button class="calendar-day in-range">5</button><button class="calendar-day range-end">6</button><button class="calendar-day" disabled>7</button><button class="calendar-day" aria-pressed="true">8</button><button class="calendar-day">9</button>
  </div>
</div>`, wrap: 'grid gap-5' }],
  },
];

/* ------------------------------------------------------------------ helpers */
function classesOf(file) {
  const css = stripComments(read(fs.existsSync(path.join(ROOT, `src/components/${file}.css`)) ? `src/components/${file}.css` : `src/widgets/${file}.css`)).replace(/@media (?:print|\(forced-colors: active\))\s*\{[\s\S]*?\}\s*\}/g, '');
  const found = [];
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    if (m[1].trim().startsWith('@')) continue;
    for (const c of m[1].replace(/:not\([^)]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]*)|\[(data-[\w-]+)\]/g)) {
      const name = c[1] || c[2];
      if (!found.includes(name)) found.push(name);
    }
  }
  return found;
}

const code = s => `<code class="font-mono text-sm bg-surface-2 px-1 rounded">${esc(s)}</code>`;
const pre = s => `<pre class="bg-surface-2 p-4 text-sm overflow-x-auto m-0" tabindex="0"><code>${esc(s)}</code></pre>`;
const table = (head, rows, cls = 'table table-compact table-striped') =>
  `<div class="table-wrap"><table class="${cls}"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>\n${rows.join('\n')}\n</tbody></table></div>`;

/* ----------------------------------------------------------------- utilities */
function parseUtilities(css) {
  const rules = []; let i = 0, kinds = [], group = '', header = '', seenToken = false;
  while (i < css.length) {
    if (css.startsWith('/*', i)) {
      const e = css.indexOf('*/', i);
      const t = css.slice(i + 2, e).trim(); i = e + 2;
      let m;
      if ((m = t.match(/^@variants\s+(.*)$/))) kinds = m[1].trim().split(/\s+/);
      else if (t === '@end') kinds = [];
      else if (!seenToken) header = t;
      else group = t;
      seenToken = true; continue;
    }
    if (/\s/.test(css[i])) { i++; continue; }
    seenToken = true;
    const b = css.indexOf('{', i);
    const prelude = css.slice(i, b).trim();
    let d = 1, j = b + 1;
    while (d && j < css.length) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; }
    const body = css.slice(b + 1, j - 1).trim(); i = j;
    if (/^(@|:where\()/.test(prelude)) continue; // at-rules and shared plumbing are not classes
    rules.push({ sel: prelude, body, kinds: [...kinds], group });
  }
  return { header, rules };
}

const splitTop = sel => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } return [...out, cur].map(s => s.trim()).filter(Boolean); };
const tidyBody = b => b.replace(/\s+/g, ' ').replace(/;\s*$/, '').replace(/\s*;\s*/g, '; ').replace(/;\s*$/, '').trim();

const utilFiles = fs.readdirSync(path.join(ROOT, 'src/utilities')).filter(f => f.endsWith('.css')).sort();
const UTIL_ORDER = ['layout', 'flex-grid', 'spacing', 'sizing', 'typography', 'color', 'borders', 'effects', 'interactivity'];
utilFiles.sort((a, b) => (UTIL_ORDER.indexOf(a.slice(0, -4)) + 99) % 99 - (UTIL_ORDER.indexOf(b.slice(0, -4)) + 99) % 99);
let utilCount = 0, variantCount = 0;
const utilSections = utilFiles.map(f => {
  const name = f.slice(0, -4);
  const { header, rules } = parseUtilities(read(`src/utilities/${f}`));
  let lastGroup = null; const rows = [];
  for (const r of rules) {
    if (r.group !== lastGroup) {
      lastGroup = r.group;
      if (r.group) rows.push(`<tr data-g><th colspan="3" scope="colgroup" class="text-left">${esc(r.group)}</th></tr>`);
    }
    const names = splitTop(r.sel).map(unesc);
    const v = [];
    if (r.kinds.includes('responsive')) v.push(...Object.keys(BREAKPOINTS));
    if (r.kinds.includes('hover')) v.push('hover');
    if (r.kinds.includes('focus')) v.push('focus');
    if (r.kinds.includes('print')) v.push('print');
    utilCount++; variantCount += v.length * names.length;
    rows.push(`<tr data-c="${esc(names.join(' ').toLowerCase())}"><td class="font-mono text-sm"><code>${esc(names.join(', '))}</code></td><td class="text-sm font-mono break-all">${esc(tidyBody(r.body))}</td><td class="text-sm">${v.length ? v.join(' ') : '-'}</td></tr>`);
  }
  return { name, header, rows, count: rules.length };
});

/* ---------------------------------------------------------------------- page */
const toc = []; // {id,label,sub:[{id,label}]}
const sections = [];

// 1. Getting started
toc.push({ id: 'getting-started', label: 'Getting started' });
sections.push(`<section id="getting-started" aria-labelledby="h-getting-started" class="space-y-4">
<h2 id="h-getting-started" class="text-3xl font-bold tracking-tight">Getting started</h2>
<div class="prose max-w-none">
<p>Shine is a pure-CSS utility framework. Add one stylesheet and use class names. There is no JavaScript to load and no build step to run.</p>
</div>
${pre('<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/asticore/shine@v1.1.1/dist/shine.min.css">')}
<div class="prose max-w-none">
<h3>How classes combine</h3>
<p>A component class gives you the base look. Modifier classes change it. Tone classes recolor it. Utilities adjust it locally.</p>
</div>
${pre('<button class="btn btn-outline tone-danger mt-4 md:mt-0">Delete</button>\n<!--     base   style       tone         utilities    -->')}
<div class="prose max-w-none">
<h3>Knobs first, utilities second</h3>
<p>Start by setting a few <a href="#knobs">master knobs</a> on <code>&lt;html&gt;</code>: theme, corner radius, shadow, density and brand colors. The whole site follows. Reach for utility classes only when one element needs to differ. Your own CSS always wins over Shine, so you never need <code>!important</code>.</p>
</div>
${pre('<html data-theme="auto" data-radius="3" data-shadow="2" style="--sh-primary:#0ea5e9">')}
</section>`);

// 2. Knobs
const knobRows = [...knobs].map(([attr, vals]) => {
  const info = KNOB_INFO[attr] || ['', 'any element']; if (!KNOB_INFO[attr]) warnings.push(`no description for ${attr}`);
  return `<tr><td>${code(attr)}</td><td>${vals.map(x => `<code class="font-mono text-sm" title="${esc(x.css)}">${esc(x.v)}</code>`).join(' · ')}</td><td>${info[0]} <span class="text-muted">Set on: ${info[1]}.</span></td></tr>`;
});
const swatch = t => {
  if (/^(#[0-9a-f]{3,8}|rgb|hsl)/i.test(t.value) && !/\//.test(t.value) || /^#/.test(t.value)) return `<span class="inline-block size-5 rounded border" style="background:var(${t.name})" role="img" aria-label="${esc(t.value)}"></span>`;
  if (/^--sh-shadow-/.test(t.name)) return `<span class="inline-block size-5 rounded bg-surface" style="box-shadow:var(${t.name})" role="img" aria-label="shadow preview"></span>`;
  return '';
};
const tokenRows = tokens.map(t => `<tr><td>${code(t.name)}</td><td class="font-mono text-sm break-all">${esc(t.value)}</td><td>${swatch(t)}</td><td class="text-sm text-muted">${esc(t.note || t.group)}</td></tr>`);
const demo = (label, inner) => `<div class="card card-flat"><div class="card-body space-y-3"><p class="text-sm font-semibold m-0">${code(label)}</p>${inner}</div></div>`;
const levels = [0, 1, 2, 3, 4, 5];
toc.push({ id: 'knobs', label: 'Master knobs', sub: [{ id: 'knob-attrs', label: 'Data attributes' }, { id: 'knob-tokens', label: 'CSS variables' }] });
sections.push(`<section id="knobs" aria-labelledby="h-knobs" class="space-y-6">
<h2 id="h-knobs" class="text-3xl font-bold tracking-tight">Master knobs</h2>
<p class="max-w-prose">Knobs are data attributes and CSS variables. Set them on <code>&lt;html&gt;</code> for the whole site, or on any element to restyle just that subtree.</p>
<section id="knob-attrs" aria-labelledby="h-knob-attrs" class="space-y-4">
<h3 id="h-knob-attrs" class="text-xl font-semibold">Data attributes</h3>
${table(['Attribute', 'Values', 'What it changes'], knobRows)}
<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
${demo('data-theme', `<div class="grid grid-cols-3 gap-2">${['light', 'dark', 'auto'].map(v => `<div data-theme="${v}" class="p-3 rounded border text-sm text-center">${v}</div>`).join('')}</div>`)}
${demo('data-radius', `<div class="flex flex-wrap gap-2">${levels.map(v => `<button class="btn btn-sm" data-radius="${v}">${v}</button>`).join('')}</div>`)}
${demo('data-btn-radius', `<div class="flex flex-wrap gap-2">${levels.map(v => `<button class="btn btn-sm btn-outline" data-btn-radius="${v}">${v}</button>`).join('')}</div>`)}
${demo('data-input-radius', `<div class="grid grid-cols-3 gap-2">${[0, 2, 5].map(v => `<input class="input input-sm" data-input-radius="${v}" value="${v}" aria-label="input radius ${v}">`).join('')}</div>`)}
${demo('data-card-radius', `<div class="grid grid-cols-3 gap-2">${[0, 2, 5].map(v => `<div class="card card-flat p-3 text-sm text-center" data-card-radius="${v}">${v}</div>`).join('')}</div>`)}
${demo('data-shadow', `<div class="grid grid-cols-3 gap-3">${[0, 1, 3, 5].map(v => `<div class="card p-3 text-sm text-center" data-shadow="${v}">${v}</div>`).join('')}</div>`)}
${demo('data-density', `<div class="flex flex-wrap items-center gap-2">${['compact', 'default', 'comfortable'].map(v => `<button class="btn btn-sm"${v === 'default' ? '' : ` data-density="${v}"`}>${v}</button>`).join('')}</div>`)}
</div>
</section>
<section id="knob-tokens" aria-labelledby="h-knob-tokens" class="space-y-4">
<h3 id="h-knob-tokens" class="text-xl font-semibold">CSS variables (tokens)</h3>
<p class="max-w-prose">Every <code>--sh-*</code> variable defined on <code>:root</code>. Override any of them on any element: <code>style="--sh-primary:#e11d48"</code> re-brands that subtree.</p>
${table(['Variable', 'Default', 'Preview', 'Note'], tokenRows)}
<p class="max-w-prose">Components also read optional variables that are not set by default. Set them to override one component: ${['--sh-stack-gap', '--sh-center-max', '--sh-section-gap', '--sh-tone', '--sh-on-tone', '--sh-btn-radius', '--sh-card-radius', '--sh-input-radius', '--sh-badge-radius', '--sh-card-shadow', '--sh-elevation', '--sh-ring', '--sh-ring-color', '--sh-avatar-ring', '--sh-table-head-bg', '--sh-font-heading', '--sh-glass-blur', '--sh-glass-opacity'].map(code).join(' ')}.</p>
<p class="max-w-prose">Widgets add-on: ${['--sh-rating', '--sh-rating-size', '--sh-rating-color', '--sh-calendar-cell', '--sh-step-size', '--sh-timeline-marker', '--sh-timeline-line', '--sh-skeleton-bg', '--sh-skeleton-radius'].map(code).join(' ')}.</p>
</section>
</section>`);

// 3. Tones
toc.push({ id: 'tones', label: 'Tones' });
sections.push(`<section id="tones" aria-labelledby="h-tones" class="space-y-4">
<h2 id="h-tones" class="text-3xl font-bold tracking-tight">Tones</h2>
<p class="max-w-prose">Tone classes recolor any component: buttons, badges, alerts, tabs, progress bars, switches. Without a tone, components use <code>--sh-primary</code>.</p>
${table(['Class', 'Preview'], tones.map(t => `<tr><td>${code('tone-' + t)}</td><td class="flex flex-wrap items-center gap-2"><button class="btn btn-sm tone-${t}">Button</button><button class="btn btn-sm btn-outline tone-${t}">Outline</button><span class="badge tone-${t}">Badge</span></td></tr>`))}
${pre('<button class="btn tone-danger">Delete</button>\n<span class="badge tone-success">Live</span>\n<div class="alert tone-warning">Heads up</div>')}
</section>`);

// 4. Components
const compToc = { id: 'components', label: 'Components', sub: [] };
toc.push(compToc);
const compSections = COMPONENTS.map(c => {
  compToc.sub.push({ id: 'c-' + c.id, label: c.title.split(':')[0] });
  const classes = classesOf(c.file);
  const missing = classes.filter(k => !(k in c.desc));
  if (missing.length) warnings.push(`${c.file}.css: no description for ${missing.join(', ')}`);
  const rows = classes.map(k => {
    const attr = k.startsWith('data-');
    return `<tr><td>${code(attr ? k : '.' + k)}</td><td>${c.desc[k] || ''}</td></tr>`;
  });
  const examples = c.examples.map(ex => `<div class="card card-flat overflow-hidden">
${ex.title ? `<div class="card-header"><h4 class="font-semibold m-0">${ex.title}</h4></div>` : ''}<div class="card-body ${ex.wrap || 'flex flex-wrap items-center gap-3'}">
${ex.html}
</div>
${pre(ex.html)}${ex.note ? `<p class="card-footer text-sm m-0">${ex.note}</p>` : ''}
</div>`).join('\n');
  return `<section id="c-${c.id}" aria-labelledby="h-c-${c.id}" class="space-y-4">
<h3 id="h-c-${c.id}" class="text-2xl font-semibold">${c.title}</h3>
<p class="max-w-prose">${c.intro}</p>
${examples}
${table(['Class', 'What it does'], rows)}
</section>`;
});
sections.push(`<section id="components" aria-labelledby="h-components" class="space-y-8">
<h2 id="h-components" class="text-3xl font-bold tracking-tight">Components</h2>
<p class="max-w-prose">Each example below is live, followed by its exact HTML and a table of every class in the source file.</p>
${compSections.join('\n')}
</section>`);

// 5. Utilities
const utilToc = { id: 'utilities', label: 'Utilities', sub: utilSections.map(u => ({ id: 'u-' + u.name, label: u.name })) };
toc.push(utilToc);
sections.push(`<section id="utilities" aria-labelledby="h-utilities" class="space-y-8">
<h2 id="h-utilities" class="text-3xl font-bold tracking-tight">Utilities</h2>
<p class="max-w-prose">${utilCount} utility rules, generated from <code>src/utilities/*.css</code> when this page is built. Class names follow familiar utility conventions (inspired by Tailwind CSS). The last column lists the prefixed versions that the build creates, such as <code>md:p-4</code> or <code>hover:bg-primary</code>.</p>
<div class="field max-w-md" id="util-search-box" hidden>
<label class="label" for="util-search">Filter utilities by class name</label>
<input class="input" id="util-search" type="search" placeholder="e.g. flex, p-4, bg-primary" autocomplete="off">
<span class="hint" id="util-count" aria-live="polite"></span>
</div>
${utilSections.map(u => `<section id="u-${u.name}" aria-labelledby="h-u-${u.name}" class="space-y-3">
<h3 id="h-u-${u.name}" class="text-2xl font-semibold">${esc(u.name)}</h3>
<p class="text-muted text-sm m-0">${esc(u.header)} (${u.count} rules)</p>
${table(['Class', 'CSS', 'Variants'], u.rows, 'table table-compact table-hover util-table')}
</section>`).join('\n')}
</section>`);

// 6. Variants
const bpRows = Object.entries(BREAKPOINTS).map(([k, v]) => `<tr><td>${code(k + ':')}</td><td>${v}px and up</td><td>${code(`${k}:grid-cols-3`)}</td></tr>`);
toc.push({ id: 'variants', label: 'Variants and cascade', sub: [{ id: 'v-responsive', label: 'Responsive' }, { id: 'v-state', label: 'Hover' }, { id: 'v-layers', label: 'Cascade layers' }, { id: 'v-opacity', label: 'Opacity modifiers' }, { id: 'v-tailwind', label: 'Differences from Tailwind' }] });
sections.push(`<section id="variants" aria-labelledby="h-variants" class="space-y-8">
<h2 id="h-variants" class="text-3xl font-bold tracking-tight">Variants and cascade</h2>
<section id="v-responsive" aria-labelledby="h-v-responsive" class="space-y-3">
<h3 id="h-v-responsive" class="text-xl font-semibold">Responsive prefixes</h3>
<p class="max-w-prose">Mobile first. An unprefixed class applies everywhere; a prefixed class applies at that width and up. Only layout-critical utilities have them (see the Variants column above).</p>
${table(['Prefix', 'Min width', 'Example'], bpRows)}
${pre('<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">…</div>')}
</section>
<section id="v-state" aria-labelledby="h-v-state" class="space-y-3">
<h3 id="h-v-state" class="text-xl font-semibold">Hover</h3>
<p class="max-w-prose">${code('hover:')} applies on pointer hover and exists on colors, opacity, shadow and underline. ${code('group-hover:')} applies when a parent with ${code('class="group"')} is hovered. Keyboard focus needs no class: every focusable element gets a visible ring.</p>
${pre('<a class="text-muted hover:text-primary hover:underline" href="#">Link</a>')}
<p class="max-w-prose">There is no <code>dark:</code> variant. Themes switch dark mode through tokens, so the same classes work in both.</p>
</section>
<section id="v-layers" aria-labelledby="h-v-layers" class="space-y-3">
<h3 id="h-v-layers" class="text-xl font-semibold">Cascade layers</h3>
<p class="max-w-prose">Shine is built with CSS <code>@layer</code>. Utilities beat components, components beat base, and your own unlayered CSS beats everything, with no specificity fights.</p>
${pre(layerDecl)}
</section>
<section id="v-opacity" aria-labelledby="h-v-opacity" class="space-y-3">
<h3 id="h-v-opacity" class="text-xl font-semibold">Opacity modifiers</h3>
<p class="max-w-prose">Opacity is a second class, not a slash. Add ${code('bg-o-50')} next to a background color (also ${code('text-o-*')} and ${code('border-o-*')}).</p>
<div class="flex overflow-x-auto" role="img" aria-label="primary at 10, 25, 50, 75 and 100 percent"><div class="bg-primary bg-o-10 h-12 w-16 flex-none"></div><div class="bg-primary bg-o-25 h-12 w-16 flex-none"></div><div class="bg-primary bg-o-50 h-12 w-16 flex-none"></div><div class="bg-primary bg-o-75 h-12 w-16 flex-none"></div><div class="bg-primary bg-o-100 h-12 w-16 flex-none"></div></div>
${pre('<div class="bg-primary bg-o-50 p-4">Half-transparent primary</div>')}
</section>
<section id="v-tailwind" aria-labelledby="h-v-tailwind" class="space-y-3">
<h3 id="h-v-tailwind" class="text-xl font-semibold">Differences from Tailwind</h3>
<ul class="list-disc list-inside space-y-1 max-w-prose">
<li><strong>Semantic colors.</strong> <code>bg-primary</code>, <code>text-danger</code>, <code>bg-primary-soft</code>, <code>text-muted</code>, <code>bg-surface</code>, plus one <code>gray-50</code> to <code>gray-950</code> scale. Add brand colors as tokens.</li>
<li><strong>Opacity modifier classes</strong> (<code>bg-o-50</code>) instead of <code>bg-primary/50</code>.</li>
<li><strong>Radius scales</strong> with <code>data-radius</code>: <code>rounded-lg</code> is 1.5 times the global radius.</li>
<li><strong>Spacing scales</strong> with <code>--sh-space</code> (default .25rem): <code>p-4</code> is 4 units.</li>
<li><strong>No arbitrary values</strong> like <code>w-[13px]</code>; use inline styles or your own CSS.</li>
<li><strong>No <code>dark:</code> variant.</strong> Use <code>data-theme</code>.</li>
<li><strong>Fewer variants.</strong> Only responsive on layout, hover on colors and effects.</li>
</ul>
</section>
</section>`);

/* TOC html */
const tocHtml = (cls) => `<ul class="${cls}">${toc.map(t => `<li><a href="#${t.id}" class="link font-medium">${t.label}</a>${t.sub ? `<ul class="list-none text-sm space-y-1 mt-1 mb-2 pl-4">${t.sub.map(s => `<li><a href="#${s.id}" class="link text-muted">${esc(s.label)}</a></li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`;

const DESC = `Reference for every Shine CSS class and data attribute: master knobs, tones, components with live examples, and ${utilCount} utility classes with their CSS.`;
const html = `<!doctype html>
<html lang="en" data-theme="auto">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shine CSS reference: classes, data attributes and tokens</title>
<meta name="description" content="${esc(DESC)}">
<link rel="canonical" href="https://asticore.github.io/shine/docs/reference.html">
<meta property="og:url" content="https://asticore.github.io/shine/docs/reference.html">
<meta property="og:type" content="website">
<meta property="og:title" content="Shine CSS reference: classes, data attributes and tokens">
<meta property="og:description" content="${esc(DESC)}">
<link rel="stylesheet" href="../dist/shine.min.css">
<link rel="stylesheet" href="../dist/shine-widgets.min.css">
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="border-b">
<nav class="navbar container mx-auto" aria-label="Main">
<a class="navbar-brand" href="reference.html">Shine</a>
<ul class="navbar-nav hidden md:flex">
<li><a href="#getting-started">Getting started</a></li>
<li><a href="#knobs">Knobs</a></li>
<li><a href="#components">Components</a></li>
<li><a href="#utilities">Utilities</a></li>
<li><a href="index.html">Playground</a></li>
</ul>
<div class="navbar-end flex items-center gap-2">
<a class="btn btn-sm btn-ghost md:hidden" href="index.html">Playground</a>
<button class="btn btn-sm btn-outline" type="button" id="theme-toggle" hidden>Toggle theme</button>
</div>
</nav>
</header>
<button class="btn lg:hidden fixed bottom-0 right-0 m-4 z-40 shadow-lg" type="button" popovertarget="toc">Contents</button>
<nav id="toc" popover class="offcanvas" aria-label="Table of contents">
<div class="offcanvas-header"><strong>Contents</strong><button class="btn-close" type="button" popovertarget="toc" popovertargetaction="hide" aria-label="Close contents"></button></div>
<div class="offcanvas-body">${tocHtml('list-none p-0 m-0 space-y-2')}</div>
</nav>
<div class="container mx-auto px-4 grid grid-cols-1 lg:grid-cols-4 gap-8">
<aside class="hidden lg:block lg:col-span-1 border-r pr-4">
<nav class="sticky top-0 max-h-screen overflow-y-auto py-8" aria-label="Table of contents">
${tocHtml('list-none p-0 m-0 space-y-2')}
</nav>
</aside>
<main id="main" class="lg:col-span-3 min-w-0 py-8 space-y-8">
<header class="space-y-3">
<h1 class="text-4xl font-bold tracking-tight">Shine CSS reference</h1>
<p class="text-lg text-muted max-w-prose">Every class and data attribute in Shine, with live examples. This page is generated from the CSS source, so it always matches the code. <a class="link underline" href="index.html">Try the playground</a>.</p>
</header>
${sections.join('\n')}
</main>
</div>
<footer class="border-t">
<div class="container mx-auto px-4 py-6 text-sm text-muted flex flex-wrap justify-between gap-2">
<span>Shine CSS. MIT license. Generated from <code>src/</code> by <code>node docs.js</code>.</span>
<a class="link" href="index.html">Playground</a>
</div>
</footer>
<script>
(function () {
  var q = function (s) { return document.querySelector(s); };
  var t = q('#theme-toggle'), h = document.documentElement;
  t.hidden = false;
  t.onclick = function () {
    var dark = getComputedStyle(h).colorScheme.indexOf('dark') > -1;
    h.setAttribute('data-theme', dark ? 'light' : 'dark');
  };
  var box = q('#util-search-box'), s = q('#util-search'), c = q('#util-count');
  var rows = [].slice.call(document.querySelectorAll('.util-table tr[data-c]'));
  box.hidden = false;
  s.oninput = function () {
    var v = s.value.trim().toLowerCase(), n = 0;
    rows.forEach(function (r) { var m = !v || r.dataset.c.indexOf(v) > -1; r.hidden = !m; if (m) n++; });
    document.querySelectorAll('.util-table tr[data-g]').forEach(function (g) { g.hidden = !!v; });
    c.textContent = v ? n + ' of ' + rows.length + ' match' : '';
  };
})();
</script>
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/reference.html'), html);
/* Every class used in the docs must exist in dist/ or in the page's own <style> (run build.js first) */
const classNames = css => [...stripComments(css).matchAll(/\.((?:\\.|[A-Za-z_-])(?:\\.|[\w-])*)/g)].map(m => unesc(m[1]));
const shipped = new Set(['group', 'util-table', ...classNames(read('dist/shine.css')), ...classNames(read('dist/shine-widgets.css'))]);
for (const page of ['docs/index.html', 'docs/reference.html', 'README.md']) {
  const src = read(page).replace(/&quot;/g, '"');
  const known = new Set([...shipped, ...[...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].flatMap(m => classNames(m[1]))]);
  const unknown = new Set([...src.matchAll(/class="([^"$]*)"/g)].flatMap(m => m[1].split(/\s+/)).filter(c => c && !known.has(c)));
  if (unknown.size) { console.error(`${page}: class not in the built CSS: ${[...unknown].join(', ')}`); process.exitCode = 1; }
}
warnings.forEach(w => console.warn('docs: ' + w));
console.log(`docs/reference.html  ${(html.length / 1024).toFixed(1)} KB  (${utilCount} utility rules, ${tokens.length} tokens, ${knobs.size} knobs)`);
