/**
 * Core data model. Deliberately plain data: everything here is JSON-serialisable
 * so the whole game state can be dropped into localStorage as-is.
 */

export type Currency = 'credits' | 'alloy';

export type UpgradeId =
  | 'droneFleet'
  | 'thruster'
  | 'trade'
  | 'scanner'
  | 'cargo'
  | 'laser'
  | 'silo'
  | 'refinery'
  | 'smelting'
  | 'solar';

export type UpgradeCategory = 'fleet' | 'industry';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  blurb: string;
  currency: Currency;
  baseCost: number;
  growth: number;
  category: UpgradeCategory;
}

export interface Vec2 {
  x: number;
  y: number;
}

/** Drone flight states. The whole economy is driven by these transitions. */
export type DroneState =
  | 'idle'
  | 'outbound'
  | 'mining'
  | 'inbound'
  | 'unloading'
  | 'recharging';

export interface Drone {
  id: number;
  state: DroneState;
  pos: Vec2;
  /** asteroid id currently targeted, or null */
  target: number | null;
  cargo: number;
  /** countdown used by recharging */
  timer: number;
  /** recent positions, newest last — used for the engine trail */
  trail: Vec2[];
  heading: number;
}

export interface Asteroid {
  id: number;
  pos: Vec2;
  radius: number;
  /** multiplier applied to a drone's mining rate on this rock */
  richness: number;
  ore: number;
  oreMax: number;
  rotation: number;
  spin: number;
  /** > 0 while the rock is depleted and waiting to respawn */
  respawn: number;
  /** per-vertex radius multipliers for the low-poly rock silhouette */
  shape: number[];
}

export interface GameStats {
  alloyProduced: number;
  oreMined: number;
  alloySold: number;
  trips: number;
  prestiges: number;
  playSeconds: number;
}

export interface GameState {
  version: number;
  started: number;
  lastSave: number;
  resources: { ore: number; alloy: number; credits: number; data: number };
  upgrades: Record<UpgradeId, number>;
  drones: Drone[];
  asteroids: Asteroid[];
  nextId: number;
  rngSeed: number;
  log: string[];
  stats: GameStats;
  settings: { autoSave: boolean };
  market: { autoSell: boolean };
}

/* ------------------------------------------------------------------ */
/* View-model types consumed by the React UI                           */
/* ------------------------------------------------------------------ */

export interface UpgradeRow {
  id: UpgradeId;
  name: string;
  blurb: string;
  category: UpgradeCategory;
  level: number;
  cost: number;
  currency: Currency;
  affordable: boolean;
  effect: string;
}

export interface UiSnapshot {
  resources: { ore: number; alloy: number; credits: number; data: number };
  oreStorage: number;
  rates: { ore: number; alloy: number; credits: number };
  power: { gen: number; use: number; ratio: number };
  drones: { count: number; byState: Record<DroneState, number> };
  upgrades: UpgradeRow[];
  price: number;
  tradeRate: number;
  autoSell: boolean;
  autoSave: boolean;
  stats: GameStats;
  log: string[];
  prestige: { gain: number; ready: boolean; data: number; boost: number; threshold: number };
  offline: { seconds: number; ore: number; alloy: number; credits: number } | null;
}
