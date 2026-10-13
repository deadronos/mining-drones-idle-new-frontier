/**
 * The Game object: fixed-step loop driver, offline catch-up, save/load and the
 * React-facing snapshot. Rendering and UI read from here; the model lives in sim.ts.
 */
import { CONFIG, UPGRADES } from './config';
import { format } from './format';
import { UPGRADE_BY_ID } from './config';
import { clearSave, hasSave, loadState, saveState } from './save';
import {
  applyPrestige,
  createInitialState,
  derived,
  droneStateCounts,
  prestigeGain,
  purchase,
  sellAlloy,
  tick,
  upgradeCost,
} from './sim';
import type { DroneState, GameState, UiSnapshot, UpgradeId, UpgradeRow } from './types';

export interface OfflineSummary {
  seconds: number;
  ore: number;
  alloy: number;
  credits: number;
}

type FrameHook = (state: GameState, timeMs: number) => void;
type Listener = () => void;

export class Game {
  state: GameState;
  rates = { ore: 0, alloy: 0, credits: 0 };
  offline: OfflineSummary | null = null;

  private listeners = new Set<Listener>();
  private frameHooks = new Set<FrameHook>();
  private snapshot: UiSnapshot;
  private dirty = true;
  private raf = 0;
  private lastFrame = 0;
  private accumulator = 0;
  private uiAccumulator = 0;
  private saveAccumulator = 0;
  private rateWindow = { seconds: 0, ore: 0, alloy: 0, credits: 0 };

  constructor(state: GameState) {
    this.state = state;
    this.catchUpOffline();
    this.state.lastSave = Date.now();
    this.snapshot = this.buildSnapshot();
  }

  /** Load a save if present, otherwise start a fresh frontier. */
  static bootstrap(): Game {
    return new Game(loadState() ?? createInitialState());
  }

  /* ---------------- loop ---------------- */

  start(): void {
    if (this.raf) return;
    if (typeof requestAnimationFrame === 'undefined') return;
    this.lastFrame = performance.now();
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min((now - this.lastFrame) / 1000, 1);
      this.lastFrame = now;
      this.step(dt);
      for (const hook of this.frameHooks) hook(this.state, now);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    if (this.raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Advance the simulation by `dt` real seconds using fixed steps. */
  step(dt: number): void {
    this.accumulator += dt;
    const h = CONFIG.tickSeconds;
    let iterations = 0;
    while (this.accumulator >= h && iterations < 60) {
      const ore0 = this.state.stats.oreMined;
      const alloy0 = this.state.stats.alloyProduced;
      const credits0 = this.state.resources.credits;
      tick(this.state, h);
      this.rateWindow.ore += this.state.stats.oreMined - ore0;
      this.rateWindow.alloy += this.state.stats.alloyProduced - alloy0;
      this.rateWindow.credits += this.state.resources.credits - credits0;
      this.rateWindow.seconds += h;
      this.accumulator -= h;
      iterations += 1;
    }
    if (this.accumulator > h * 60) this.accumulator = 0;

    if (this.rateWindow.seconds >= 1) {
      this.rates = {
        ore: this.rateWindow.ore / this.rateWindow.seconds,
        alloy: this.rateWindow.alloy / this.rateWindow.seconds,
        credits: this.rateWindow.credits / this.rateWindow.seconds,
      };
      this.rateWindow = { seconds: 0, ore: 0, alloy: 0, credits: 0 };
    }

    this.uiAccumulator += dt;
    if (this.uiAccumulator >= CONFIG.uiIntervalSeconds) {
      this.uiAccumulator = 0;
      this.markDirty();
    }

    this.saveAccumulator += dt;
    if (this.saveAccumulator >= CONFIG.autosaveSeconds) {
      this.saveAccumulator = 0;
      if (this.state.settings.autoSave) this.save();
    }
  }

  /** Simulate time that passed while the tab was closed (clamped). */
  private catchUpOffline(): void {
    const elapsed = (Date.now() - this.state.lastSave) / 1000;
    if (!Number.isFinite(elapsed) || elapsed < 5) return;
    const capped = Math.min(elapsed, CONFIG.offlineCapSeconds);
    const before = { ...this.state.resources };
    const dt = CONFIG.offlineStepSeconds;
    let steps = Math.floor(capped / dt);
    const maxSteps = Math.ceil(CONFIG.offlineCapSeconds / dt) + 10;
    if (steps > maxSteps) steps = maxSteps;
    for (let i = 0; i < steps; i += 1) tick(this.state, dt);
    this.offline = {
      seconds: capped,
      ore: this.state.resources.ore - before.ore,
      alloy: this.state.resources.alloy - before.alloy,
      credits: this.state.resources.credits - before.credits,
    };
  }

  clearOffline(): void {
    this.offline = null;
    this.markDirty();
  }

  /* ---------------- frames / subscription ---------------- */

  onFrame(hook: FrameHook): () => void {
    this.frameHooks.add(hook);
    return () => this.frameHooks.delete(hook);
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): UiSnapshot => {
    if (this.dirty) {
      this.snapshot = this.buildSnapshot();
      this.dirty = false;
    }
    return this.snapshot;
  };

  private markDirty(): void {
    this.dirty = true;
    for (const listener of this.listeners) listener();
  }

  /* ---------------- actions ---------------- */

  buy(id: UpgradeId): boolean {
    const ok = purchase(this.state, id);
    if (ok) this.markDirty();
    return ok;
  }

  sell(amount: number): number {
    const sold = sellAlloy(this.state, amount);
    if (sold > 0) this.markDirty();
    return sold;
  }

  setAutoSell(value: boolean): void {
    this.state.market.autoSell = value;
    this.markDirty();
  }

  setAutoSave(value: boolean): void {
    this.state.settings.autoSave = value;
    this.markDirty();
  }

  prestige(): boolean {
    const next = applyPrestige(this.state);
    if (!next) return false;
    this.state = next;
    this.rates = { ore: 0, alloy: 0, credits: 0 };
    this.offline = null;
    this.save();
    this.markDirty();
    return true;
  }

  hardReset(): void {
    clearSave();
    this.state = createInitialState();
    this.rates = { ore: 0, alloy: 0, credits: 0 };
    this.offline = null;
    this.save();
    this.markDirty();
  }

  save(): void {
    saveState(this.state);
  }

  hasSave(): boolean {
    return hasSave();
  }

  /* ---------------- snapshot ---------------- */

  private buildSnapshot(): UiSnapshot {
    const d = derived(this.state);
    const state = this.state;
    const rows: UpgradeRow[] = UPGRADES.map((def) => {
      const level = state.upgrades[def.id];
      const cost = upgradeCost(def.id, level);
      const affordable =
        def.currency === 'credits'
          ? state.resources.credits >= cost
          : state.resources.alloy >= cost;
      return {
        id: def.id,
        name: def.name,
        blurb: def.blurb,
        category: def.category,
        level,
        cost,
        currency: def.currency,
        affordable,
        effect: this.effectLabel(def.id, d, state),
      };
    });

    const gain = prestigeGain(state);
    const counts: Record<DroneState, number> = droneStateCounts(state);

    return {
      resources: { ...state.resources },
      oreStorage: d.oreStorage,
      rates: { ...this.rates },
      power: { gen: d.powerGen, use: d.powerUse, ratio: d.powerRatio },
      drones: { count: state.drones.length, byState: counts },
      upgrades: rows,
      price: d.price,
      tradeRate: d.tradeRate,
      autoSell: state.market.autoSell,
      autoSave: state.settings.autoSave,
      stats: { ...state.stats },
      log: state.log.slice(0, 24),
      prestige: {
        gain,
        ready: gain > 0,
        data: state.resources.data,
        boost: d.prodMult,
        threshold: CONFIG.prestige.minAlloy,
      },
      offline: this.offline ? { ...this.offline } : null,
    };
  }

  private effectLabel(id: UpgradeId, d: ReturnType<typeof derived>, _state: GameState): string {
    void _state;
    switch (id) {
      case 'droneFleet':
        return `${d.droneCount} drone${d.droneCount === 1 ? '' : 's'}`;
      case 'thruster':
        return `${d.droneSpeed.toFixed(1)} u/s`;
      case 'cargo':
        return `${d.capacity.toFixed(1)} ore / trip`;
      case 'laser':
        return `${d.miningRate.toFixed(2)} ore/s`;
      case 'silo':
        return `${format(d.oreStorage)} ore cap`;
      case 'refinery':
        return `${d.refineryRate.toFixed(2)} ore/s`;
      case 'smelting':
        return `${d.orePerAlloy.toFixed(2)} ore / alloy`;
      case 'solar':
        return `${d.powerGen.toFixed(1)} power`;
      case 'scanner':
        return `${d.fieldSize} rocks · x${d.richness.toFixed(2)} ore`;
      case 'trade':
        return `${d.tradeRate.toFixed(1)} alloy/s`;
      default:
        return '';
    }
  }
}

export { UPGRADE_BY_ID };
