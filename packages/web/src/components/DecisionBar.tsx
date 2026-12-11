import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AUTUMN_MAP,
  getCardDef,
  type ClearingId,
  type EyrieDecreeColumn,
  type EyrieLeaderId,
  type ForestId,
  type LocationId,
  type VagabondCharacterId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';
import { computeHandCardEligibility } from '../ui/cardEligibility.js';
import { EYRIE_LEADER_ART, VAGABOND_CHAR_ART } from '../ui/factionCards.js';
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
import { hasBlockingBeat } from '../ui/playback.js';

function getOptionLocationId(optId: string): LocationId | null {
  if (optId.startsWith('REVOLT:') || optId.startsWith('SPREAD:')) {
    return optId.split(':')[1] as LocationId;
  }
  if (/^C\d+$/.test(optId) || /^F\d+$/.test(optId)) {
    return optId as LocationId;
  }
  return null;
}

function isPassOptionId(optId: string): boolean {
  return optId === 'END_DAYLIGHT' || optId === 'PASS' || optId === 'DONE';
}

export const DecisionBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const legalInputs = useGameStore((s) => s.legalInputs);
  const canUndoToSeq = useGameStore((s) => s.canUndoToSeq);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const clearSelectedCards = useGameStore((s) => s.clearSelectedCards);
  const setHoveredLocationId = useGameStore((s) => s.setHoveredLocationId);
  const setHoveredSetupOptionId = useGameStore((s) => s.setHoveredSetupOptionId);
  const submitDecision = useGameStore((s) => s.submitDecision);
  const undo = useGameStore((s) => s.undo);
  const stepBot = useGameStore((s) => s.stepBot);

  const isBlockedByAnimation = hasBlockingBeat(activeBeat, playbackQueue);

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

  const eligibility = computeHandCardEligibility(view);

  const formatLocOption = (loc: string): string => {
    if (loc.startsWith('C')) {
      const cId = loc as ClearingId;
      const suit = AUTUMN_MAP.clearings[cId].suit;
      return `Claro ${clearingNum(cId)} (${SUIT_ES[suit].label})`;
    }
    return describeForestCompactEs(loc as ForestId);
  };

  const formatMoveOption = (from: string, to: string, maxCount: number): string => {
    const fLabel = formatLocOption(from);
    const tLabel = formatLocOption(to);
    return `${fLabel} → ${tLabel} (máx ${maxCount})`;
  };

  const hasMapChoiceOption =
    pd?.kind === 'CHOOSE_LOCATION' ||
    pd?.kind === 'CHOOSE_MOVE' ||
    (pd?.kind === 'CHOOSE_OPTION' && pd.options.some((opt) => getOptionLocationId(opt.id) !== null));

  const chooseOptionPassOpts =
    pd?.kind === 'CHOOSE_OPTION' ? pd.options.filter((o) => isPassOptionId(o.id)) : [];
  const chooseOptionActionOpts =
    pd?.kind === 'CHOOSE_OPTION' ? pd.options.filter((o) => !isPassOptionId(o.id)) : [];

  const isLeaderChoice =
    pd?.reason === 'SETUP_EYRIE_LEADER' || pd?.reason === 'EYRIE_TURMOIL_CHOOSE_LEADER';
  const isCharChoice = pd?.reason === 'SETUP_VAGABOND_CHARACTER';

  const inputHint = isDecreeCol
    ? '· tocá una columna del Decreto'
    : eligibility.isCardDecision
      ? '· tocá una carta iluminada en tu mano'
      : hasMapChoiceOption
        ? '· tocá el mapa'
        : null;

  return (
    <AnimatePresence>
      {!isBlockedByAnimation && (
        <motion.section
          key="decision-action-strip"
          className="decision-action-strip"
          aria-label="Barra de decisión activa"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Left: Natural-Language Prompt */}
          <div className="das-left">
            {deciderFaction && (
              <span
                className="db-faction-dot"
                style={{ background: FACTION_ES[deciderFaction].color }}
              />
            )}
            <strong className="das-prompt">
              {pd ? REASON_LABELS[pd.reason] : 'Esperando acción...'}
            </strong>
            {inputHint && <span className="das-hint">{inputHint}</span>}
          </div>

          {/* Center: Compact 1-Row Option Pills / Inputs */}
          <div className="das-center">
            {pd?.kind === 'REDACTED' && (
              <span className="das-muted-note">
                Esperando jugada de {FACTION_ES[view.players[pd.playerId]!.faction].name}...
              </span>
            )}

            {pd?.kind === 'CHOOSE_OPTION' && (
              <div className="das-options-scroll">
                {pendingDecreeCardId && (() => {
                  const def = getCardDef(pendingDecreeCardId);
                  return (
                    <span className="db-decree-chip">
                      <SuitBadgeSvg suit={def.suit} size={14} />
                      <strong>{cardNameEs(pendingDecreeCardId)}</strong>
                      <span>→</span>
                    </span>
                  );
                })()}

                {chooseOptionActionOpts.map((opt) => {
                  if (isLeaderChoice) {
                    const lid = opt.id as EyrieLeaderId;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className="parchment-btn das-portrait-pill"
                        onMouseEnter={() => setHoveredSetupOptionId(opt.id)}
                        onMouseLeave={() => setHoveredSetupOptionId(null)}
                        onFocus={() => setHoveredSetupOptionId(opt.id)}
                        onBlur={() => setHoveredSetupOptionId(null)}
                        onClick={() => {
                          audioManager.playSfx('uiClickPrimary');
                          setHoveredSetupOptionId(null);
                          submitDecision({ kind: 'CHOOSE_OPTION', optionId: opt.id });
                        }}
                      >
                        <img src={EYRIE_LEADER_ART[lid]} alt="" className="das-mini-thumb" />
                        <span>{localizeOptionLabel(opt.id, opt.label, view, pd.reason)}</span>
                      </button>
                    );
                  }

                  if (isCharChoice) {
                    const cid = opt.id as VagabondCharacterId;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className="parchment-btn das-portrait-pill"
                        onMouseEnter={() => setHoveredSetupOptionId(opt.id)}
                        onMouseLeave={() => setHoveredSetupOptionId(null)}
                        onFocus={() => setHoveredSetupOptionId(opt.id)}
                        onBlur={() => setHoveredSetupOptionId(null)}
                        onClick={() => {
                          audioManager.playSfx('uiClickPrimary');
                          setHoveredSetupOptionId(null);
                          submitDecision({ kind: 'CHOOSE_OPTION', optionId: opt.id });
                        }}
                      >
                        <img src={VAGABOND_CHAR_ART[cid]} alt="" className="das-mini-thumb" />
                        <span>{localizeOptionLabel(opt.id, opt.label, view, pd.reason)}</span>
                      </button>
                    );
                  }

                  const optLoc = getOptionLocationId(opt.id);
                  const label =
                    isDecreeCol && opt.id in DECREE_COL_ES
                      ? `+ ${DECREE_COL_ES[opt.id as EyrieDecreeColumn]}`
                      : localizeOptionLabel(opt.id, opt.label, view, pd.reason);

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`parchment-btn db-opt-btn ${
                        isDecreeCol ? 'is-decree-target' : ''
                      }`}
                      onMouseEnter={optLoc ? () => setHoveredLocationId(optLoc) : undefined}
                      onMouseLeave={optLoc ? () => setHoveredLocationId(null) : undefined}
                      onFocus={optLoc ? () => setHoveredLocationId(optLoc) : undefined}
                      onBlur={optLoc ? () => setHoveredLocationId(null) : undefined}
                      onClick={() => {
                        audioManager.playSfx('uiClickPrimary');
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
              <div className="das-options-scroll">
                <span className="das-counter-pill">
                  Seleccionadas: <strong>{selectedCardIds.length}</strong>/
                  {pd.min === pd.max ? pd.max : `${pd.min}-${pd.max}`}
                  {pd.min === 0 ? ' (opc.)' : ''}
                </span>
                {selectedCardIds.length > 0 && (
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      clearSelectedCards();
                    }}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            )}

            {pd?.kind === 'CHOOSE_LOCATION' && (
              <div className="das-options-scroll">
                {pd.locationIds.length > 6 && (
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      setShowAllLocs((v) => !v);
                    }}
                  >
                    {showAllLocs ? 'Ocultar respaldo' : `${pd.locationIds.length} claros`}
                  </button>
                )}
                {(pd.locationIds.length <= 6 || showAllLocs) &&
                  pd.locationIds.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className="parchment-btn db-opt-btn"
                      onMouseEnter={() => setHoveredLocationId(loc)}
                      onMouseLeave={() => setHoveredLocationId(null)}
                      onFocus={() => setHoveredLocationId(loc)}
                      onBlur={() => setHoveredLocationId(null)}
                      onClick={() => {
                        audioManager.playSfx('uiClickPrimary');
                        setHoveredLocationId(null);
                        submitDecision({ kind: 'CHOOSE_LOCATION', locationId: loc });
                      }}
                    >
                      {formatLocOption(loc)}
                    </button>
                  ))}
              </div>
            )}

            {pd?.kind === 'CHOOSE_MOVE' && pd.allowedMoves.length > 0 && (
              <div className="das-options-scroll">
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
                  style={{ width: 52, padding: '3px 6px' }}
                  min={pd.allowedMoves[moveIdx]?.minCount ?? 1}
                  max={pd.allowedMoves[moveIdx]?.maxCount ?? 1}
                  value={moveCount}
                  onChange={(e) => setMoveCount(Number(e.target.value))}
                />
              </div>
            )}

            {pd?.kind === 'ASSIGN_LOSSES' && (
              <div className="das-options-scroll">
                <span className="das-counter-pill">
                  {selectedLosses.length}/{pd.hitsRemaining} bajas
                </span>
                {pd.targets.map((t) => {
                  const isSel = selectedLosses.includes(t.targetId);
                  const targetClearing = 'clearingId' in t ? t.clearingId : null;
                  const label =
                    t.kind === 'BUILDING'
                      ? `Edificio (C${clearingNum(t.clearingId)})`
                      : t.kind === 'TOKEN'
                        ? `Ficha (C${clearingNum(t.clearingId)})`
                        : t.kind === 'ITEM'
                          ? `${ITEM_ES[t.itemType as keyof typeof ITEM_ES] ?? t.itemType}`
                          : `Guerrero (C${clearingNum(t.clearingId)})`;
                  return (
                    <button
                      key={t.targetId}
                      type="button"
                      className={`parchment-btn db-opt-btn ${isSel ? 'is-selected' : ''}`}
                      onMouseEnter={
                        targetClearing ? () => setHoveredLocationId(targetClearing) : undefined
                      }
                      onMouseLeave={targetClearing ? () => setHoveredLocationId(null) : undefined}
                      onClick={() => {
                        audioManager.playSfx('uiClickPrimary');
                        setSelectedLosses((prev) =>
                          prev.includes(t.targetId)
                            ? prev.filter((x) => x !== t.targetId)
                            : prev.length < pd.hitsRemaining
                              ? [...prev, t.targetId]
                              : prev,
                        );
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {pd?.kind === 'ORDER_TRIGGERS' && (
              <div className="das-options-scroll">
                {triggerOrder.map((tId, idx) => {
                  const trig = pd.triggers.find((t) => t.triggerId === tId)!;
                  return (
                    <div key={tId} className="trigger-row">
                      <span>
                        {idx + 1}. {trig.description}
                      </span>
                      <button
                        type="button"
                        className="mini-parchment-btn"
                        disabled={idx === 0}
                        onClick={() => {
                          audioManager.playSfx('uiClickSecondary');
                          setTriggerOrder((prev) => {
                            const copy = [...prev];
                            [copy[idx - 1], copy[idx]] = [copy[idx]!, copy[idx - 1]!];
                            return copy;
                          });
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="mini-parchment-btn"
                        disabled={idx === triggerOrder.length - 1}
                        onClick={() => {
                          audioManager.playSfx('uiClickSecondary');
                          setTriggerOrder((prev) => {
                            const copy = [...prev];
                            [copy[idx], copy[idx + 1]] = [copy[idx + 1]!, copy[idx]!];
                            return copy;
                          });
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Primary Confirm/Pass + Undo + Bot */}
          <div className="das-right">
            {chooseOptionPassOpts.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="parchment-btn db-opt-btn is-pass"
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  submitDecision({ kind: 'CHOOSE_OPTION', optionId: opt.id });
                }}
              >
                {localizeOptionLabel(opt.id, opt.label, view, pd!.reason)}
              </button>
            ))}

            {pd?.kind === 'CHOOSE_CARDS' && (
              <button
                type="button"
                className="parchment-primary-btn"
                disabled={selectedCardIds.length < pd.min || selectedCardIds.length > pd.max}
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  submitDecision({ kind: 'CHOOSE_CARDS', cardIds: selectedCardIds });
                }}
              >
                Confirmar ({selectedCardIds.length})
              </button>
            )}

            {pd?.kind === 'CHOOSE_MOVE' && pd.allowedMoves.length > 0 && (
              <button
                type="button"
                className="parchment-primary-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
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
            )}

            {pd?.kind === 'ASSIGN_LOSSES' && (
              <button
                type="button"
                className="parchment-primary-btn"
                disabled={selectedLosses.length !== pd.hitsRemaining}
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  submitDecision({ kind: 'ASSIGN_LOSSES', targetIds: selectedLosses });
                }}
              >
                Confirmar bajas
              </button>
            )}

            {pd?.kind === 'ORDER_TRIGGERS' && (
              <button
                type="button"
                className="parchment-primary-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  submitDecision({ kind: 'ORDER_TRIGGERS', orderedTriggerIds: triggerOrder });
                }}
              >
                Confirmar orden
              </button>
            )}

            <button
              type="button"
              className="icon-tool-btn"
              onClick={() => {
                audioManager.playSfx('uiClickPrimary');
                undo();
              }}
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
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  stepBot();
                }}
                title="Ejecutar jugada aleatoria de Bot"
                aria-label="Bot"
              >
                <BotIconSvg size={15} />
              </button>
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
