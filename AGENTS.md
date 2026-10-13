# AGENTS.md — Mining Drones: New Frontier

Idle/incremental game. React 19 + TypeScript + Vite. No ECS library, no 3D engine, no
state manager — the sim, renderer and state bridge are hand-rolled on purpose.

## Ground rules

- **`src/game/sim.ts` owns the model.** All economy changes go there, as pure mutations of
  plain state. Never compute game numbers in React components or in the renderer.
- **`src/game/config.ts` owns balance.** Tune numbers there, not inline in systems.
- **The renderer is read-only.** `src/render/field.ts` must never mutate state.
- **Fixed timestep.** Sim advances in `CONFIG.tickSeconds` steps; never make a system
  frame-rate dependent.
- **Deterministic.** Randomness comes from the seeded `rngSeed` in state; do not call
  `Math.random()` in sim code (the renderer may, for particles).
- **Saves are plain JSON and must stay backwards-tolerant.** Extend `sanitizeState` in
  `src/game/save.ts` when the shape changes.

## Workflow

```bash
pnpm install
pnpm dev         # dev server
pnpm test        # vitest — add a test for every economy change
pnpm typecheck   # tsc --noEmit
pnpm build       # typecheck + build
```

## Adding an upgrade

1. Add the id to `UpgradeId` in `src/game/types.ts`.
2. Add the level to `emptyUpgrades()` in `sim.ts`.
3. Add the definition to `UPGRADES` in `config.ts`.
4. Apply its effect in `derived()` in `sim.ts`.
5. Add a label in `Game.effectLabel()` in `game.ts`.
6. Add a test in `tests/sim.test.ts`.

Keep files focused and reasonably small; prefer a new module over growing an existing one
past a few hundred lines.
