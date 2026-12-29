What this page answers: Which visual tokens and layout rules define the Countertrace interface?
It documents the light-first palette, type scale, spacing, responsive behavior, and optional dark theme.

# Countertrace design system

The site defaults to the light theme regardless of operating-system preference. The header toggle selects and remembers the optional dark theme. The only action accent is IBM-style blue; status colors appear on paired labels/icons, and verdicts use a white surface with a colored left rule.

## Tokens

| Role | Value |
|---|---|
| Page | `#F4F6F8` |
| Surface | `#FFFFFF` |
| Subtle layer | `#F0F3F7` |
| Border | `#DDE1E6` |
| Primary text | `#161616` |
| Secondary text | `#4D5358` |
| Accent, focus | `#0F62FE` |
| Accent hover / pressed | `#0353E9` / `#002D9C` |
| Blocked/error | `#DA1E28` on `#FFF1F1` |
| Verified/success | `#198038` on `#DEFBE6` |
| Abstain/warning | `#8E6A00` on `#FFF8E1` |
| Information | `#0043CE` on `#EDF5FF` |

The CSS variables are defined at the end of `browser/style.css` so the presentation tokens also override earlier legacy declarations. Dark mode is selected only by `html[data-theme="dark"]`; there is no automatic `prefers-color-scheme` switch. Foreground/background combinations are checked from computed styles in `browser/wave29-layout-test.mjs`.

## Type and layout

System sans stack: `"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`; SQL uses the existing monospace stack. Body is 16 px, supporting text 14 px, lead 18 px, card title 20 px, section title 28 px, and hero 44 px at 1.15 line height. Weights are 400 and 600. Results use tabular figures. Text measure targets 60–75 characters.

Spacing follows an 8 px grid, corners are 8 px (4 px for chips), the shared centered content width is 1200 px with equal 24 px gutters, and section padding is 64 px desktop / 40 px mobile. Cards use a one-pixel border and one subtle shadow. Focus is a 2 px blue outline with 2 px offset.

The header, navigation, page, and footer share the same container edges. Cards use equal-column grids; evidence tools use three equal columns on desktop and stack on mobile. At widths below 768 px the navigation scrolls as a single row and content cards stack. Buttons retain a 44 px minimum target.
