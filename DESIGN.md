# Virtue staff client — design system

The rules every screen follows. The owner chose the look on the design canvas on 2026-12-09
(012 research R-811); the canvas is the visual reference, this file is the rule. Tokens live in
`src/index.css`; use them by name (`bg-pine`, `text-muted-ink`), never as raw hex in a component.

A calm operational tool, light theme only. No gradients, glows, decorative badges, marketing taglines
or greetings: every word on a screen does a job.

## Colour — "pino y menta"

One accent family. Ratios are WCAG contrast, measured.

| Token | Hex | Use | Pair and ratio |
|---|---|---|---|
| `pine` | `#1E5B4B` | side bar, primary button, links, focus ring on light | white on it 7.9:1; on white 7.9:1; on ground 7.2:1 |
| `pine-hover` | `#174A3D` | hover and pressed of pine | white on it 10.1:1 |
| `mint` | `#5BD49E` | a mark on pine only: active entry, logo, avatar, focus ring on pine | on pine 4.3:1. **Never text on white** (1.8:1) |
| `mint-light` | `#A7E9C9` | the mark's second leaf on pine | — |
| `on-pine` | `#C3DBD1` | secondary text on pine | on pine 5.4:1 |
| `progress` | `#34B27D` | progress bars, the mark's second leaf on light | graphic only: 2.7:1 on white, never text, never a focus ring |
| `ground` | `#F1F5F2` | page background | — |
| `surface` | `#FFFFFF` | cards, tables, forms | — |
| `ink` | `#0E1C17` | text | 17.5:1 on surface, 15.9:1 on ground |
| `muted-ink` | `#53655C` | secondary text, labels | 6.2:1 on surface, 5.6:1 on ground, 5.9:1 on table head |
| `line` / `line-strong` | `#D9E5DE` / `#C2D2C9` | borders / input borders | dividers, not information |
| `table-head` | `#F6F9F7` | table header row | — |
| `tint` / `tint-ink` | `#DDF3E8` / `#17493C` | positive state (active, paid) | 8.8:1 |
| `warning` / `warning-ink` | `#FCEFD6` / `#7A4B05` | ending soon, pending | 6.5:1 |
| `refusal` / `refusal-ink` | `#FBE7E6` / `#9B2119` | refusals, overdue, errors | 6.7:1; refusal-ink on white 8.0:1 |

- Every text pair is 4.5:1 or more.
- A state never relies on colour alone: it carries a word, an icon, or both.
- **Focus ring**: 2 px `pine` outline, 2 px offset, on light grounds. Inside `.on-pine` (the side bar,
  the sign-in panel) it is `mint`. The canvas drew it in `progress`, which is 2.7:1 on white, under the
  3:1 a focus indicator needs (WCAG 1.4.11), so pine replaces it.

## Type

Schibsted Grotesk (variable, self-hosted from `@fontsource-variable/schibsted-grotesk`, OFL; the CSP
allows `'self'` only). Weights 400 / 500 / 600 / 700.

| Class | Size | Use |
|---|---|---|
| `text-xs` | 13 px | captions, chips, table meta |
| `text-sm` | 14 px | table cells, secondary text |
| `text-base` | 15 px | body, form controls (root size) |
| `text-lg` | 17 px | card titles |
| `text-xl` | 20 px | section headings |
| `text-2xl` / `text-3xl` | 26 / 32 px | page titles, dashboard figures |

Headings 600 with -0.02em tracking. Money and every column of figures use `figures` (tabular
numerals) and align right.

## Shape and space

- 4 px grid: Tailwind's spacing scale as is.
- Radius: 8 px controls (`rounded-md`), 12 px cards (`rounded-xl`), 999 px status chips
  (`rounded-chip`).
- **Controls are 44 px high** (`h-control`), the touch target on every device; icon-only buttons
  44 × 44 with an accessible name.
- Page container 1360 px (`max-w-page`), side bar 248 px (`w-sidebar`).
- Cards: 1 px `line` border, no shadow. The only shadow is `shadow-menu`, on floating menus, tinted
  pine.

## Icons

Phosphor (`@phosphor-icons/react`), regular weight everywhere, 20 px in controls. Never emoji. An
icon next to a word is `aria-hidden`; an icon alone carries `aria-label` on its button.

## Brand

`src/components/brand/Logo.tsx`: the mark is two leaves forming a V — pine and progress on light,
mint and mint-light on pine, white and mint inside a primary button. Wordmark "virtue", lower case,
700. The gym's name and logo (initials until file storage, 012 FR-040) identify the gym after
sign-in; the Virtue mark identifies the product. `public/favicon.svg` is the app icon.

## States

| State | Pattern |
|---|---|
| Loading a screen | skeleton rows (`.skeleton`, slow shimmer), not a spinner |
| Working (a button, a search) | the mark with `loading` at 18–20 px beside the word ("Guardando", "Buscando clientes") |
| First load | the loading mark, larger, centred |
| Empty | a small drawing of sprouts swaying (`.sprout`), one sentence, one action |
| Unavailable | the part says it is unavailable and to try again; never a 0, never an empty list (SC-007) |
| Refused | plain language: beside the field it concerns, or at the top of the form |
| Unexpected error | what happened, and the reference (`correlationId`) to quote to support |

Status chips: `rounded-chip`, `text-xs`, 500, a tint background with its ink and a word.

## Tables and lists

- Table at 768 px and up: `table-head` header row, `text-xs` 500 `muted-ink` labels, 1 px `line`
  between rows, none after the last; figures right-aligned with `figures`.
- Under 768 px the same data becomes a list of cards: the main field as the title, two or three lines
  of detail, the row action as the whole card's link.
- Lists page by cursor with "Cargar más"; nothing loads a whole collection.

## Forms

- Label above the control, always visible; a required field says "obligatorio" in its label, not by
  colour or an asterisk alone.
- Controls 44 px, 1 px `line-strong` border, 8 px radius, `surface` ground.
- A refusal naming a field shows under it in `refusal-ink` with an icon, and the control gets
  `aria-invalid` and `aria-describedby` pointing at the message.
- One primary action per form, at its end; destructive actions ask once more in a dialog.

## Motion

- Interface transitions 150–250 ms, `var(--ease-out-quint)` (`cubic-bezier(0.23, 1, 0.32, 1)`),
  transform and opacity only; `scale(0.97)` on press. Nothing animates on keyboard actions.
- The loader: leaves open and close, 1.4 s, `var(--ease-sway)`. Sprouts sway over 5.2 s. Skeletons
  shimmer over 1.6 s.
- Sign-in screens carry a pine panel with the mark once, still, larger than the panel and cut by its edges;
  hidden below 900 px. Never a pattern of small marks.
- `prefers-reduced-motion: reduce` stops every animation and transition.
- CSS only: no animation library.

## Navigation

A pine side bar (`.on-pine`), 248 px: gym name and logo, working branch, client search; three groups
(Inicio, Clientes, Membresías, Cobros, Pagos · Análisis: Reportes, Exportaciones · Gimnasio: Catálogo,
Sedes, Personal, Roles, Ajustes), each entry only with its permission and an empty group hidden; the
account menu at its foot. The active entry has a mint mark. Under 768 px: a top bar with search and a
menu button opening the same list.

## Print

- Only the receipt prints (`/pagos/:id/recibo`): an 80 mm ticket (012 Clarification Q5) — 72 mm
  printable width, `@page { size: 80mm auto; margin: 4mm }`, 13–14 px type, black on white, no
  navigation, no colour carrying meaning. On letter paper it prints as a narrow column.
- Every other screen hides the side bar and buttons when printed.

## Accessibility

WCAG 2.2 AA (012 FR-082): the contrast table above, 44 px targets, visible focus, every story usable
by keyboard alone, zoom to 200 % without loss, Spanish (`lang="es"`), and axe clean on every route
(SC-008).
