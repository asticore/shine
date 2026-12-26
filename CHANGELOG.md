# Changelog

## Unreleased

### Fixed
- Focus ring and focused field border: at least 3:1 contrast on every dark surface (was 2.5:1 on `bg-surface-2`)
- List group: the focus ring is no longer cut off
- `table-borderless` and `table-bordered` apply to the footer row
- `table-stack`: text next to a link or bold word stays beside its label; `<th scope="row">` fills the row
- `btn-icon` follows `btn-sm` and `btn-lg`
- `btn-caret` works with `data-tooltip`, and a lone caret button has full height
- `aria-disabled` buttons no longer darken when pressed; disabled checkboxes, radios and ranges show the right cursor
- `pagination` styles `<button>` items
- `border-white` and `border-black` follow `border-o-*`
- A `backdrop-saturate-150` inside a blurred element no longer inherits the blur
- `prose` that starts with a heading has no gap above it
- `tabs` follow `--sh-border-width`; `modal-full` has equal margins
- Opening a modal no longer shifts pages that do not scroll (Chrome and Edge 115, Safari 26, Firefox 159)
- `field` next to a taller field no longer stretches its control
- `meter` bars have round ends, like `progress`
- Right-to-left: `divide-x`, `toast-left` and half stars
- Widgets: stepper line is centered on the markers, `skeleton-line` is 1px, a one-day calendar range keeps round corners, a calendar fits its grid, timeline markers lose their stray ring
- Theme builder: the exported CSS includes corner level 0 and shadow level 0
- Reference lists every optional variable, including the widget ones

## v1.1.0

### Fixed
- `hidden` now hides every component and display utility
- `-translate-x-1/2` and `-translate-y-1/2` combine
- `stretched-link` inside `card-body`, `card-title` and other card parts covers the whole card
- Sticky tables: the pinned corner cell stays on top; scrolling tables print in full
- `data-theme="light"` and `"auto"` sections reset fully inside a dark page
- Long modals keep their header and footer in view and open at the top
- Tooltips wrap, and hidden ones no longer widen the page
- Windows high-contrast mode shows switches, progress, ratings and selected items
- Right-to-left layouts for navbar, breadcrumb, menus, dropdowns, select, switch, accordion and prose
- `node build.js` rejects unknown options and module names, and accepts `components/layout`

### Changed
- Contrast: colored text is slightly stronger in both themes (`--sh-brand-text`); error hints, badges and link buttons pass AA in dark mode
- Text fields use 16px on touch screens, so iPhones do not zoom on focus
- Progress, meter, rating and skeleton tracks are darker
- Navigation, table and prose spacing use logical (start/end) properties

### Added
- `max-h-64`, `max-h-96`
- npm exports `shine-css/widgets` and `shine-css/dist/*`; the release attaches the widgets files
- Tests for components, build options and accessibility

### Widgets add-on (`dist/shine-widgets.min.css`, ~3.3 KB gzip, load after `shine.css`)
Kept out of the core so `shine.min.css` stays within its 17.5 KB gzip budget.
- Data table (#14): toolbar, search/filter slots, page bar, empty state, selectable rows, resize handle, comfortable density, sticky header
- Timeline (#15): vertical, horizontal, alternating, icon/image/dot markers
- Stepper (#16): horizontal/vertical, done/current/error, small/large
- Star rating (#17): display (`--sh-rating`) and radio input, half stars, sizes
- Skeleton (#18): text, title, avatar, card placeholders
- Calendar (#19): month grid, today, selected, outside days, event dots, ranges

## v1.0.0

First stable release. One stylesheet, no JavaScript, no build step: about 17 KB gzipped.

### Master knobs
- `data-theme` (light / dark / auto, per section), `data-radius` 0–5, `data-btn-radius`, `data-card-radius`, `data-input-radius`, `data-shadow` 0–5, `data-density`
- Brand tokens `--sh-primary` … `--sh-info`, re-themable on any element; `tone-*` classes recolor any component
- Page rhythm: `--sh-space`, `--sh-center-max`, `--sh-section-gap`

### Components
- Buttons (solid, outline, soft, ghost, link, sizes, icon, block), button groups, split buttons (`btn-caret` + popover menu)
- Cards, forms (input, select, textarea, checkbox, radio, switch, range, file, input groups, floating labels, validation)
- Badges, avatars, avatar groups, dots, indicators, kbd, alerts, toasts
- Modal, off-canvas, dropdowns (details and popover), tooltips — native `dialog` / `popover` / `details`, no JS
- Navbar, breadcrumb, pagination, tabs, list groups, accordion, carousel (scroll-snap)
- Tables: striped, hover, bordered, highlighted rows, sort arrows, sticky header / column, phone stacking
- Progress, meter, stat, prose, skip link
- Layout: stack, cluster, center, section, full-bleed, grid-hairline, eyebrow, fluid display headings, banner, segmented switch
- Frosted glass (`glass`, `modal-blur`)

### Utilities
- Layout, flex/grid, spacing (incl. RTL-aware `ps/pe/ms/me`), sizing, typography, semantic colors + gray scale with opacity modifiers, borders and radius scaled by the radius knob, shadows (incl. `shadow-inner`, `shadow-tone`), backdrop blur, interactivity, background images, floats, container queries (`cq-md:`)
- Variants: `sm: md: lg: xl:`, `hover:`, `focus:`, `group-hover:`, `print:`

### Quality
- Cascade layers: utilities beat components, your CSS beats Shine, no `!important`
- AA contrast for brand text in light and dark themes, reduced-motion and reduced-transparency support, print styles
- Cross-browser smoke tests (Chromium, Firefox, WebKit) in CI

### Docs
- Theme builder, class playground with 16 section templates, component gallery
- Generated class reference
