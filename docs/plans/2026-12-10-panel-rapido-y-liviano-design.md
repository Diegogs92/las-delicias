# Faster and lighter internal panel

Date: 2026-12-10. Status: approved by the owner. Extends `2026-12-05-pulido-ux-panel-design.md`.

## Problem

The owner reports the panel feels slow and heavy, both in real speed and visually. Work starts with Sanguchitos (`/pedidos`).

Findings on `/pedidos`:

- It loads every order ever made, with client, sandwiches and employees joined.
- It repeats that full query every 7 seconds, on top of the existing realtime subscription.
- It renders every order at once (no pagination), inside a ~2,300-line component.
- Supabase returns at most 1,000 rows, so older orders are already silently dropped.

## Part A: performance (`/pedidos`)

**Initial load**

- Orders with `fecha_retiro` from 30 days ago onward, future included.
- Orders not delivered and not cancelled, from any date, so nothing pending ever disappears.
- A "Ver anteriores" button loads 30 more days back each time.

**Search**

- First searches the loaded orders (instant).
- With no local match, offers "Buscar en todo el historial", which queries the server by name, phone or code.

**Updates**

- Remove the 7-second polling.
- Realtime stays as the main channel and patches only the changed order instead of reloading the list.
- A 60-second fallback refresh runs only while the tab is visible.

**Rendering**

- Show 50 orders and add more on reaching the end.
- Each order card becomes its own memoized component.

**Date filters** keep working; a range older than what is loaded is fetched from the server.

**Tests:** period query building, merging a realtime change into the list, local search. Before/after measurement of load time and rows fetched.

## Part B: visual lightness

On top of the approved base (Allo, radii, 40px forms, button hover, animated modals):

- Fewer borders: cards separate from the background with a very soft shadow and a slightly lighter surface.
- More whitespace between blocks; less cramped rows.
- Warm, very light background (near-white cream) instead of grey.
- Each order highlights client, delivery time and amount pending; everything else in soft grey.
- Kitchen and payment states as pastel badges with dark text.
- Skeletons shaped like the cards while loading.
- Optimistic updates for "Listo" / "Entregado": the card changes immediately, saves in the background, and reverts with a notice on failure.
- Motion of 150–200 ms, disabled under `prefers-reduced-motion`.

## Execution

`/pedidos` first. Other screens follow after the owner approves it. Work happens on branch `rediseño27`; nothing is pushed or merged without approval.
