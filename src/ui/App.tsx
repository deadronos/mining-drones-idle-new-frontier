import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Game } from '../game/game';
import { format, formatDuration } from '../game/format';
import { FieldCanvas } from './FieldCanvas';
import { Hud } from './Hud';
import { PrestigePanel } from './PrestigePanel';
import { StatsPanel } from './StatsPanel';
import { UpgradesPanel } from './UpgradesPanel';
import { useGame } from './useGame';

type Tab = 'upgrades' | 'stats' | 'prestige';

export function App() {
  const game = useMemo(() => Game.bootstrap(), []);
  const snap = useGame(game);
  const [tab, setTab] = useState<Tab>('upgrades');

  useEffect(() => {
    game.start();
    const onHide = () => game.save();
    window.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      game.stop();
      window.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      game.save();
    };
  }, [game]);

  return (
    <div className="app">
      <Hud snap={snap} />
      <main className="main">
        <div className="field-wrap">
          <FieldCanvas game={game} />
          <div className="field-legend">
            <span className="dot s-outbound" /> outbound
            <span className="dot s-mining" /> mining
            <span className="dot s-inbound" /> returning
            <span className="dot s-recharging" /> charging
          </div>
          {snap.offline && (
            <div className="offline-banner">
              <div className="offline-title">
                Welcome back — the drones kept working for {formatDuration(snap.offline.seconds)}
              </div>
              <div className="offline-body">
                +{format(snap.offline.ore)} ore · +{format(snap.offline.alloy)} alloy · +
                {format(snap.offline.credits)} credits
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => game.clearOffline()}>
                Dismiss
              </button>
            </div>
          )}
        </div>

        <aside className="sidebar">
          <nav className="tabs">
            <TabButton active={tab === 'upgrades'} onClick={() => setTab('upgrades')}>
              Upgrades
            </TabButton>
            <TabButton active={tab === 'stats'} onClick={() => setTab('stats')}>
              Station
            </TabButton>
            <TabButton active={tab === 'prestige'} onClick={() => setTab('prestige')}>
              Charters{snap.prestige.ready ? ' •' : ''}
            </TabButton>
          </nav>
          <div className="sidebar-scroll">
            {tab === 'upgrades' && <UpgradesPanel game={game} snap={snap} />}
            {tab === 'stats' && <StatsPanel game={game} snap={snap} />}
            {tab === 'prestige' && <PrestigePanel game={game} snap={snap} />}
          </div>
        </aside>
      </main>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button className={`tab ${active ? 'active' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}
