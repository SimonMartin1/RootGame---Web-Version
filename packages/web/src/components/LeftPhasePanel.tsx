import React from 'react';
import {
  ALLIANCE_SYMPATHY_TRACK,
  BASE_QUESTS,
  EYRIE_ROOST_TRACK,
  getCardDef,
  MARQUISE_BUILDING_TRACK,
  type EyrieDecreeColumn,
  type VagabondRelationship,
} from '@root/engine';
import { useGameStore } from '../store.js';
import {
  cardNameEs,
  CHARACTER_ES,
  DECREE_COL_ES,
  FACTION_ES,
  ITEM_ES,
  LEADER_ES,
  questNameEs,
  RELATIONSHIP_ES,
  SUIT_ES,
} from '../ui/i18n.js';
import {
  BookIconSvg,
  BuildingGlyphSvg,
  DeckIconSvg,
  FactionMeepleSvg,
  ItemIconSvg,
  SuitBadgeSvg,
} from '../ui/icons.js';
import { TOKEN_SPRITES } from '../ui/sprites.js';
import { audioManager } from '../ui/audio.js';
import { hasBlockingBeat } from '../ui/playback.js';

const VB_REL_LEVELS: VagabondRelationship[] = ['INDIFFERENT', 'LEVEL_1', 'LEVEL_2', 'ALLIED'];

export const LeftPhasePanel: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const inspectedFaction = useGameStore((s) => s.inspectedFaction);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const leftCollapsed = useGameStore((s) => s.leftCollapsed);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const toggleLeftPanel = useGameStore((s) => s.toggleLeftPanel);
  const setInspectedFaction = useGameStore((s) => s.setInspectedFaction);
  const openFactionBoardModal = useGameStore((s) => s.openFactionBoardModal);
  const submitDecision = useGameStore((s) => s.submitDecision);

  if (!view) return null;

  const pd = view.pendingDecision;
  const activeTurnId = view.turn.order[view.turn.activePlayerIndex]!;
  const deciderId = pd?.playerId ?? activeTurnId;
  const activeFaction = view.players[deciderId]!.faction;
  const isPlaybackBlocking = hasBlockingBeat(activeBeat, playbackQueue);
  const isDecreeColChoice = !isPlaybackBlocking && pd?.reason === 'EYRIE_DECREE_COLUMN';
  const shownFaction = isDecreeColChoice ? 'EYRIE' : inspectedFaction ?? activeFaction;

  // In FOCUS mode, hide panel unless Eyrie Decree Column picker needs direct clicks
  if (layoutMode === 'FOCUS' && !isDecreeColChoice) {
    return null;
  }

  // Collapsed or Compact Rail View
  if (leftCollapsed && !isDecreeColChoice) {
    return (
      <aside className="floating-rail is-left" aria-label="Tablero de facción colapsado">
        <button
          type="button"
          className="rail-expand-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            toggleLeftPanel();
          }}
          title="Expandir tablero de facción ([)"
        >
          ›
        </button>
        {view.turn.order.map((pId) => {
          const fac = view.players[pId]!.faction;
          const isSelected = shownFaction === fac;
          return (
            <button
              key={pId}
              type="button"
              className={`rail-faction-btn ${isSelected ? 'is-active' : ''}`}
              style={{ borderColor: isSelected ? FACTION_ES[fac].color : undefined }}
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                setInspectedFaction(fac);
                toggleLeftPanel();
              }}
              title={`Ver tablero de ${FACTION_ES[fac].name}`}
            >
              <FactionMeepleSvg faction={fac} size={22} />
            </button>
          );
        })}
        <button
          type="button"
          className="rail-icon-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            openFactionBoardModal(shownFaction);
          }}
          title={`Ver tablero físico completo de ${FACTION_ES[shownFaction].name}`}
          aria-label="Ver Tablero"
        >
          <BookIconSvg size={16} />
        </button>
      </aside>
    );
  }

  const mqBuiltSawmills = view.factions.marquise
    ? 6 - view.factions.marquise.buildingsRemaining.sawmill
    : 0;
  const mqBuiltWorkshops = view.factions.marquise
    ? 6 - view.factions.marquise.buildingsRemaining.workshop
    : 0;
  const mqBuiltRecruiters = view.factions.marquise
    ? 6 - view.factions.marquise.buildingsRemaining.recruiter
    : 0;

  return (
    <aside className="floating-drawer is-left" aria-label="Tablero de facción">
      <div className="drawer-header">
        <div className="drawer-title-wrap">
          <FactionMeepleSvg faction={shownFaction} size={22} />
          <strong className="drawer-title" style={{ color: FACTION_ES[shownFaction].color }}>
            {FACTION_ES[shownFaction].name}
          </strong>
        </div>
        <div className="drawer-header-actions">
          {inspectedFaction && inspectedFaction !== activeFaction && (
            <button
              type="button"
              className="mini-parchment-btn"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                setInspectedFaction(null);
              }}
              title="Volver a seguir al jugador activo"
            >
              Activo
            </button>
          )}
          <button
            type="button"
            className="icon-tool-btn"
            onClick={() => {
              audioManager.playSfx('uiClickSecondary');
              toggleLeftPanel();
            }}
            title="Plegar tablero ([)"
            aria-label="Plegar tablero"
          >
            ‹
          </button>
        </div>
      </div>

      <button
        type="button"
        className="drawer-open-board-btn"
        style={{ borderColor: FACTION_ES[shownFaction].color }}
        onClick={() => {
          audioManager.playSfx('uiClickSecondary');
          openFactionBoardModal(shownFaction);
        }}
        title="Abrir tablero de cartón completo (anverso y reverso con animación 3D)"
      >
        <BookIconSvg size={14} />
        <span>Ver Tablero</span>
      </button>

      <div className="drawer-scroll">
        {/* MARQUISE VISUAL TRACKS */}
        {shownFaction === 'MARQUISE' && view.factions.marquise && (
          <div className="faction-stats">
            <div className="stat-pill-row">
              <span className="stat-pill">
                Guerreros: <strong>{view.factions.marquise.warriorSupply}</strong>/25
              </span>
              <span className="stat-pill track-next-cost">
                <img src={TOKEN_SPRITES.wood} width={14} height={14} className="sprite-img" alt="" />
                <span>
                  Madera: <strong>{view.factions.marquise.woodSupply}</strong>/8
                </span>
              </span>
              <span className="stat-pill track-next-cost">
                <img src={TOKEN_SPRITES.keep} width={14} height={14} className="sprite-img" alt="" />
                <span>
                  Fortaleza: <strong>{view.factions.marquise.keepDestroyed ? 'Caída' : 'Activa'}</strong>
                </span>
              </span>
            </div>

            {(
              [
                {
                  label: 'Aserraderos',
                  buildingType: 'MARQUISE_SAWMILL',
                  built: mqBuiltSawmills,
                  key: 'sawmillVp',
                },
                {
                  label: 'Talleres',
                  buildingType: 'MARQUISE_WORKSHOP',
                  built: mqBuiltWorkshops,
                  key: 'workshopVp',
                },
                {
                  label: 'Reclutadores',
                  buildingType: 'MARQUISE_RECRUITER',
                  built: mqBuiltRecruiters,
                  key: 'recruiterVp',
                },
              ] as const
            ).map((row) => (
              <div key={row.label} className="track-block">
                <div className="track-label">
                  <span className="track-label-title">
                    <BuildingGlyphSvg type={row.buildingType} size={16} />
                    <span>{row.label}</span>
                  </span>
                  <span className="muted-note track-next-cost">
                    <span>Próx:</span>
                    {row.built < 6 ? (
                      <>
                        <strong>{MARQUISE_BUILDING_TRACK[row.built]!.woodCost}</strong>
                        <img
                          src={TOKEN_SPRITES.wood}
                          width={13}
                          height={13}
                          className="sprite-img"
                          alt="Madera"
                        />
                      </>
                    ) : (
                      <strong>Máx</strong>
                    )}
                  </span>
                </div>
                <div className="track-cells-6">
                  {MARQUISE_BUILDING_TRACK.map((col, idx) => {
                    const isBuilt = idx < row.built;
                    const isNext = idx === row.built;
                    return (
                      <div
                        key={col.column}
                        className={`track-cell ${isBuilt ? 'is-built' : ''} ${isNext ? 'is-next' : ''}`}
                        title={`${row.label} #${col.column}: costo ${col.woodCost} Madera, +${col[row.key]} PV${
                          row.label === 'Reclutadores' && col.recruiterDrawBonus > 0 ? ', +1 robo' : ''
                        }`}
                      >
                        <span className="tc-top">
                          <span>{col.woodCost}</span>
                          <img
                            src={TOKEN_SPRITES.wood}
                            width={12}
                            height={12}
                            className="sprite-img"
                            alt=""
                          />
                        </span>
                        <span className="tc-bot">+{col[row.key]}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EYRIE VISUAL TRACKS & CLICKABLE DECREE */}
        {shownFaction === 'EYRIE' && view.factions.eyrie && (
          <div className="faction-stats">
            <div className="stat-pill-row">
              <span className="stat-pill">
                Líder:{' '}
                <strong>
                  {view.factions.eyrie.currentLeader
                    ? LEADER_ES[view.factions.eyrie.currentLeader]
                    : 'Pendiente'}
                </strong>
              </span>
              <span className="stat-pill">
                Guerreros: <strong>{view.factions.eyrie.warriorSupply}</strong>/20
              </span>
            </div>

            <div className="track-block">
              <div className="track-label">
                <span>Nidos en mapa</span>
                <strong>{7 - view.factions.eyrie.roostsRemaining}/7</strong>
              </div>
              <div className="track-cells-7">
                {EYRIE_ROOST_TRACK.map((slot, idx) => {
                  const builtCount = 7 - view.factions.eyrie!.roostsRemaining;
                  const isBuilt = idx < builtCount;
                  return (
                    <div
                      key={slot.roostsOnMap}
                      className={`track-cell ${isBuilt ? 'is-built-eyrie' : ''}`}
                      title={`${slot.roostsOnMap} Nido(s): +${slot.vp} PV al Atardecer${
                        slot.drawBonus > 0 ? ', +1 carta' : ''
                      }`}
                    >
                      <span className="tc-top">+{slot.vp}</span>
                      {slot.drawBonus > 0 && (
                        <span className="tc-bot">
                          +1 <DeckIconSvg size={11} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="track-label" style={{ marginTop: 2 }}>
              <span>Decreto{isDecreeColChoice ? ' (Elegí columna)' : ''}</span>
            </div>
            <div className="decree-mini-grid">
              {(['RECRUIT', 'MOVE', 'BATTLE', 'BUILD'] as EyrieDecreeColumn[]).map((col) => {
                const entries = view.factions.eyrie!.decree[col];
                const content = (
                  <>
                    <div className="decree-col-title">
                      {isDecreeColChoice ? `+ ${DECREE_COL_ES[col]}` : DECREE_COL_ES[col]}
                    </div>
                    <div className="decree-pips-row">
                      {entries.length === 0 ? (
                        <span className="muted-note">—</span>
                      ) : (
                        entries.map((e) => {
                          const suit = e.kind === 'VIZIER' ? 'BIRD' : getCardDef(e.cardId).suit;
                          return (
                            <span
                              key={e.entryId}
                              className="decree-suit-chip"
                              title={e.kind === 'VIZIER' ? 'Visir Leal (Pájaro)' : cardNameEs(e.cardId)}
                            >
                              <SuitBadgeSvg suit={suit} size={13} />
                              <span>{e.kind === 'VIZIER' ? 'V' : ''}</span>
                            </span>
                          );
                        })
                      )}
                    </div>
                  </>
                );

                if (isDecreeColChoice) {
                  return (
                    <button
                      key={col}
                      type="button"
                      className="decree-mini-col is-target"
                      onClick={() => {
                        audioManager.playSfx('uiClickPrimary');
                        submitDecision({ kind: 'CHOOSE_OPTION', optionId: col });
                      }}
                    >
                      {content}
                    </button>
                  );
                }
                return (
                  <div key={col} className="decree-mini-col">
                    {content}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ALLIANCE VISUAL TRACKS */}
        {shownFaction === 'ALLIANCE' && view.factions.alliance && (
          <div className="faction-stats">
            <div className="stat-pill-row">
              <span className="stat-pill">
                Oficiales: <strong>{view.factions.alliance.officers}</strong>
              </span>
              <span className="stat-pill">
                Reserva: <strong>{view.factions.alliance.warriorSupply}</strong>
              </span>
              <span className="stat-pill">
                Partidarios: <strong>{view.factions.alliance.supportersCount}</strong>
              </span>
            </div>

            <div className="track-block">
              <div className="track-label">
                <span>Simpatía en mapa</span>
                <strong>{10 - view.factions.alliance.sympathyRemaining}/10</strong>
              </div>
              <div className="track-cells-5">
                {ALLIANCE_SYMPATHY_TRACK.map((slot, idx) => {
                  const placed = 10 - view.factions.alliance!.sympathyRemaining;
                  const isPlaced = idx < placed;
                  return (
                    <div
                      key={slot.index}
                      className={`track-cell ${isPlaced ? 'is-built-alliance' : ''}`}
                      title={`Simpatía #${slot.index}: costo ${slot.supporterCost} Partidario(s), +${slot.vp} PV`}
                    >
                      <span className="tc-top">
                        <span>{slot.supporterCost}</span>
                        <DeckIconSvg size={11} />
                      </span>
                      <span className="tc-bot">+{slot.vp}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="track-block">
              <div className="track-label">
                <span>Bases</span>
              </div>
              <div className="stat-pill-row">
                {(['FOX', 'RABBIT', 'MOUSE'] as const).map((suit) => {
                  const built = !view.factions.alliance!.basesRemaining[suit];
                  return (
                    <span
                      key={suit}
                      className={`stat-pill ${built ? 'is-ok' : ''}`}
                      style={{ borderColor: SUIT_ES[suit].color }}
                    >
                      <SuitBadgeSvg suit={suit} size={13} />
                      <strong>{built ? 'Activa' : 'Reserva'}</strong>
                    </span>
                  );
                })}
              </div>
            </div>

            {view.factions.alliance.supporters && view.factions.alliance.supporters.length > 0 && (
              <div className="track-block">
                <div className="track-label">
                  <span>Tus Partidarios</span>
                </div>
                <div className="supporter-chips">
                  {view.factions.alliance.supporters.map((cId, i) => {
                    const def = getCardDef(cId);
                    return (
                      <span key={`${cId}-${i}`} className="supporter-chip">
                        <SuitBadgeSvg suit={def.suit} size={12} />
                        <span>{cardNameEs(cId)}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VAGABOND VISUAL TRACKS, ITEMS, RELATIONSHIPS & QUESTS */}
        {shownFaction === 'VAGABOND' && view.factions.vagabond && (() => {
          const vb = view.factions.vagabond!;
          const entries = Object.entries(vb.items);
          const trackItems = entries.filter(([, st]) => st.zone === 'TRACK');
          const bagItems = entries.filter(([, st]) => st.zone !== 'TRACK');
          const trackSlots = (['TEA', 'BAG', 'COIN'] as const).map((t) => ({
            type: t,
            items: trackItems.filter(([id]) => view.zones.items[id]?.type === t),
          }));

          return (
            <div className="faction-stats">
              <div className="stat-pill-row">
                <span className="stat-pill">
                  Personaje:{' '}
                  <strong>{vb.character ? CHARACTER_ES[vb.character] : 'Por elegir'}</strong>
                </span>
                <span className="stat-pill">
                  Misiones: <strong>{vb.completedQuests.FOX + vb.completedQuests.RABBIT + vb.completedQuests.MOUSE}</strong>
                </span>
              </div>

              {/* Tea / Bag / Coin Tracks */}
              <div className="track-block">
                <div className="track-label">
                  <span>Tracks (Té / Bolsas / Monedas)</span>
                </div>
                <div className="vb-tracks-grid">
                  {trackSlots.map((slot) => (
                    <div key={slot.type} className="vb-track-col">
                      <span className="vb-track-name">{ITEM_ES[slot.type]}</span>
                      <div className="vb-track-icons">
                        {slot.items.length === 0 ? (
                          <span className="muted-note">0</span>
                        ) : (
                          slot.items.map(([id, st]) => (
                            <span
                              key={id}
                              className={`vb-item-chip is-${st.status.toLowerCase()}`}
                              title={`${ITEM_ES[slot.type]} (${st.status === 'READY' ? 'Listo' : 'Agotado'})`}
                            >
                              <ItemIconSvg type={slot.type} size={16} />
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Satchel & Damaged Items */}
              <div className="track-block">
                <div className="track-label">
                  <span>Mochila y Objetos</span>
                  <span className="muted-note">
                    {entries.filter(([, s]) => s.status === 'READY' && s.zone !== 'DAMAGED').length} listos
                  </span>
                </div>
                <div className="vb-item-tags">
                  {bagItems.length === 0 ? (
                    <span className="muted-note">Sin objetos en mochila</span>
                  ) : (
                    bagItems.map(([id, st]) => {
                      const t = view.zones.items[id]?.type;
                      const stateLabel =
                        st.zone === 'DAMAGED' ? 'Dañado' : st.status === 'READY' ? 'Listo' : 'Agotado';
                      const stateCls =
                        st.zone === 'DAMAGED'
                          ? 'is-damaged'
                          : st.status === 'READY'
                            ? 'is-ready'
                            : 'is-exhausted';
                      return (
                        <span key={id} className={`vb-item-pill ${stateCls}`} title={`${t ? ITEM_ES[t] : id}: ${stateLabel}`}>
                          {t && <ItemIconSvg type={t} size={13} />}
                          <span>{stateLabel[0]}</span>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Relationships Matrix */}
              <div className="track-block">
                <div className="track-label">
                  <span>Relaciones</span>
                </div>
                <div className="vb-rel-list">
                  {Object.entries(vb.relationships).map(([pId, rel]) => {
                    const fac = view.players[pId]!.faction;
                    return (
                      <div key={pId} className="vb-rel-row">
                        <span style={{ color: FACTION_ES[fac].color, fontWeight: 800 }}>
                          {FACTION_ES[fac].short}
                        </span>
                        {rel === 'HOSTILE' ? (
                          <span className="vb-hostile-pill">Hostil</span>
                        ) : (
                          <div className="vb-rel-steps" title={RELATIONSHIP_ES[rel]}>
                            {VB_REL_LEVELS.map((lvl) => (
                              <span
                                key={lvl}
                                className={`vb-rel-dot ${lvl === rel ? 'is-current' : ''}`}
                              />
                            ))}
                            <span className="muted-note" style={{ marginLeft: 4 }}>
                              {RELATIONSHIP_ES[rel]}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Quests */}
              <div className="track-block">
                <div className="track-label">
                  <span>Misiones activas</span>
                </div>
                <div className="vb-quests-list">
                  {vb.activeQuests.map((qId) => {
                    const q = BASE_QUESTS.find((item) => item.id === qId);
                    return (
                      <div key={qId} className="vb-quest-chip">
                        {q && <SuitBadgeSvg suit={q.suit} size={13} />}
                        <span>{questNameEs(qId)}</span>
                        {q && (
                          <span className="vb-quest-reqs">
                            <ItemIconSvg type={q.requiredItems[0]} size={13} />
                            <ItemIconSvg type={q.requiredItems[1]} size={13} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </aside>
  );
};
