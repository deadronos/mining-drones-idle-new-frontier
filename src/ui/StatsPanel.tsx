import { useState } from 'react';
import { format, formatDuration } from '../game/format';
import type { Game } from '../game/game';
import type { UiSnapshot } from '../game/types';

export function StatsPanel({ game, snap }: { game: Game; snap: UiSnapshot }) {
  const [confirming, setConfirming] = useState(false);
  const stats = snap.stats;

  return (
    <div className="panel">
      <section className="section">
        <div className="section-head">
          <h3>Run report</h3>
          <span className="section-hint">this charter</span>
        </div>
        <div className="stat-grid">
          <Stat label="Ore mined" value={format(stats.oreMined)} />
          <Stat label="Alloy produced" value={format(stats.alloyProduced)} />
          <Stat label="Alloy traded" value={format(stats.alloySold)} />
          <Stat label="Drone trips" value={format(stats.trips)} />
          <Stat label="Ore income" value={`${format(snap.rates.ore)}/s`} />
          <Stat label="Alloy income" value={`${format(snap.rates.alloy)}/s`} />
          <Stat label="Credit income" value={`${format(snap.rates.credits)}/s`} />
          <Stat label="Play time" value={formatDuration(stats.playSeconds)} />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h3>Automation</h3>
        </div>
        <label className="row-toggle">
          <span>Auto-sell alloy at market</span>
          <input
            type="checkbox"
            checked={snap.autoSell}
            onChange={(e) => game.setAutoSell(e.target.checked)}
          />
        </label>
        <label className="row-toggle">
          <span>Autosave every 5s</span>
          <input
            type="checkbox"
            checked={snap.autoSave}
            onChange={(e) => game.setAutoSave(e.target.checked)}
          />
        </label>
        <div className="button-row">
          <button className="btn btn-ghost" onClick={() => { game.save(); }}>
            Save now
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h3>Station log</h3>
        </div>
        <div className="log">
          {snap.log.map((line, i) => (
            <div key={i} className="log-line">
              {line}
            </div>
          ))}
        </div>
      </section>

      <section className="section danger-zone">
        <div className="section-head">
          <h3>Decommission</h3>
        </div>
        <p className="muted">
          Scrap the station and every upgrade. Data and prestige count are wiped too — this is a
          full restart, not a charter.
        </p>
        {confirming ? (
          <div className="button-row">
            <button
              className="btn btn-danger"
              onClick={() => {
                game.hardReset();
                setConfirming(false);
              }}
            >
              Yes, wipe everything
            </button>
            <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-danger-outline" onClick={() => setConfirming(true)}>
            Decommission station
          </button>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}
