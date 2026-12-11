import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  EyrieLeaderId,
  FactionId,
  PlayerView,
  QuestId,
  VagabondCharacterId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';
import { FACTION_ES } from '../ui/i18n.js';
import { hasBlockingBeat } from '../ui/playback.js';
import { FactionCard } from './FactionCard.js';
import { RootCard } from './RootCard.js';
import { AllianceMatBoard } from './boards/AllianceMatBoard.js';
import { EyrieMatBoard } from './boards/EyrieMatBoard.js';
import { MarquiseMatBoard } from './boards/MarquiseMatBoard.js';
import type { MatCardPreview } from './boards/matTypes.js';
import { VagabondMatBoard } from './boards/VagabondMatBoard.js';

const ALL_EYRIE_LEADERS: readonly EyrieLeaderId[] = [
  'BUILDER',
  'CHARISMATIC',
  'COMMANDER',
  'DESPOT',
];

function isPureMapTargetingDecision(view: PlayerView): boolean {
  const pd = view.pendingDecision;
  if (!pd || pd.kind === 'REDACTED') return false;
  if (pd.kind === 'CHOOSE_LOCATION' || pd.kind === 'CHOOSE_MOVE') return true;
  if (pd.kind === 'CHOOSE_OPTION' && pd.options.length > 0) {
    return pd.options.every(
      (opt) =>
        opt.id.startsWith('REVOLT:') ||
        opt.id.startsWith('SPREAD:') ||
        /^C\d+$/.test(opt.id) ||
        /^F\d+$/.test(opt.id) ||
        opt.id === 'PASS' ||
        opt.id === 'END_DAYLIGHT' ||
        opt.id === 'DONE',
    );
  }
  return false;
}

export function resolveMatContext(params: {
  view: PlayerView;
  mode: 'HOTSEAT' | 'ONLINE';
  onlinePlayerId: string | null;
  inspectedFaction: FactionId | null;
  matStateOverride: 'expanded' | 'peek' | null;
}): {
  ownerFaction: FactionId;
  shownFaction: FactionId;
  isInspectingRival: boolean;
  isOwnerTurn: boolean;
  effectiveMode: 'expanded' | 'peek';
  hasMatUrgentDecision: boolean;
} {
  const { view, mode, onlinePlayerId, inspectedFaction, matStateOverride } = params;
  const activeId = view.turn.order[view.turn.activePlayerIndex]!;
  const deciderId = view.pendingDecision?.playerId ?? activeId;

  const ownerPlayerId =
    mode === 'ONLINE' && onlinePlayerId && view.players[onlinePlayerId]
      ? onlinePlayerId
      : view.viewerId && view.players[view.viewerId]
        ? view.viewerId
        : deciderId;
  const ownerFaction = view.players[ownerPlayerId]!.faction;
  const shownFaction = inspectedFaction ?? ownerFaction;
  const isInspectingRival = inspectedFaction !== null && inspectedFaction !== ownerFaction;
  const isOwnerTurn = deciderId === ownerPlayerId;

  const pdReason = view.pendingDecision?.reason;
  const hasMatUrgentDecision =
    isOwnerTurn &&
    (pdReason === 'EYRIE_DECREE_CARD' ||
      pdReason === 'EYRIE_DECREE_COLUMN' ||
      pdReason === 'SETUP_VAGABOND_CHARACTER' ||
      pdReason === 'SETUP_EYRIE_LEADER' ||
      pdReason === 'EYRIE_TURMOIL_CHOOSE_LEADER');

  let effectiveMode: 'expanded' | 'peek';
  if (isInspectingRival || hasMatUrgentDecision) {
    effectiveMode = 'expanded';
  } else if (matStateOverride !== null) {
    effectiveMode = matStateOverride;
  } else if (!isOwnerTurn || isPureMapTargetingDecision(view)) {
    effectiveMode = 'peek';
  } else {
    effectiveMode = 'expanded';
  }

  return {
    ownerFaction,
    shownFaction,
    isInspectingRival,
    isOwnerTurn,
    effectiveMode,
    hasMatUrgentDecision,
  };
}

type ModalInspect =
  | { kind: 'LEADERS' }
  | { kind: 'CHARACTER'; characterId: VagabondCharacterId }
  | { kind: 'QUEST'; questId: QuestId };

export const TabletopFactionMat: React.FC<{ rightSlot?: React.ReactNode }> = ({ rightSlot }) => {
  const mode = useGameStore((s) => s.mode);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const view = useGameStore((s) => s.view);
  const inspectedFaction = useGameStore((s) => s.inspectedFaction);
  const matStateOverride = useGameStore((s) => s.matStateOverride);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);

  const setInspectedFaction = useGameStore((s) => s.setInspectedFaction);
  const toggleMatState = useGameStore((s) => s.toggleMatState);
  const openFactionBoardModal = useGameStore((s) => s.openFactionBoardModal);

  const [hoverPreview, setHoverPreview] = useState<MatCardPreview | null>(null);
  const [modalInspect, setModalInspect] = useState<ModalInspect | null>(null);

  const seqKey = view?.meta.seq ?? 0;
  useEffect(() => {
    setHoverPreview(null);
  }, [seqKey, inspectedFaction]);

  if (!view) return null;

  const isPlaybackBlocking = hasBlockingBeat(activeBeat, playbackQueue);
  const ctx = resolveMatContext({
    view,
    mode,
    onlinePlayerId,
    inspectedFaction,
    matStateOverride,
  });

  if (layoutMode === 'FOCUS' && !ctx.isInspectingRival && !ctx.hasMatUrgentDecision) {
    return rightSlot ? <div className="focus-hand-dock">{rightSlot}</div> : null;
  }

  const meta = FACTION_ES[ctx.shownFaction];
  const rivalFactions = view.turn.order
    .map((playerId) => view.players[playerId]!.faction)
    .filter((faction) => faction !== ctx.ownerFaction);
  const rivalIndex = rivalFactions.indexOf(ctx.shownFaction);
  const factionClass = `is-faction-${ctx.shownFaction.toLowerCase()}`;
  const targetRowHeight = ctx.effectiveMode === 'expanded' ? 274 : 44;

  return (
    <>
      <section
        className={`tabletop-unified-mat ${factionClass} is-${ctx.effectiveMode} ${
          ctx.isInspectingRival ? 'is-inspecting' : ''
        }`}
        aria-label={`Tablero de facción: ${meta.name}`}
      >
        {/* Top Rival Inspection Ribbon */}
        {ctx.isInspectingRival && (
          <div className="mat-inspect-ribbon" style={{ background: meta.color }}>
            <span className="mat-inspect-label">
              Inspeccionando a {meta.name} <span>· {rivalIndex + 1} de {rivalFactions.length}</span>
            </span>
            <div className="mat-inspect-controls" aria-label="Navegar tableros rivales">
              <button
                type="button"
                className="mat-ribbon-nav-btn"
                disabled={rivalIndex <= 0}
                aria-label="Inspeccionar rival anterior"
                title="Rival anterior"
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  setInspectedFaction(rivalFactions[rivalIndex - 1] ?? null);
                }}
              >‹</button>
              <button
                type="button"
                className="mat-ribbon-nav-btn"
                disabled={rivalIndex >= rivalFactions.length - 1}
                aria-label="Inspeccionar rival siguiente"
                title="Rival siguiente"
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  setInspectedFaction(rivalFactions[rivalIndex + 1] ?? null);
                }}
              >›</button>
              <button
                type="button"
                className="mat-ribbon-return-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  setInspectedFaction(null);
                }}
              >
                Volver a mi tablero
              </button>
            </div>
          </div>
        )}

        <motion.div
          className="mat-panoramic-row"
          initial={false}
          animate={{ height: targetRowHeight }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Left + Center Faction Board (gentle fade & slide between expanded <-> peek) */}
          <div className="mat-board-clip">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${ctx.shownFaction}-${ctx.effectiveMode}`}
                className="mat-mode-fade"
                initial={{ opacity: 0, y: ctx.effectiveMode === 'expanded' ? 6 : -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {ctx.shownFaction === 'MARQUISE' && (
                  <MarquiseMatBoard
                    view={view}
                    mode={ctx.effectiveMode}
                    onHoverCard={setHoverPreview}
                  />
                )}
                {ctx.shownFaction === 'EYRIE' && (
                  <EyrieMatBoard
                    view={view}
                    mode={ctx.effectiveMode}
                    isOwnerTurn={ctx.isOwnerTurn && !ctx.isInspectingRival}
                    isPlaybackBlocking={isPlaybackBlocking}
                    onHoverCard={setHoverPreview}
                    onInspectLeaders={() => setModalInspect({ kind: 'LEADERS' })}
                  />
                )}
                {ctx.shownFaction === 'ALLIANCE' && (
                  <AllianceMatBoard
                    view={view}
                    mode={ctx.effectiveMode}
                    onHoverCard={setHoverPreview}
                  />
                )}
                {ctx.shownFaction === 'VAGABOND' && (
                  <VagabondMatBoard
                    view={view}
                    mode={ctx.effectiveMode}
                    onHoverCard={setHoverPreview}
                    onInspectQuest={(qId) => setModalInspect({ kind: 'QUEST', questId: qId })}
                    onInspectCharacter={() => {
                      const cId = view.factions.vagabond?.character;
                      if (cId) setModalInspect({ kind: 'CHARACTER', characterId: cId });
                    }}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Wing: Dark-Wood Action Buttons + Fanned Hand Cards (unclipped overflow) */}
          <div className="mat-hand-wing">
            <div className="mat-wing-buttons">
              <button
                type="button"
                className="mat-wood-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  openFactionBoardModal(ctx.shownFaction);
                }}
                title="Abrir cartón físico completo con anverso y reverso (atajo T)"
              >
                Ver Dorso
              </button>
              {!ctx.isInspectingRival && (
                <button
                  type="button"
                  className="mat-wood-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    toggleMatState(ctx.effectiveMode);
                  }}
                  title="Alternar tamaño del tablero de facción (atajo B)"
                >
                  Tablero (B)
                </button>
              )}
            </div>

            {rightSlot}
          </div>
        </motion.div>
      </section>

      {/* Floating Hover Preview over Mat (never shifts layout) */}
      <AnimatePresence>
        {hoverPreview && !isPlaybackBlocking && (
          <motion.div
            key={
              hoverPreview.kind === 'DECK'
                ? hoverPreview.cardId
                : hoverPreview.kind === 'LEADER'
                  ? hoverPreview.leaderId
                  : hoverPreview.kind === 'CHARACTER'
                    ? hoverPreview.characterId
                    : hoverPreview.kind === 'QUEST'
                      ? hoverPreview.questId
                      : 'vizier'
            }
            className="mat-hover-preview"
            style={{
              left: Math.max(
                148,
                Math.min(
                  typeof window !== 'undefined' ? window.innerWidth - 148 : 800,
                  hoverPreview.rect.left + hoverPreview.rect.width / 2,
                ),
              ),
              bottom:
                typeof window !== 'undefined'
                  ? Math.max(120, window.innerHeight - hoverPreview.rect.top + 10)
                  : 260,
            }}
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.14 }}
          >
            {hoverPreview.kind === 'DECK' ? (
              <RootCard
                cardId={hoverPreview.cardId}
                variant="expanded"
                className="rc-inspect-shadow"
              />
            ) : hoverPreview.kind === 'VIZIER' ? (
              <FactionCard kind="VIZIER" variant="expanded" className="rc-inspect-shadow" />
            ) : hoverPreview.kind === 'LEADER' ? (
              <FactionCard
                kind="LEADER"
                leaderId={hoverPreview.leaderId}
                status={hoverPreview.status}
                variant="expanded"
                className="rc-inspect-shadow"
              />
            ) : hoverPreview.kind === 'CHARACTER' ? (
              <FactionCard
                kind="CHARACTER"
                characterId={hoverPreview.characterId}
                variant="expanded"
                className="rc-inspect-shadow"
              />
            ) : (
              <FactionCard
                kind="QUEST"
                questId={hoverPreview.questId}
                variant="expanded"
                className="rc-inspect-shadow"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click-to-Inspect Leaders / Character / Quest Overlay */}
      {modalInspect && (
        <div
          className="fbm-card-inspect-overlay"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            setModalInspect(null);
          }}
        >
          <div className="fbm-card-inspect-box" onClick={(e) => e.stopPropagation()}>
            {modalInspect.kind === 'LEADERS' && view.factions.eyrie && (
              <div className="mat-leaders-modal-card">
                <div className="box-head">
                  <strong style={{ color: FACTION_ES.EYRIE.color }}>
                    Líderes del Nido de Águilas
                  </strong>
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      setModalInspect(null);
                    }}
                  >
                    Cerrar
                  </button>
                </div>
                <div className="mat-leaders-grid">
                  {ALL_EYRIE_LEADERS.map((lid) => {
                    const status =
                      view.factions.eyrie!.currentLeader === lid
                        ? 'ACTIVE'
                        : view.factions.eyrie!.availableLeaders.includes(lid)
                          ? 'AVAILABLE'
                          : 'USED';
                    return (
                      <FactionCard
                        key={lid}
                        kind="LEADER"
                        leaderId={lid}
                        status={status}
                        variant="compact"
                      />
                    );
                  })}
                </div>
              </div>
            )}
            {modalInspect.kind === 'CHARACTER' && (
              <>
                <FactionCard
                  kind="CHARACTER"
                  characterId={modalInspect.characterId}
                  variant="expanded"
                  className="rc-inspect-shadow"
                />
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    setModalInspect(null);
                  }}
                >
                  Cerrar
                </button>
              </>
            )}
            {modalInspect.kind === 'QUEST' && (
              <>
                <FactionCard
                  kind="QUEST"
                  questId={modalInspect.questId}
                  variant="expanded"
                  className="rc-inspect-shadow"
                />
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    setModalInspect(null);
                  }}
                >
                  Cerrar
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
