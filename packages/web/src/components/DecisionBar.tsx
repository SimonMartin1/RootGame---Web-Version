import React, { useEffect, useState } from 'react';
import {
  AUTUMN_MAP,
  getCardDef,
  type ClearingId,
  type EyrieDecreeColumn,
  type ForestId,
  type LocationId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import {
  cardNameEs,
  clearingNum,
  DECREE_COL_ES,
  describeForestCompactEs,
  FACTION_ES,
  ITEM_ES,
  localizeOptionLabel,
  SUIT_ES,
} from '../ui/i18n.js';
import { BotIconSvg, SuitBadgeSvg, UndoIconSvg } from '../ui/icons.js';
import { REASON_LABELS } from '../ui/labels.js';

function getOptionLocationId(optId: string): LocationId | null {
  if (optId.startsWith('REVOLT:') || optId.startsWith('SPREAD:')) {
    return optId.split(':')[1] as LocationId;
  }
  if (/^C\d+$/.test(optId) || /^F\d+$/.test(optId)) {
    return optId as LocationId;
  }
  return null;
}

export const DecisionBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const legalInputs = useGameStore((s) => s.legalInputs);
  const canUndoToSeq = useGameStore((s) => s.canUndoToSeq);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const clearSelectedCards = useGameStore((s) => s.clearSelectedCards);
  const setHoveredLocationId = useGameStore((s) => s.setHoveredLocationId);
  const submitDecision = useGameStore((s) => s.submitDecision);
  const undo = useGameStore((s) => s.undo);
  const stepBot = useGameStore((s) => s.stepBot);

  const [selectedLosses, setSelectedLosses] = useState<string[]>([]);
  const [moveIdx, setMoveIdx] = useState(0);
  const [moveCount, setMoveCount] = useState(1);
  const [triggerOrder, setTriggerOrder] = useState<string[]>([]);
  const [showAllLocs, setShowAllLocs] = useState(false);

  useEffect(() => {
    setSelectedLosses([]);
    setMoveIdx(0);
    setShowAllLocs(false);
    setHoveredLocationId(null);
    if (legalInputs?.kind === 'CHOOSE_MOVE' && legalInputs.allowedMoves[0]) {
      setMoveCount(legalInputs.allowedMoves[0].maxCount);
    }
    if (legalInputs?.kind === 'ORDER_TRIGGERS') {
      setTriggerOrder([...legalInputs.triggerIds]);
    } else {
      setTriggerOrder([]);
    }
    return () => setHoveredLocationId(null);
  }, [view?.meta.seq, legalInputs, setHoveredLocationId]);

  if (!view || view.winner) return null;

  const pd = view.pendingDecision;
  const deciderFaction = pd ? view.players[pd.playerId]!.faction : null;
  const isDecreeCol = pd?.reason === 'EYRIE_DECREE_COLUMN';
  const pendingDecreeCardId =
    pd?.kind === 'CHOOSE_OPTION' &&
    isDecreeCol &&
    pd.context &&
    typeof pd.context.cardId === 'string'
      ? pd.context.cardId
      : null;

  const formatLocOption = (loc: string): string => {
    if (loc.startsWith('C')) {
      const cId = loc as ClearingId;
      const suit = AUTUMN_MAP.clearings[cId].suit;
      return `Claro ${clearingNum(cId)} (${SUIT_ES[suit].label})`;
    }
    return describeForestCompactEs(loc as ForestId);
  };

  const hasMapChoiceOption =
    pd?.kind === 'CHOOSE_OPTION' &&
    pd.options.some(
      (opt) =>
        opt.id.startsWith('REVOLT:') ||
        opt.id.startsWith('SPREAD:') ||
        /^C\d+$/.test(opt.id) ||
        /^F\d+$/.test(opt.id),
    );

  const formatMoveOption = (from: string, to: string, maxCount: number): string => {
    const fLabel = formatLocOption(from);
    const tLabel = formatLocOption(to);
    let occ = '';
    if (to.startsWith('C')) {
      const cl = view.board.clearings[to as ClearingId];
      const parts = Object.entries(cl.warriors)
        .filter(([, n]) => (n ?? 0) > 0)
        .map(([fac, n]) => `${n} ${FACTION_ES[fac as keyof typeof FACTION_ES].short}`);
      if (parts.length > 0) occ = ` [${parts.join(', ')}]`;
    }
    return `${fLabel} → ${tLabel} (máx ${maxCount})${occ}`;
  };

  return (
    <section className="decision-bar" aria-label="Decisión pendiente">
      <div className="db-head">
        <div className="db-title-wrap">
          {deciderFaction && (
            <span
              className="db-faction-dot"
              style={{ background: FACTION_ES[deciderFaction].color }}
            />
          )}
          <strong className="db-prompt">
            {pd ? REASON_LABELS[pd.reason] : 'Esperando acción...'}
          </strong>
          {hasMapChoiceOption && (
            <span className="db-map-tip">· o tocá el mapa</span>
          )}
        </div>

        <div className="db-head-tools">
          <button
            type="button"
            className="icon-tool-btn"
            onClick={undo}
            disabled={canUndoToSeq === null}
            title="Deshacer última jugada reversible"
            aria-label="Deshacer"
          >
            <UndoIconSvg size={15} />
          </button>
          {pd && mode === 'HOTSEAT' && (
            <button
              type="button"
              className="icon-tool-btn"
              onClick={stepBot}
              title="Ejecutar jugada aleatoria de Bot"
              aria-label="Bot"
            >
              <BotIconSvg size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Unified Body by PendingDecision kind */}
      {pd?.kind === 'REDACTED' && (
        <div className="db-note">
          Esperando la jugada de {FACTION_ES[view.players[pd.playerId]!.faction].name}.
        </div>
      )}

      {pd?.kind === 'CHOOSE_OPTION' && (
        <div className="db-options-row">
          {pendingDecreeCardId && (() => {
            const def = getCardDef(pendingDecreeCardId);
            return (
              <span className="db-decree-chip">
                <SuitBadgeSvg suit={def.suit} size={16} />
                <strong>{cardNameEs(pendingDecreeCardId)}</strong>
                <span>→</span>
              </span>
            );
          })()}

          {pd.options.map((opt) => {
            const isPass = opt.id === 'END_DAYLIGHT' || opt.id === 'PASS' || opt.id === 'DONE';
            const optLoc = getOptionLocationId(opt.id);
            const label =
              isDecreeCol && opt.id in DECREE_COL_ES
                ? `+ ${DECREE_COL_ES[opt.id as EyrieDecreeColumn]}`
                : localizeOptionLabel(opt.id, opt.label, view, pd.reason);
            return (
              <button
                key={opt.id}
                type="button"
                className={`parchment-btn db-opt-btn ${isPass ? 'is-pass' : ''} ${
                  isDecreeCol ? 'is-decree-target' : ''
                }`}
                onMouseEnter={optLoc ? () => setHoveredLocationId(optLoc) : undefined}
                onMouseLeave={optLoc ? () => setHoveredLocationId(null) : undefined}
                onFocus={optLoc ? () => setHoveredLocationId(optLoc) : undefined}
                onBlur={optLoc ? () => setHoveredLocationId(null) : undefined}
                onClick={() => {
                  if (optLoc) setHoveredLocationId(null);
                  submitDecision({ kind: 'CHOOSE_OPTION', optionId: opt.id });
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {pd?.kind === 'CHOOSE_CARDS' && (
        <div className="db-cards-row">
          <span className="db-note">
            Elegí{' '}
            <strong>
              {pd.min === pd.max ? pd.min : `${pd.min} a ${pd.max}`}
            </strong>{' '}
            {pd.max === 1 ? 'carta' : 'cartas'} abajo en la mano (seleccionadas:{' '}
            <strong>{selectedCardIds.length}</strong>/{pd.max}
            {pd.min === 0 ? ', opcional' : ''}).
            {pd.reason === 'EYRIE_DECREE_CARD' && ' Luego elegís la columna del Decreto.'}
          </span>
          <div className="db-cards-actions">
            {selectedCardIds.length > 0 && (
              <button type="button" className="mini-parchment-btn" onClick={clearSelectedCards}>
                Limpiar
              </button>
            )}
            <button
              type="button"
              className="parchment-primary-btn"
              disabled={selectedCardIds.length < pd.min || selectedCardIds.length > pd.max}
              onClick={() => submitDecision({ kind: 'CHOOSE_CARDS', cardIds: selectedCardIds })}
            >
              Confirmar ({selectedCardIds.length})
            </button>
          </div>
        </div>
      )}

      {pd?.kind === 'CHOOSE_LOCATION' && (
        <div className="db-loc-row">
          <span className="db-note">
            Hacé clic directo sobre el mapa{pd.locationIds.length <= 6 || showAllLocs ? ':' : ' o abrí opciones:'}
          </span>
          {pd.locationIds.length > 6 && (
            <button
              type="button"
              className="mini-parchment-btn"
              onClick={() => setShowAllLocs((v) => !v)}
            >
              {showAllLocs ? 'Ocultar lista' : `Ver ${pd.locationIds.length} ubicaciones`}
            </button>
          )}
          {(pd.locationIds.length <= 6 || showAllLocs) && (
            <div className="db-options-row">
              {pd.locationIds.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  className="parchment-btn db-opt-btn"
                  onMouseEnter={() => setHoveredLocationId(loc)}
                  onMouseLeave={() => setHoveredLocationId(null)}
                  onFocus={() => setHoveredLocationId(loc)}
                  onBlur={() => setHoveredLocationId(null)}
                  onClick={() => {
                    setHoveredLocationId(null);
                    submitDecision({ kind: 'CHOOSE_LOCATION', locationId: loc });
                  }}
                >
                  {formatLocOption(loc)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {pd?.kind === 'CHOOSE_MOVE' && pd.allowedMoves.length > 0 && (
        <div className="db-move-row">
          <span className="db-note">Tocá origen → destino en el mapa, o elegí:</span>
          <select
            className="parchment-select db-move-select"
            value={moveIdx}
            onChange={(e) => {
              const idx = Number(e.target.value);
              setMoveIdx(idx);
              setMoveCount(pd.allowedMoves[idx]!.maxCount);
            }}
          >
            {pd.allowedMoves.map((m, i) => (
              <option key={`${m.from}-${m.to}`} value={i}>
                {formatMoveOption(m.from, m.to, m.maxCount)}
              </option>
            ))}
          </select>
          <input
            type="number"
            className="parchment-input"
            style={{ width: 58 }}
            min={pd.allowedMoves[moveIdx]?.minCount ?? 1}
            max={pd.allowedMoves[moveIdx]?.maxCount ?? 1}
            value={moveCount}
            onChange={(e) => setMoveCount(Number(e.target.value))}
          />
          <button
            type="button"
            className="parchment-primary-btn"
            onClick={() => {
              const spec = pd.allowedMoves[moveIdx]!;
              submitDecision({
                kind: 'CHOOSE_MOVE',
                from: spec.from,
                to: spec.to,
                count: moveCount,
              });
            }}
          >
            Mover
          </button>
        </div>
      )}

      {pd?.kind === 'ASSIGN_LOSSES' && (
        <div className="db-options-row">
          <span className="db-note">
            Asigná {pd.hitsRemaining} baja(s) ({selectedLosses.length}/{pd.hitsRemaining}):
          </span>
          {pd.targets.map((t) => {
            const isSel = selectedLosses.includes(t.targetId);
            const targetClearing = 'clearingId' in t ? t.clearingId : null;
            const label =
              t.kind === 'BUILDING'
                ? `Edificio (Claro ${clearingNum(t.clearingId)})`
                : t.kind === 'TOKEN'
                  ? `Ficha (Claro ${clearingNum(t.clearingId)})`
                  : t.kind === 'ITEM'
                    ? `${ITEM_ES[t.itemType as keyof typeof ITEM_ES] ?? t.itemType}`
                    : `Guerrero Aliado (Claro ${clearingNum(t.clearingId)})`;
            return (
              <button
                key={t.targetId}
                type="button"
                className={`parchment-btn db-opt-btn ${isSel ? 'is-selected' : ''}`}
                onMouseEnter={targetClearing ? () => setHoveredLocationId(targetClearing) : undefined}
                onMouseLeave={targetClearing ? () => setHoveredLocationId(null) : undefined}
                onFocus={targetClearing ? () => setHoveredLocationId(targetClearing) : undefined}
                onBlur={targetClearing ? () => setHoveredLocationId(null) : undefined}
                onClick={() =>
                  setSelectedLosses((prev) =>
                    prev.includes(t.targetId)
                      ? prev.filter((x) => x !== t.targetId)
                      : prev.length < pd.hitsRemaining
                        ? [...prev, t.targetId]
                        : prev,
                  )
                }
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            className="parchment-primary-btn"
            disabled={selectedLosses.length !== pd.hitsRemaining}
            onClick={() => submitDecision({ kind: 'ASSIGN_LOSSES', targetIds: selectedLosses })}
          >
            Confirmar bajas
          </button>
        </div>
      )}

      {pd?.kind === 'ORDER_TRIGGERS' && (
        <div className="db-options-row">
          {triggerOrder.map((tId, idx) => {
            const trig = pd.triggers.find((t) => t.triggerId === tId)!;
            return (
              <div key={tId} className="trigger-row">
                <span>
                  {idx + 1}. {trig.description}
                </span>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    disabled={idx === 0}
                    onClick={() =>
                      setTriggerOrder((prev) => {
                        const copy = [...prev];
                        [copy[idx - 1], copy[idx]] = [copy[idx]!, copy[idx - 1]!];
                        return copy;
                      })
                    }
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    disabled={idx === triggerOrder.length - 1}
                    onClick={() =>
                      setTriggerOrder((prev) => {
                        const copy = [...prev];
                        [copy[idx], copy[idx + 1]] = [copy[idx + 1]!, copy[idx]!];
                        return copy;
                      })
                    }
                  >
                    ↓
                  </button>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            className="parchment-primary-btn"
            onClick={() =>
              submitDecision({ kind: 'ORDER_TRIGGERS', orderedTriggerIds: triggerOrder })
            }
          >
            Confirmar orden
          </button>
        </div>
      )}
    </section>
  );
};
