import { useSyncExternalStore } from 'react';
import type { Game } from '../game/game';
import type { UiSnapshot } from '../game/types';

/** Subscribe React to the game's throttled UI snapshot. */
export function useGame(game: Game): UiSnapshot {
  return useSyncExternalStore(game.subscribe, game.getSnapshot, game.getSnapshot);
}
