import React from 'react';
import { useGameStore } from '../store.js';
import { FACTION_ES, SUIT_ES } from '../ui/i18n.js';
import { FactionCrestImg, TrophyIconSvg } from '../ui/icons.js';

export const VictoryOverlay: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const resetToLobby = useGameStore((s) => s.resetToLobby);

  if (!view?.winner) return null;

  const kindLabel =
    view.winner.kind === 'POINTS'
      ? '30 Puntos de Victoria'
      : view.winner.kind === 'DOMINANCE'
        ? `Dominación (${view.winner.suit ? SUIT_ES[view.winner.suit].label : ''})`
        : 'Coalición';

  return (
    <div className="modal-backdrop">
      <div className="modal-card victory-modal">
        <div className="victory-trophy-wrap">
          <TrophyIconSvg size={44} />
        </div>
        <h2 style={{ marginTop: 8, marginBottom: 8, color: '#92400e' }}>¡Partida Finalizada!</h2>
        <div className="victory-winners-row">
          {view.winner.winnerIds.map((id) => {
            const f = view.players[id]!.faction;
            return (
              <div key={id} className="victory-winner-badge" style={{ borderColor: FACTION_ES[f].color, background: FACTION_ES[f].tint }}>
                <FactionCrestImg faction={f} height={96} />
              </div>
            );
          })}
        </div>
        <p className="muted-note" style={{ margin: '10px 0 18px' }}>
          Victoria por <strong>{kindLabel}</strong>
        </p>
        <button type="button" className="parchment-primary-btn" onClick={resetToLobby}>
          Volver al Lobby
        </button>
      </div>
    </div>
  );
};
