/**
 * localStorage persistence. Saves are plain JSON; loads are defensive because
 * a save can be hand-edited or produced by an older build.
 */
import { CONFIG, UPGRADES } from './config';
import { SAVE_VERSION, createInitialState, derived, emptyUpgrades, ensureWorld } from './sim';
import type { Asteroid, Drone, DroneState, GameState, UpgradeId, Vec2 } from './types';

const KEY = 'mining-drones-new-frontier:save:v1';

const DRONE_STATES: DroneState[] = [
  'idle',
  'outbound',
  'mining',
  'inbound',
  'unloading',
  'recharging',
];

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function num(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (!isFiniteNumber(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function vec(v: unknown, fallback: Vec2): Vec2 {
  if (v && typeof v === 'object' && isFiniteNumber((v as Vec2).x) && isFiniteNumber((v as Vec2).y)) {
    return { x: (v as Vec2).x, y: (v as Vec2).y };
  }
  return fallback;
}

function sanitizeDrones(raw: unknown, state: GameState): Drone[] {
  if (!Array.isArray(raw)) return [];
  const drones: Drone[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Partial<Drone>;
    const stateName = DRONE_STATES.includes(d.state as DroneState) ? (d.state as DroneState) : 'idle';
    drones.push({
      id: num(d.id, state.nextId++, 0),
      state: stateName,
      pos: vec(d.pos, { x: 0, y: 0 }),
      target: isFiniteNumber(d.target) ? d.target : null,
      cargo: num(d.cargo, 0, 0),
      timer: num(d.timer, 0, 0),
      trail: Array.isArray(d.trail) ? d.trail.map((p) => vec(p, { x: 0, y: 0 })).slice(-18) : [],
      heading: num(d.heading, 0),
    });
  }
  return drones;
}

function sanitizeAsteroids(raw: unknown): Asteroid[] {
  if (!Array.isArray(raw)) return [];
  const rocks: Asteroid[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Partial<Asteroid>;
    const oreMax = num(a.oreMax, CONFIG.base.asteroidOre, 0.001);
    rocks.push({
      id: num(a.id, 0, 0),
      pos: vec(a.pos, { x: 0, y: 0 }),
      radius: num(a.radius, 2, 0.5, 20),
      richness: num(a.richness, 1, 0.1, 100),
      ore: num(a.ore, oreMax, 0, oreMax * 10),
      oreMax,
      rotation: num(a.rotation, 0),
      spin: num(a.spin, 0, -3, 3),
      respawn: num(a.respawn, 0, 0),
      shape: Array.isArray(a.shape) && a.shape.length >= 3
        ? a.shape.map((n) => num(n, 1, 0.2, 2)).slice(0, 12)
        : Array.from({ length: 9 }, () => 1),
    });
  }
  return rocks;
}

/** Coerce arbitrary parsed JSON into a valid GameState, filling gaps. */
export function sanitizeState(parsed: Partial<GameState>): GameState {
  const seed = isFiniteNumber(parsed.rngSeed) ? parsed.rngSeed : Date.now() >>> 0;
  const state = createInitialState(seed);

  state.version = SAVE_VERSION;
  state.started = num(parsed.started, Date.now());
  state.lastSave = num(parsed.lastSave, Date.now());
  state.nextId = num(parsed.nextId, 1, 1);

  const res = (parsed.resources ?? {}) as Partial<GameState['resources']>;
  state.resources = {
    ore: num(res.ore, 0, 0),
    alloy: num(res.alloy, 0, 0),
    credits: num(res.credits, 0, 0),
    data: num(res.data, 0, 0),
  };

  const upgrades = emptyUpgrades();
  const rawUpgrades = (parsed.upgrades ?? {}) as Record<string, unknown>;
  for (const def of UPGRADES) {
    upgrades[def.id as UpgradeId] = Math.floor(num(rawUpgrades[def.id], 0, 0, 1e6));
  }
  state.upgrades = upgrades;

  const st = (parsed.stats ?? {}) as Partial<GameState['stats']>;
  state.stats = {
    alloyProduced: num(st.alloyProduced, 0, 0),
    oreMined: num(st.oreMined, 0, 0),
    alloySold: num(st.alloySold, 0, 0),
    trips: num(st.trips, 0, 0),
    prestiges: num(st.prestiges, 0, 0),
    playSeconds: num(st.playSeconds, 0, 0),
  };

  if (Array.isArray(parsed.log)) {
    state.log = parsed.log.filter((l): l is string => typeof l === 'string').slice(0, 40);
  }

  state.settings = { autoSave: parsed.settings?.autoSave !== false };
  state.market = { autoSell: parsed.market?.autoSell !== false };

  const drones = sanitizeDrones(parsed.drones, state);
  state.drones = drones;

  const rocks = sanitizeAsteroids(parsed.asteroids);
  state.asteroids = rocks;

  // Repair the world if the save was thin or damaged: top up the field and
  // clamp the fleet to the commissioned count.
  const d = derived(state);
  if (state.asteroids.length === 0) {
    state.asteroids = createInitialState(seed).asteroids;
  }
  while (state.drones.length > d.droneCount) state.drones.pop();
  ensureWorld(state);

  return state;
}

export function hasSave(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function loadState(): GameState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return sanitizeState(JSON.parse(raw) as Partial<GameState>);
  } catch {
    return null;
  }
}

export function saveState(state: GameState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload: GameState = { ...state, lastSave: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* storage full or unavailable — ignore, the sim keeps running */
  }
}

export function clearSave(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
