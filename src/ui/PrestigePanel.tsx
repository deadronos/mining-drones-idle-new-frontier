import { useState } from 'react';
import { format } from '../game/format';
import type { Game } from '../game/game';
import type { UiSnapshot } from '../game/types';

export function PrestigePanel({ game, snap }: { game: Game; snap: UiSnapshot }) {
  const [confirming, setConfirming] = useState(false);
  const { gain, ready, data, boost, threshold } = snap.prestige;
  const progress = Math.min(1, snap.stats.alloyProduced / threshold);

  return (
    <div className="panel">
      <section className="section">
        <div className="section-head">
          <h3>Frontier Charters</h3>
          <span className="section-hint">prestige</span>
        </div>
        <p className="muted">
          Sign a charter to abandon this station and archive its output as <strong>Data</strong>.
          Each Data permanently multiplies mining, refining and therefore credit income — but you
          start the next frontier from a single drone.
        </p>

        <div className="data-block">
          <div className="data-row">
            <span>Archived Data</span>
            <span className="big">{format(data)}</span>
          </div>
          <div className="data-row">
            <span>Production multiplier</span>
            <span className="big accent">x{boost.toFixed(2)}</span>
          </div>
          <div className="data-row">
            <span>Charters signed</span>
            <span className="big">{snap.stats.prestiges}</span>
          </div>
        </div>

        <div className="progress">
          <div className="progress-head">
            <span>Lifetime alloy</span>
            <span>
              {format(snap.stats.alloyProduced)} / {format(threshold)}
            </span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>

        <div className="payout">
          Signing now yields <strong className="accent">+{format(gain)} Data</strong>
        </div>

        {ready ? (
          confirming ? (
            <div className="button-row">
              <button
                className="btn btn-primary"
                onClick={() => {
                  game.prestige();
                  setConfirming(false);
                }}
              >
                Sign charter
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
                Not yet
              </button>
            </div>
          ) : (
            <button className="btn btn-primary" onClick={() => setConfirming(true)}>
              Sign frontier charter
            </button>
          )
        ) : (
          <button className="btn btn-buy" disabled>
            Need {format(threshold - snap.stats.alloyProduced)} more alloy
          </button>
        )}
      </section>
    </div>
  );
}
