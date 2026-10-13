/**
 * Balance knobs, all in one place. Tweak here, never in the systems.
 */
import type { UpgradeDef } from './types';

export const CONFIG = {
  /** fixed simulation step, seconds */
  tickSeconds: 0.1,
  /** how often the UI snapshots state for React, seconds */
  uiIntervalSeconds: 0.2,
  /** autosave cadence, seconds of wall time */
  autosaveSeconds: 5,
  /** offline catch-up is clamped to this many seconds */
  offlineCapSeconds: 8 * 3600,
  /** coarse dt used for the offline catch-up sweep */
  offlineStepSeconds: 0.5,
  /** world geometry (world units) */
  worldRadius: 72,
  fieldInnerRadius: 22,
  stationRadius: 3.2,
  respawnSeconds: 12,

  base: {
    droneSpeed: 10,
    droneCapacity: 10,
    miningRate: 1.8,
    rechargeSeconds: 3.5,
    oreStorage: 80,
    refineryRate: 1.5,
    orePerAlloy: 4,
    powerGen: 3,
    dronePowerDemand: 0.5,
    refineryPowerPerOre: 1.3,
    alloyPrice: 3,
    asteroidOre: 55,
    fieldSize: 10,
    /** alloy per manual market sale click */
    manualSaleAmount: 25,
  },

  prestige: {
    /** lifetime alloy needed before a charter can be signed */
    minAlloy: 1000,
    /** normaliser for the data payout curve */
    scale: 1000,
    factor: 5,
    /** production multiplier granted per archived Data */
    dataBoost: 0.03,
  },

  multipliers: {
    /** drone speed per thruster level */
    thruster: 1.12,
    /** cargo capacity per cargo level */
    cargo: 1.15,
    /** mining rate per laser level */
    laser: 1.15,
    /** ore storage per silo level */
    silo: 1.6,
    /** refinery rate per refinery level */
    refinery: 1.25,
    /** ore-per-alloy divisor per smelting level */
    smelting: 1.1,
    /** power generated per solar level */
    solar: 2.5,
    /** asteroids added per scanner level */
    scannerField: 3,
    /** richness gained per scanner level */
    scannerRichness: 0.35,
    /** alloy/s auto-sold per trade level */
    tradeRate: 0.4,
  },
} as const;

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'droneFleet',
    name: 'Drone Fleet',
    blurb: 'Commission another autonomous mining drone.',
    currency: 'credits',
    baseCost: 25,
    growth: 1.55,
    category: 'fleet',
  },
  {
    id: 'thruster',
    name: 'Ion Thrusters',
    blurb: 'Drones travel between rocks and station faster.',
    currency: 'credits',
    baseCost: 40,
    growth: 1.7,
    category: 'fleet',
  },
  {
    id: 'trade',
    name: 'Trade Contract',
    blurb: 'Alloy is sold to passing haulers automatically.',
    currency: 'credits',
    baseCost: 50,
    growth: 1.8,
    category: 'fleet',
  },
  {
    id: 'scanner',
    name: 'Deep-Scan Array',
    blurb: 'Chart more rocks and richer ore veins.',
    currency: 'credits',
    baseCost: 60,
    growth: 1.9,
    category: 'fleet',
  },
  {
    id: 'cargo',
    name: 'Cargo Pods',
    blurb: 'Each drone hauls more ore per trip.',
    currency: 'alloy',
    baseCost: 12,
    growth: 1.8,
    category: 'industry',
  },
  {
    id: 'laser',
    name: 'Mining Lasers',
    blurb: 'Cut ore out of asteroids faster.',
    currency: 'alloy',
    baseCost: 15,
    growth: 1.75,
    category: 'industry',
  },
  {
    id: 'silo',
    name: 'Ore Silo',
    blurb: 'Expand raw ore storage at the station.',
    currency: 'alloy',
    baseCost: 20,
    growth: 1.7,
    category: 'industry',
  },
  {
    id: 'refinery',
    name: 'Refinery Bay',
    blurb: 'Smelt ore into alloy faster.',
    currency: 'alloy',
    baseCost: 30,
    growth: 1.8,
    category: 'industry',
  },
  {
    id: 'smelting',
    name: 'Smelting Tech',
    blurb: 'Better flux: less ore consumed per alloy.',
    currency: 'alloy',
    baseCost: 45,
    growth: 2.0,
    category: 'industry',
  },
  {
    id: 'solar',
    name: 'Solar Array',
    blurb: 'More generated power for refinery and drones.',
    currency: 'alloy',
    baseCost: 18,
    growth: 1.65,
    category: 'industry',
  },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(
  UPGRADES.map((u) => [u.id, u]),
);
