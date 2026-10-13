# Design — Mining Drones: New Frontier

## Premise

You are the last operator on a frontier station at the edge of a charted asteroid belt.
There is no supply line: everything you build comes out of the rocks. You commission
drones, they fly, they mine, you refine and sell, and you reinvest. When the station has
paid for itself many times over you archive the run as **Data** and start the next
frontier with a permanent edge.

Tone: calm, industrial, a little lonely. No fail state — the only pressure is your own
throughput and the power budget.

## Why it is "in the spirit of" the original

| Original pillar | Here |
| --- | --- |
| Autonomous drones with a state machine | Same six states, driven by distance/speed, cargo and rock richness |
| Throughput = mining rate × travel × refinery × storage | Same four levers, all individually upgradable |
| 3D readability of the field | A 2D canvas field: parallax starfield, orbiting rocks, engine trails, mining beams, unload sparks |
| Deterministic, frame-rate-independent sim | Fixed 100 ms ticks, seeded RNG, reproducible from a save |
| Exponential costs, soft gates | `base × growth^level`, gated by two currencies |
| Offline catch-up | Coarse 0.5 s steps, clamped to 8 h |
| Prestige | Frontier Charters → Data → permanent production multiplier |

What is deliberately different: no ECS library, no Three.js, no Zustand. The world is
plain JSON data mutated by one `tick()` function, which makes it trivially testable and
serialisable.

## Simulation model

State (`src/game/types.ts`) is entirely JSON-serialisable:

- `resources`: ore, alloy, credits, data
- `upgrades`: a level per upgrade id
- `drones[]`: position, state, target rock, cargo, recharge timer, trail
- `asteroids[]`: position, radius, richness, remaining ore, respawn timer, silhouette
- `stats`: lifetime counters (ore mined, alloy produced/sold, trips, prestiges, play time)

Every tick (`src/game/sim.ts`), in order:

1. **Rocks** — spin, tick respawn timers, top the field up to the scanned size.
2. **Drones** — per-drone state machine:
   - `idle` → picks the rock maximising `ore / (12 + distance)`; parks if the silo is full.
   - `outbound` → flies to the rock; switches to `mining` at contact.
   - `mining` → `miningRate × richness × dt`, clamped by cargo space and remaining ore.
     Depleted rocks start a 12 s respawn.
   - `inbound` → returns to the station.
   - `unloading` → moves cargo into the silo; waits if the silo is full (visible backlog).
   - `recharging` → turnaround scaled by available power.
3. **Refinery** — consumes `refineryRate × powerRatio` ore/s, produces `1 / orePerAlloy`.
4. **Trade** — auto-sells up to `tradeRate` alloy/s at the market price.

`powerRatio = clamp(powerGen / powerUse, 0, 1)` where `powerUse` is the *nominal* draw of
the refinery plus every drone. Mining is never throttled; the refinery and drone
turnaround are. That is the strategic hook: scaling industry without scaling power slows
you down.

## Balance (v0.1)

Base values (`src/game/config.ts`):

| Stat | Base | Growth per level |
| --- | --- | --- |
| Drone speed | 10 u/s | ×1.12 (Ion Thrusters) |
| Cargo | 10 ore | ×1.15 (Cargo Pods) |
| Mining rate | 1.8 ore/s | ×1.15 (Mining Lasers) |
| Ore storage | 80 | ×1.6 (Ore Silo) |
| Refinery | 1.5 ore/s | ×1.25 (Refinery Bay) |
| Ore per alloy | 4 | ÷1.1 (Smelting Tech) |
| Power | 3 (+2.5/solar) | — (Solar Array) |
| Field | 10 rocks, ×1.00 ore | +3 rocks, +0.35 richness (Deep-Scan) |
| Market | 3 credits/alloy | +0.4 alloy/s auto (Trade Contract) |

Costs are `ceil(base × growth^level)`; fleet/contracts cost credits, industry costs alloy,
so selling alloy is a real decision rather than a formality.

Early game: one drone delivers ~0.6 ore/s, the refinery converts it at 4:1 → ~0.15 alloy/s
→ a first drone (~25 credits) lands within the first minute or two.

## Prestige

- Threshold: 1 000 lifetime alloy.
- Payout: `floor(sqrt(alloyProduced / 1000) × 5)` Data.
- Each Data: **+3 %** to mining and refining (and therefore credit income), applied as
  `prodMult = 1 + 0.03 × data`.
- Signing a charter resets resources, upgrades, drones and rocks — Data and the charter
  count persist.

## Offline progress

On load, `Date.now() - lastSave` is simulated in 0.5 s coarse steps, clamped to 8 hours
and step-capped. The net gain is reported in a "welcome back" banner rather than silently
added.

## Extension ideas

- Haulers / multi-station logistics between fields.
- Refinery input queues and alloy grades (light/heavy alloy → different markets).
- Random events: ore surges, pirate tolls, derelict wrecks with one-shot loot.
- Automation scripts as a late-game prestige sink.
- Per-drone specialisation (surveyor, hauler, deep-core borer).
