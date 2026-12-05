# UX/UI polish for the internal panel

Date: 2026-12-05. Status: approved by the owner.

## Scope

All internal (staff) screens. Out of scope: the public online store (`/tienda-virtual`, `/tienda-virtual/sanguchitos`), which keeps its own styles under `.tienda`.

No changes to business logic, data or flows. Only appearance and ease of use.

## Approach

From the system outward: first the base shared by every screen, then one pass per priority screen.

## Part 1: base

- **Font:** Allo replaces Inter across the panel, loaded once from the root layout with `next/font`, reusing `public/fonts/allo/`. Numbers keep `tabular-nums`.
- **Radii:** a single scale. Remove the duplicated definition in `app/globals.css` (`0.5rem` overridden later by 5–6px).

  | Element | Radius |
  |---|---|
  | Inputs, selects | 10px |
  | Cards | 14px |
  | Modals | 20px |
  | Buttons | pill (unchanged) |

- **Forms:** 40px height, slightly sunken background, soft border, brand-orange focus ring, error message below the field.
- **Buttons:** current color semantics kept (green to confirm, brand orange, red to delete). Add hover lift, press scale and a loading state with spinner.
- **Modals:** fade plus slight scale in (~200ms), dark backdrop with light blur, Esc closes, bottom sheet on mobile. Applied through the existing `ModalStyleNormalizer` so it also reaches hand-written modals.
- **Motion:** opacity and transform only, short, disabled under `prefers-reduced-motion`.

## Part 2: priority screens

1. **Sanguchitos (`/pedidos`):** readable order list, kitchen and payment status as colored badges, frequent actions one tap away in a fixed place, clearer new-order form with the total always visible, Cobros tab in the same style.
2. **Cocina:** readable from a tablet at a distance, large "En preparación" / "Listo" buttons, smooth transition when an order changes column.
3. **Stock:** more visible low-stock alerts, simpler movement forms, tables with sticky header and row hover.
4. **Reventa:** customers with debt highlighted, fewer steps to load the daily order and register payments, totals always visible.

## Execution

1. Base in one change (font, tokens, `components/ui/`, normalizers), checked with real before/after screenshots across the system.
2. One commit per priority screen, so the owner can review and stop at any point.
3. TypeScript, tests and lint on every step. Nothing is pushed without the owner's approval.

## Risks

Heavily hand-written modals or forms may look off with the new base styles. The before/after screenshots are meant to catch them.
