import type { ReactNode } from 'react';
import { format } from '../game/format';
import type { Game } from '../game/game';
import type { UpgradeRow, UiSnapshot } from '../game/types';

export function UpgradesPanel({ game, snap }: { game: Game; snap: UiSnapshot }) {
  const fleet = snap.upgrades.filter((u) => u.category === 'fleet');
  const industry = snap.upgrades.filter((u) => u.category === 'industry');

  return (
    <div className="panel">
      <div className="market-bar">
        <div>
          <div className="market-title">Market</div>
          <div className="market-sub">
            {format(snap.price)} credits / alloy
            {snap.autoSell && snap.tradeRate > 0 ? ` · auto ${format(snap.tradeRate)}/s` : ''}
          </div>
        </div>
        <div className="market-actions">
          <button
            className="btn btn-ghost"
            onClick={() => game.sell(25)}
            disabled={snap.resources.alloy < 1}
          >
            Sell 25 alloy
          </button>
          <label className="toggle">
            <input
              type="checkbox"
              checked={snap.autoSell}
              onChange={(e) => game.setAutoSell(e.target.checked)}
            />
            <span>Auto</span>
          </label>
        </div>
      </div>

      <Section title="Fleet & Contracts" hint="paid in credits (sell alloy)">
        {fleet.map((row) => (
          <UpgradeCard key={row.id} row={row} onBuy={() => game.buy(row.id)} />
        ))}
      </Section>

      <Section title="Industry" hint="paid in alloy">
        {industry.map((row) => (
          <UpgradeCard key={row.id} row={row} onBuy={() => game.buy(row.id)} />
        ))}
      </Section>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <div className="section-head">
        <h3>{title}</h3>
        <span className="section-hint">{hint}</span>
      </div>
      <div className="cards">{children}</div>
    </section>
  );
}

function UpgradeCard({ row, onBuy }: { row: UpgradeRow; onBuy: () => void }) {
  return (
    <div className={`card ${row.affordable ? 'affordable' : ''}`}>
      <div className="card-main">
        <div className="card-top">
          <span className="card-name">{row.name}</span>
          <span className="card-level">Lv {row.level}</span>
        </div>
        <div className="card-blurb">{row.blurb}</div>
        <div className="card-effect">now: {row.effect}</div>
      </div>
      <button className="btn btn-buy" onClick={onBuy} disabled={!row.affordable}>
        <span className="cost">{format(row.cost)}</span>
        <span className="cost-unit">{row.currency}</span>
      </button>
    </div>
  );
}
