# Mining Drones: New Frontier

A from-scratch sci-fi idle/incremental game. You run a lone station on the edge of a
frontier asteroid field, commission autonomous drones, refine ore into alloy, sell it to
passing haulers, and eventually sign a **Frontier Charter** to bank permanent Data.

> Built in the spirit of `mining-drones-idle` (orbital factory, autonomous drone state
> machine, ore→alloy refining, power balancing, exponential upgrades, offline progress,
> prestige) — but written from scratch: no ECS library, no 3D engine, no state manager.
> The simulation is my own fixed-timestep loop; the world is drawn on a 2D canvas.

![Screenshot](docs/screenshot.png)

## The loop

1. **Drones fly.** Each drone runs a small state machine — idle → outbound → mining →
   returning → unloading → recharging — and picks the best ore-per-distance rock.
2. **Ore becomes alloy.** The refinery drains the ore silo continuously, throttled by
   available power.
3. **Alloy becomes credits.** Sell manually at the market or buy a Trade Contract to
   auto-sell to passing haulers.
4. **Spend.** Credits buy fleet and contracts (more drones, faster thrusters, scanners,
   trade). Alloy buys industry (cargo, lasers, silo, refinery, smelting, solar).
5. **Balance power.** Every refinery and every drone draws power. Overbuild and the grid
   browns out — refining and drone turnarounds slow down.
6. **Prestige.** Archive a run as Data for a permanent production multiplier.

## Controls

| Action | Where |
| --- | --- |
| Buy upgrades | **Upgrades** tab |
| Sell alloy | Market bar, or enable **Auto** |
| Stats, save, reset | **Station** tab |
| Prestige | **Charters** tab |

Progress autosaves to `localStorage` every 5 seconds; closing the tab simulates up to 8
hours of catch-up when you return.

## Getting started

```bash
pnpm install
pnpm dev        # http://localhost:5173
```

```bash
pnpm test       # simulation unit tests (vitest)
pnpm typecheck  # tsc --noEmit
pnpm build      # typecheck + production build into dist/
pnpm preview    # serve the production build
```

## Project layout

```
src/
  game/
    config.ts   balance knobs + upgrade catalogue (single source of truth)
    types.ts    plain, JSON-serialisable data model
    sim.ts      fixed-timestep tick: rocks, drones, refinery, trade, prestige
    game.ts     Game object: RAF loop, offline catch-up, React snapshot, actions
    save.ts     defensive localStorage load/save
    rng.ts      mulberry32 (deterministic asteroid fields)
    format.ts   idle-game number/duration formatting
  render/
    field.ts    canvas renderer (asteroid field, station, drones, particles)
  ui/
    App.tsx, Hud.tsx, UpgradesPanel.tsx, StatsPanel.tsx, PrestigePanel.tsx,
    FieldCanvas.tsx, useGame.ts
tests/
  sim.test.ts   economy, refinery, upgrades, market, prestige
```

Design notes and the numbers behind the balance live in [`docs/DESIGN.md`](docs/DESIGN.md).

## Tech

React 19 · TypeScript · Vite · Vitest. That's the whole dependency list — the simulation,
renderer and state bridge are hand-rolled, which keeps the bundle small and the game
easy to reason about.

## License

MIT — see [LICENSE.md](LICENSE.md).
