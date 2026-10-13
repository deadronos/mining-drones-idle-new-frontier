import { format } from '../game/format';
import type { UiSnapshot } from '../game/types';

const DRONE_LABELS: Array<[keyof UiSnapshot['drones']['byState'], string]> = [
  ['mining', 'mining'],
  ['outbound', 'outbound'],
  ['inbound', 'returning'],
  ['unloading', 'unloading'],
  ['recharging', 'charging'],
  ['idle', 'idle'],
];

export function Hud({ snap }: { snap: UiSnapshot }) {
  const powerPct = Math.round(snap.power.ratio * 100);
  const powerTone = snap.power.ratio >= 0.999 ? '' : snap.power.ratio >= 0.7 ? 'warn' : 'bad';

  return (
    <header className="hud">
      <div className="brand">
        <span className="brand-mark">◈</span>
        <span className="brand-text">
          Mining Drones<em>New Frontier</em>
        </span>
      </div>

      <div className="resources">
        <ResourceChip label="Ore" value={`${format(snap.resources.ore)}`} sub={`/ ${format(snap.oreStorage)}`} tone="ore" />
        <ResourceChip label="Alloy" value={format(snap.resources.alloy)} sub={`+${format(snap.rates.alloy)}/s`} tone="alloy" />
        <ResourceChip label="Credits" value={format(snap.resources.credits)} sub={`+${format(snap.rates.credits)}/s`} tone="credits" />
        <ResourceChip label="Data" value={format(snap.resources.data)} sub={`x${snap.prestige.boost.toFixed(2)} prod`} tone="data" />
      </div>

      <div className="hud-right">
        <div className={`power ${powerTone}`}>
          <div className="power-head">
            <span>Power</span>
            <span>
              {snap.power.gen.toFixed(1)} / {snap.power.use.toFixed(1)}
            </span>
          </div>
          <div className="power-bar">
            <div className="power-fill" style={{ width: `${Math.min(100, powerPct)}%` }} />
          </div>
        </div>
        <div className="fleet">
          <span className="fleet-count">{snap.drones.count}</span>
          <span className="fleet-label">drones</span>
          <div className="fleet-states">
            {DRONE_LABELS.filter(([k]) => snap.drones.byState[k] > 0).map(([k, label]) => (
              <span key={k} className={`state-pill s-${k}`}>
                {snap.drones.byState[k]} {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

function ResourceChip({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: string;
}) {
  return (
    <div className={`chip tone-${tone}`}>
      <span className="chip-label">{label}</span>
      <span className="chip-value">{value}</span>
      <span className="chip-sub">{sub}</span>
    </div>
  );
}
