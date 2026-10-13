import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/game/config';
import {
  applyPrestige,
  createInitialState,
  derived,
  droneStateCounts,
  ensureWorld,
  prestigeGain,
  purchase,
  sellAlloy,
  tick,
  upgradeCost,
} from '../src/game/sim';
import type { GameState } from '../src/game/types';

function run(state: GameState, seconds: number, dt = 0.1): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) tick(state, dt);
}

describe('world creation', () => {
  it('starts with one drone and a full asteroid field', () => {
    const state = createInitialState(1234);
    const d = derived(state);
    expect(state.drones).toHaveLength(1);
    expect(state.asteroids.length).toBeGreaterThanOrEqual(d.fieldSize);
    expect(state.resources.ore).toBe(0);
    expect(state.resources.alloy).toBe(0);
  });

  it('is deterministic for a given seed', () => {
    const a = createInitialState(42);
    const b = createInitialState(42);
    expect(a.asteroids.map((r) => r.pos)).toEqual(b.asteroids.map((r) => r.pos));
    expect(a.asteroids.map((r) => r.oreMax)).toEqual(b.asteroids.map((r) => r.oreMax));
  });
});

describe('drone economy', () => {
  it('mines and refines over time', () => {
    const state = createInitialState(7);
    run(state, 300);
    expect(state.stats.oreMined).toBeGreaterThan(0);
    expect(state.stats.alloyProduced).toBeGreaterThan(0);
    expect(state.stats.trips).toBeGreaterThan(0);
  });

  it('completed trips return the fleet to a resting state', () => {
    const state = createInitialState(9);
    run(state, 400);
    const counts = droneStateCounts(state);
    expect(counts.idle + counts.recharging + counts.outbound + counts.mining + counts.inbound).toBe(
      state.drones.length,
    );
  });
});

describe('refinery', () => {
  it('consumes ore at the configured ratio', () => {
    const state = createInitialState(11);
    state.resources.ore = 100;
    run(state, 1);
    // 1.5 ore/s for 1s => 0.375 alloy at 4 ore per alloy (power is not limiting).
    expect(state.resources.alloy).toBeCloseTo(0.375, 4);
  });

  it('throttles on a power shortage', () => {
    const state = createInitialState(13);
    state.upgrades.refinery = 12; // huge refinery demand, no solar
    const d = derived(state);
    expect(d.powerRatio).toBeLessThan(1);
    expect(d.powerRatio).toBeGreaterThan(0);
  });
});

describe('upgrades', () => {
  it('scales cost exponentially', () => {
    const c0 = upgradeCost('droneFleet', 0);
    const c1 = upgradeCost('droneFleet', 1);
    const c5 = upgradeCost('droneFleet', 5);
    expect(c1).toBeGreaterThan(c0);
    expect(c5).toBeGreaterThan(c1);
  });

  it('buys a drone with credits and grows the fleet', () => {
    const state = createInitialState(3);
    state.resources.credits = 1000;
    expect(purchase(state, 'droneFleet')).toBe(true);
    expect(state.resources.credits).toBe(1000 - upgradeCost('droneFleet', 0));
    expect(state.upgrades.droneFleet).toBe(1);
    ensureWorld(state);
    expect(state.drones).toHaveLength(2);
  });

  it('refuses purchases without funds', () => {
    const state = createInitialState(3);
    state.resources.credits = 0;
    expect(purchase(state, 'droneFleet')).toBe(false);
    expect(state.upgrades.droneFleet).toBe(0);
  });

  it('spends alloy on industry upgrades', () => {
    const state = createInitialState(3);
    state.resources.alloy = 100;
    expect(purchase(state, 'cargo')).toBe(true);
    expect(derived(state).capacity).toBeGreaterThan(CONFIG.base.droneCapacity);
  });
});

describe('market', () => {
  it('sells alloy for credits', () => {
    const state = createInitialState(5);
    state.resources.alloy = 10;
    const sold = sellAlloy(state, 25);
    expect(sold).toBe(10);
    expect(state.resources.alloy).toBe(0);
    expect(state.resources.credits).toBeCloseTo(10 * CONFIG.base.alloyPrice, 6);
  });
});

describe('prestige', () => {
  it('pays nothing below the threshold', () => {
    const state = createInitialState(5);
    state.stats.alloyProduced = CONFIG.prestige.minAlloy - 1;
    expect(prestigeGain(state)).toBe(0);
    expect(applyPrestige(state)).toBeNull();
  });

  it('archives data and resets the run', () => {
    const state = createInitialState(5);
    state.stats.alloyProduced = 4000;
    state.resources.data = 3;
    state.upgrades.laser = 4;
    const gain = prestigeGain(state);
    expect(gain).toBeGreaterThan(0);

    const next = applyPrestige(state)!;
    expect(next.resources.data).toBe(3 + gain);
    expect(next.upgrades.laser).toBe(0);
    expect(next.resources.ore).toBe(0);
    expect(next.stats.prestiges).toBe(1);
    expect(next.stats.alloyProduced).toBe(0);
  });
});
