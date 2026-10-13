/**
 * The simulation. One fixed-timestep `tick(state, dt)` mutates plain state.
 * Everything visible in the game world (drones flying, rocks depleting) is also
 * the source of truth for the economy — the visuals are not a lie.
 *
 * Systems, in tick order:
 *   1. rocks    — spin, respawn timers, keep the field at the scanned size
 *   2. drones   — per-drone state machine (idle/outbound/mining/inbound/unloading/recharging)
 *   3. refinery — ore -> alloy, throttled by available power
 *   4. trade    — auto-sell alloy for credits
 */
import { CONFIG, UPGRADE_BY_ID } from './config';
import { mulberry32 } from './rng';
import type { Asteroid, Drone, DroneState, GameState, UpgradeId, Vec2 } from './types';

export const SAVE_VERSION = 2;

const STATION: Vec2 = { x: 0, y: 0 };
const EPS = 1e-9;

/* ------------------------------------------------------------------ */
/* Derived values                                                      */
/* ------------------------------------------------------------------ */

export interface Derived {
  droneCount: number;
  droneSpeed: number;
  capacity: number;
  miningRate: number;
  oreStorage: number;
  refineryRate: number;
  orePerAlloy: number;
  powerGen: number;
  powerUse: number;
  powerRatio: number;
  fieldSize: number;
  richness: number;
  tradeRate: number;
  price: number;
  prodMult: number;
}

/** Recompute all level-derived stats. Cheap enough to call every tick. */
export function derived(state: GameState): Derived {
  const lv = state.upgrades;
  const m = CONFIG.multipliers;
  const b = CONFIG.base;
  const prodMult = 1 + CONFIG.prestige.dataBoost * state.resources.data;

  const droneCount = 1 + lv.droneFleet;
  const droneSpeed = b.droneSpeed * Math.pow(m.thruster, lv.thruster);
  const capacity = b.droneCapacity * Math.pow(m.cargo, lv.cargo);
  const miningRate = b.miningRate * Math.pow(m.laser, lv.laser) * prodMult;
  const oreStorage = b.oreStorage * Math.pow(m.silo, lv.silo);
  const refineryRate = b.refineryRate * Math.pow(m.refinery, lv.refinery) * prodMult;
  const orePerAlloy = Math.max(1, b.orePerAlloy / Math.pow(m.smelting, lv.smelting));
  const powerGen = b.powerGen + m.solar * lv.solar;
  const powerUse = refineryRate * b.refineryPowerPerOre + droneCount * b.dronePowerDemand;
  const powerRatio = Math.max(0, Math.min(1, powerGen / Math.max(0.001, powerUse)));
  const fieldSize = b.fieldSize + m.scannerField * lv.scanner;
  const richness = 1 + m.scannerRichness * lv.scanner;
  const tradeRate = m.tradeRate * lv.trade;
  const price = b.alloyPrice;

  return {
    droneCount,
    droneSpeed,
    capacity,
    miningRate,
    oreStorage,
    refineryRate,
    orePerAlloy,
    powerGen,
    powerUse,
    powerRatio,
    fieldSize,
    richness,
    tradeRate,
    price,
    prodMult,
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pushLog(state: GameState, message: string): void {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  state.log.unshift(`[${hh}:${mm}] ${message}`);
  if (state.log.length > 40) state.log.length = 40;
}

function nextRand(state: GameState): number {
  // Advance the stored seed so the whole run stays reproducible from a save.
  state.rngSeed = (state.rngSeed + 0x9e3779b9) >>> 0;
  return mulberry32(state.rngSeed)();
}

function randomRockPos(state: GameState): Vec2 {
  const angle = nextRand(state) * Math.PI * 2;
  const inner = CONFIG.fieldInnerRadius;
  const outer = CONFIG.worldRadius;
  const r = inner + nextRand(state) * (outer - inner);
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

function rollShape(state: GameState): number[] {
  return Array.from({ length: 9 }, () => 0.72 + nextRand(state) * 0.5);
}

/* ------------------------------------------------------------------ */
/* Rocks                                                               */
/* ------------------------------------------------------------------ */

function spawnAsteroid(state: GameState): Asteroid {
  const d = derived(state);
  const oreMax = CONFIG.base.asteroidOre * d.richness * (0.8 + nextRand(state) * 0.5);
  const asteroid: Asteroid = {
    id: state.nextId++,
    pos: randomRockPos(state),
    radius: 1.7 + nextRand(state) * 1.0,
    richness: d.richness,
    ore: oreMax,
    oreMax,
    rotation: nextRand(state) * Math.PI * 2,
    spin: (nextRand(state) - 0.5) * 0.6,
    respawn: 0,
    shape: rollShape(state),
  };
  state.asteroids.push(asteroid);
  return asteroid;
}

function respawnAsteroid(state: GameState, asteroid: Asteroid): void {
  const d = derived(state);
  asteroid.pos = randomRockPos(state);
  asteroid.richness = d.richness;
  asteroid.oreMax = CONFIG.base.asteroidOre * d.richness * (0.8 + nextRand(state) * 0.5);
  asteroid.ore = asteroid.oreMax;
  asteroid.radius = 1.7 + nextRand(state) * 1.0;
  asteroid.shape = rollShape(state);
  asteroid.rotation = nextRand(state) * Math.PI * 2;
  asteroid.spin = (nextRand(state) - 0.5) * 0.6;
}

/* ------------------------------------------------------------------ */
/* Drones                                                              */
/* ------------------------------------------------------------------ */

function ensureDrones(state: GameState, d: Derived): void {
  while (state.drones.length < d.droneCount) {
    state.drones.push({
      id: state.nextId++,
      state: 'idle',
      pos: { x: 0, y: 0 },
      target: null,
      cargo: 0,
      timer: 0,
      trail: [],
      heading: 0,
    });
  }
  if (state.drones.length > d.droneCount) {
    state.drones.length = d.droneCount;
  }
}

function parkingSpot(state: GameState, drone: Drone): Vec2 {
  const i = state.drones.indexOf(drone);
  const angle = i * 2.39996; // golden angle: spreads drones around the ring
  const r = CONFIG.stationRadius + 1.7;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

function moveToward(drone: Drone, target: Vec2, step: number): number {
  const dx = target.x - drone.pos.x;
  const dy = target.y - drone.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist > EPS) {
    drone.heading = Math.atan2(dy, dx);
    const move = Math.min(step, dist);
    drone.pos.x += (dx / dist) * move;
    drone.pos.y += (dy / dist) * move;
  }
  drone.trail.push({ x: drone.pos.x, y: drone.pos.y });
  if (drone.trail.length > 18) drone.trail.shift();
  return dist;
}

function findAsteroid(state: GameState, id: number | null): Asteroid | null {
  if (id === null) return null;
  for (const a of state.asteroids) if (a.id === id) return a;
  return null;
}

/** Pick the rock with the best ore-to-distance score. */
function pickTarget(state: GameState, drone: Drone): Asteroid | null {
  let best: Asteroid | null = null;
  let bestScore = -Infinity;
  for (const a of state.asteroids) {
    if (a.respawn > 0 || a.ore <= 0.001) continue;
    const score = a.ore / (12 + distance(drone.pos, a.pos));
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

function updateDrone(state: GameState, drone: Drone, d: Derived, dt: number): void {
  switch (drone.state) {
    case 'idle': {
      if (state.resources.ore >= d.oreStorage - EPS) {
        // Silo full: hold position and wait for the refinery to drain it.
        moveToward(drone, parkingSpot(state, drone), d.droneSpeed * dt * 0.35);
        return;
      }
      const target = pickTarget(state, drone);
      if (!target) {
        moveToward(drone, parkingSpot(state, drone), d.droneSpeed * dt * 0.35);
        return;
      }
      drone.target = target.id;
      drone.state = 'outbound';
      return;
    }

    case 'outbound': {
      const rock = findAsteroid(state, drone.target);
      if (!rock || rock.respawn > 0 || rock.ore <= 0) {
        drone.target = null;
        drone.state = 'idle';
        return;
      }
      const dist = moveToward(drone, rock.pos, d.droneSpeed * dt);
      if (dist <= rock.radius + 1.4) drone.state = 'mining';
      return;
    }

    case 'mining': {
      const rock = findAsteroid(state, drone.target);
      if (!rock || rock.respawn > 0) {
        drone.target = null;
        drone.state = 'idle';
        return;
      }
      const space = d.capacity - drone.cargo;
      const take = Math.min(d.miningRate * rock.richness * dt, space, rock.ore);
      if (take > 0) {
        drone.cargo += take;
        rock.ore -= take;
        state.stats.oreMined += take;
      }
      if (rock.ore <= EPS) {
        rock.ore = 0;
        rock.respawn = CONFIG.respawnSeconds;
      }
      if (drone.cargo >= d.capacity - 1e-6 || rock.ore <= EPS) {
        drone.state = 'inbound';
      }
      return;
    }

    case 'inbound': {
      const dist = moveToward(drone, STATION, d.droneSpeed * dt);
      if (dist <= CONFIG.stationRadius + 0.6) drone.state = 'unloading';
      return;
    }

    case 'unloading': {
      const space = d.oreStorage - state.resources.ore;
      const moved = Math.min(drone.cargo, Math.max(0, space));
      if (moved > 0) {
        state.resources.ore += moved;
        drone.cargo -= moved;
      }
      if (drone.cargo <= EPS) {
        drone.cargo = 0;
        state.stats.trips += 1;
        drone.target = null;
        drone.timer = CONFIG.base.rechargeSeconds;
        drone.state = 'recharging';
      }
      // If the silo is full the drone simply waits here with a full hold.
      return;
    }

    case 'recharging': {
      // Low power does not stop mining, but it does slow the turnaround.
      drone.timer -= dt * (0.4 + 0.6 * d.powerRatio);
      if (drone.timer <= 0) {
        drone.timer = 0;
        drone.state = 'idle';
      }
      return;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Refinery & trade                                                    */
/* ------------------------------------------------------------------ */

function runRefinery(state: GameState, d: Derived, dt: number): void {
  if (d.refineryRate <= 0 || d.powerRatio <= 0) return;
  if (state.resources.ore <= 0) return;
  const want = d.refineryRate * d.powerRatio * dt;
  const consumed = Math.min(want, state.resources.ore);
  if (consumed <= 0) return;
  state.resources.ore -= consumed;
  const made = consumed / d.orePerAlloy;
  state.resources.alloy += made;
  state.stats.alloyProduced += made;
}

function runTrade(state: GameState, d: Derived, dt: number): void {
  if (!state.market.autoSell || d.tradeRate <= 0) return;
  if (state.resources.alloy <= 0) return;
  const sold = Math.min(d.tradeRate * dt, state.resources.alloy);
  if (sold <= 0) return;
  state.resources.alloy -= sold;
  state.resources.credits += sold * d.price;
  state.stats.alloySold += sold;
}

/* ------------------------------------------------------------------ */
/* World tick                                                          */
/* ------------------------------------------------------------------ */

export function tick(state: GameState, dt: number): void {
  const step = Math.min(Math.max(dt, 0), 0.25);
  if (step <= 0) return;
  const d = derived(state);

  ensureDrones(state, d);

  for (const rock of state.asteroids) {
    rock.rotation += rock.spin * step;
    if (rock.respawn > 0) {
      rock.respawn -= step;
      if (rock.respawn <= 0) {
        rock.respawn = 0;
        respawnAsteroid(state, rock);
      }
    }
  }
  while (state.asteroids.length < d.fieldSize) spawnAsteroid(state);

  for (const drone of state.drones) updateDrone(state, drone, d, step);

  runRefinery(state, d, step);
  runTrade(state, d, step);

  state.stats.playSeconds += step;
}

/* ------------------------------------------------------------------ */
/* Buying & prestige                                                   */
/* ------------------------------------------------------------------ */

export function upgradeCost(id: UpgradeId, level: number): number {
  const def = UPGRADE_BY_ID[id];
  return Math.ceil(def.baseCost * Math.pow(def.growth, level));
}

export function canPurchase(state: GameState, id: UpgradeId): boolean {
  const def = UPGRADE_BY_ID[id];
  const cost = upgradeCost(id, state.upgrades[id]);
  return def.currency === 'credits'
    ? state.resources.credits >= cost
    : state.resources.alloy >= cost;
}

/** Spend the currency and raise the level. Returns false if unaffordable. */
export function purchase(state: GameState, id: UpgradeId): boolean {
  if (!canPurchase(state, id)) return false;
  const def = UPGRADE_BY_ID[id];
  const cost = upgradeCost(id, state.upgrades[id]);
  if (def.currency === 'credits') state.resources.credits -= cost;
  else state.resources.alloy -= cost;
  state.upgrades[id] += 1;
  const level = state.upgrades[id];
  pushLog(state, `${def.name} -> level ${level}`);
  return true;
}

/** Manual market sale (the auto-trade contract is optional). */
export function sellAlloy(state: GameState, amount: number = CONFIG.base.manualSaleAmount): number {
  const d = derived(state);
  const sold = Math.min(amount, state.resources.alloy);
  if (sold <= 0) return 0;
  state.resources.alloy -= sold;
  state.resources.credits += sold * d.price;
  state.stats.alloySold += sold;
  return sold;
}

export function prestigeGain(state: GameState): number {
  const p = CONFIG.prestige;
  if (state.stats.alloyProduced < p.minAlloy) return 0;
  return Math.max(1, Math.floor(Math.sqrt(state.stats.alloyProduced / p.scale) * p.factor));
}

export function applyPrestige(state: GameState): GameState | null {
  const gain = prestigeGain(state);
  if (gain <= 0) return null;
  const next = createInitialState((state.rngSeed + 1) >>> 0);
  next.resources.data = state.resources.data + gain;
  next.stats.prestiges = state.stats.prestiges + 1;
  next.log = [...state.log];
  pushLog(next, `Charter signed. +${gain} Data archived.`);
  return next;
}

/* ------------------------------------------------------------------ */
/* Creation                                                            */
/* ------------------------------------------------------------------ */

export function emptyUpgrades(): Record<UpgradeId, number> {
  return {
    droneFleet: 0,
    thruster: 0,
    trade: 0,
    scanner: 0,
    cargo: 0,
    laser: 0,
    silo: 0,
    refinery: 0,
    smelting: 0,
    solar: 0,
  };
}

export function createInitialState(seed = (Date.now() >>> 0)): GameState {
  const state: GameState = {
    version: SAVE_VERSION,
    started: Date.now(),
    lastSave: Date.now(),
    resources: { ore: 0, alloy: 0, credits: 0, data: 0 },
    upgrades: emptyUpgrades(),
    drones: [],
    asteroids: [],
    nextId: 1,
    rngSeed: seed >>> 0,
    log: [],
    stats: {
      alloyProduced: 0,
      oreMined: 0,
      alloySold: 0,
      trips: 0,
      prestiges: 0,
      playSeconds: 0,
    },
    settings: { autoSave: true },
    market: { autoSell: true },
  };
  const d = derived(state);
  while (state.asteroids.length < d.fieldSize) spawnAsteroid(state);
  ensureDrones(state, d);
  pushLog(state, 'Station online. Frontier charter granted.');
  return state;
}

/** Top the world up to the scanned field size and the current fleet size. */
export function ensureWorld(state: GameState): void {
  const d = derived(state);
  ensureDrones(state, d);
  while (state.asteroids.length < d.fieldSize) spawnAsteroid(state);
}

/** Counts of drones per state, for the HUD. */
export function droneStateCounts(state: GameState): Record<DroneState, number> {
  const counts: Record<DroneState, number> = {
    idle: 0,
    outbound: 0,
    mining: 0,
    inbound: 0,
    unloading: 0,
    recharging: 0,
  };
  for (const drone of state.drones) counts[drone.state] += 1;
  return counts;
}
