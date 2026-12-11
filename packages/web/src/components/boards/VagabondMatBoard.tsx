import React from 'react';
import {
  BASE_QUESTS,
  VAGABOND_CHARACTERS,
  type ItemType,
  type PlayerView,
  type QuestId,
  type VagabondCharacterId,
  type VagabondRelationship,
} from '@root/engine';
import { useGameStore } from '../../store.js';
import { audioManager } from '../../ui/audio.js';
import { VAGABOND_CHAR_ART, VAGABOND_CHAR_CARD_COPY } from '../../ui/factionCards.js';
import { CHARACTER_ES, FACTION_ES, ITEM_ES, questNameEs, RELATIONSHIP_ES } from '../../ui/i18n.js';
import { FactionCrestImg, FactionMeepleSvg, ItemIconSvg, SuitBadgeSvg } from '../../ui/icons.js';
import { rectFromEl, type MatCardPreview } from './matTypes.js';

interface VagabondMatBoardProps {
  view: PlayerView;
  mode: 'expanded' | 'peek';
  onHoverCard: (preview: MatCardPreview | null) => void;
  onInspectQuest: (questId: QuestId) => void;
  onInspectCharacter: () => void;
}

const REL_LEVELS: Array<{ key: VagabondRelationship; label: string }> = [
  { key: 'INDIFFERENT', label: 'Indif.' },
  { key: 'LEVEL_1', label: '+1' },
  { key: 'LEVEL_2', label: '+2' },
  { key: 'ALLIED', label: 'Aliado' },
];

export const VagabondMatBoard: React.FC<VagabondMatBoardProps> = ({
  view,
  mode,
  onHoverCard,
  onInspectQuest,
  onInspectCharacter,
}) => {
  const hoveredSetupOptionId = useGameStore((s) => s.hoveredSetupOptionId);
  const vb = view.factions.vagabond;
  if (!vb) return null;

  const vbPlayer = Object.values(view.players).find((p) => p.faction === 'VAGABOND');
  const isCharChoice = view.pendingDecision?.reason === 'SETUP_VAGABOND_CHARACTER';
  const previewCharId: VagabondCharacterId | null =
    !vb.character &&
    isCharChoice &&
    hoveredSetupOptionId &&
    hoveredSetupOptionId in VAGABOND_CHARACTERS
      ? (hoveredSetupOptionId as VagabondCharacterId)
      : null;

  const realEntries = Object.entries(vb.items);
  const isPreviewItems = !vb.character && previewCharId !== null && realEntries.length === 0;

  interface DisplayItem {
    id: string;
    type: ItemType;
    zone: 'TRACK' | 'SATCHEL' | 'DAMAGED';
    status: 'READY' | 'EXHAUSTED';
    isPreview?: boolean;
  }

  const displayItems: DisplayItem[] = isPreviewItems
    ? VAGABOND_CHARACTERS[previewCharId].startingItems.map((type, idx) => ({
        id: `preview-${previewCharId}-${idx}`,
        type,
        zone: type === 'TEA' || type === 'BAG' || type === 'COIN' ? 'TRACK' : 'SATCHEL',
        status: 'READY',
        isPreview: true,
      }))
    : realEntries
        .map(([id, st]) => {
          const t = view.zones.items[id]?.type;
          return t ? { id, type: t, zone: st.zone, status: st.status } : null;
        })
        .filter((x): x is DisplayItem => x !== null);

  const trackItems = displayItems.filter((it) => it.zone === 'TRACK');
  const bagItems = displayItems.filter((it) => it.zone !== 'TRACK');
  const readyInBagCount = bagItems.filter(
    (it) => it.status === 'READY' && it.zone !== 'DAMAGED',
  ).length;
  const exhaustedInBagCount = bagItems.filter(
    (it) => it.status === 'EXHAUSTED' && it.zone !== 'DAMAGED',
  ).length;
  const damagedCount = displayItems.filter((it) => it.zone === 'DAMAGED').length;

  const readyCounts: Partial<Record<ItemType, number>> = {};
  for (const it of displayItems) {
    if (it.zone !== 'DAMAGED' && it.status === 'READY') {
      readyCounts[it.type] = (readyCounts[it.type] ?? 0) + 1;
    }
  }

  const trackGroups = (
    [
      { type: 'TEA', hint: '+2 refr.' },
      { type: 'BAG', hint: '+2 cap.' },
      { type: 'COIN', hint: '+1 carta' },
    ] as const
  ).map((g) => ({
    ...g,
    items: trackItems.filter((it) => it.type === g.type),
  }));

  if (mode === 'peek') {
    return (
      <div className="mat-peek-panoramic">
        <div className="mat-peek-brand">
          <FactionCrestImg faction="VAGABOND" height={34} />
          <div className="mpb-text">
            <strong className="mat-gilt-title">VAGABUNDO</strong>
            <span>
              {vbPlayer?.vp !== null && vbPlayer ? `${vbPlayer.vp} PV` : 'Coalición'}
            </span>
          </div>
        </div>

        <div className="mat-peek-pills-row">
          {vb.character && (
            <button
              type="button"
              className="mat-peek-leader-pill"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                onInspectCharacter();
              }}
            >
              <img src={VAGABOND_CHAR_ART[vb.character]} alt="" className="mpl-thumb" />
              <span>{CHARACTER_ES[vb.character]}</span>
            </button>
          )}
          <div className="mat-peek-stat-pill">
            <span>Mochila:</span>
            <strong>{readyInBagCount} listos</strong>
            {damagedCount > 0 && <span className="vb-dmg-tag">· {damagedCount} dañ.</span>}
          </div>
          {trackGroups.map((g) => (
            <div key={g.type} className="mat-peek-stat-pill">
              <ItemIconSvg type={g.type} size={14} />
              <strong>{g.items.length}</strong>
            </div>
          ))}
          <div className="mat-peek-stat-pill" title="Misiones activas disponibles para completar">
            <span>Misiones:</span>
            <strong>{vb.activeQuests.length}</strong>
          </div>
        </div>
      </div>
    );
  }

  const displayCharId = vb.character ?? previewCharId;
  const charCopy = displayCharId ? VAGABOND_CHAR_CARD_COPY[displayCharId] : null;
  const relEntries = Object.entries(vb.relationships);

  return (
    <div className="panoramic-eyrie-grid">
      {/* Left: Crest Banner + Warm Parchment Character Card & Special Ability Plaque */}
      <div className="mat-left-column">
        <div className="mat-crest-banner">
          <FactionCrestImg faction="VAGABOND" height={34} />
          <strong className="mat-gilt-title">VAGABUNDO</strong>
          {vbPlayer && (
            <span className="mat-gilt-vp">
              {vbPlayer.vp !== null ? `${vbPlayer.vp} PV` : 'Coal.'}
            </span>
          )}
        </div>

        <div className="mat-parchment-plaque eyrie-leader-passives-plaque">
          <div className="elpp-leader-col">
            <span className="plaque-subhead">Personaje</span>
            {displayCharId ? (
              <button
                type="button"
                className={`eyrie-framed-leader-btn ${isPreviewItems ? 'is-preview' : ''}`}
                onClick={() => {
                  if (!vb.character) return;
                  audioManager.playSfx('uiClickSecondary');
                  onInspectCharacter();
                }}
                onMouseEnter={(e) => {
                  onHoverCard({
                    kind: 'CHARACTER',
                    characterId: displayCharId,
                    rect: rectFromEl(e.currentTarget),
                  });
                }}
                onMouseLeave={() => onHoverCard(null)}
                title={
                  isPreviewItems
                    ? `Vista previa de ${CHARACTER_ES[displayCharId]}`
                    : 'Clic para inspeccionar carta de Personaje'
                }
              >
                <img src={VAGABOND_CHAR_ART[displayCharId]} alt="" className="eflb-img" />
                {isPreviewItems && <span className="eflb-preview-tag">Vista previa</span>}
                <div className="eflb-foot">
                  <strong>{CHARACTER_ES[displayCharId]}</strong>
                  <span>{charCopy?.specialName}</span>
                </div>
              </button>
            ) : (
              <div
                className="vb-char-empty-slot"
                title="Seleccioná una carta de personaje sobre la mesa o barra superior"
              >
                <FactionMeepleSvg faction="VAGABOND" size={28} />
                <span>Elegí un personaje arriba</span>
              </div>
            )}
          </div>

          <div className="elpp-passives-col">
            <span className="plaque-subhead">Habilidad y Rasgos</span>
            <div className="vb-special-card">
              <div className="vb-special-head">
                <ItemIconSvg type="TORCH" size={15} />
                <strong>{charCopy ? charCopy.specialName : 'Antorcha'}</strong>
              </div>
              <p className="vb-special-copy">
                {charCopy
                  ? charCopy.rule
                  : 'Elegí un personaje arriba para ver su habilidad especial.'}
              </p>
            </div>
            <div className="vb-passives-mini">
              <span title="Movete sin importar quién gobierne el claro">
                <strong>Grácil:</strong> Movete sin gobernar
              </span>
              <span title="Tu peón no es un guerrero ni puede ser retirado del mapa">
                <strong>Solitario:</strong> Peón irremplazable
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Center: Satchel + Tea/Bag/Coin Physical Tracks + Active Quests + Relationships Board */}
      <div className="mat-center-column">
        <div className="mat-ornate-title">
          <span className="mot-line" />
          <strong>MOCHILA, TRACKS, MISIONES Y RELACIONES</strong>
          <span className="mot-line" />
        </div>

        <div className="vb-center-grid">
          <div className="mat-parchment-plaque vb-satchel-plaque">
            <div className="wa-zone-head">
              <span className="plaque-subhead">
                Mochila ({bagItems.length} obj.{isPreviewItems ? ' · prev.' : ''})
              </span>
              <span className="muted-note">
                {readyInBagCount} listos · {exhaustedInBagCount} agot.
                {damagedCount > 0 ? ` · ${damagedCount} dañ.` : ''}
              </span>
            </div>
            <div className="vb-satchel-grid">
              {bagItems.length === 0 ? (
                <span className="muted-note">Sin objetos en mochila</span>
              ) : (
                bagItems.map((it) => {
                  const stateLabel =
                    it.zone === 'DAMAGED'
                      ? 'Dañado'
                      : it.status === 'READY'
                        ? 'Listo'
                        : 'Agotado';
                  const stateCls =
                    it.zone === 'DAMAGED'
                      ? 'is-damaged'
                      : it.status === 'READY'
                        ? 'is-ready'
                        : 'is-exhausted';
                  return (
                    <div
                      key={it.id}
                      className={`vb-satchel-token ${stateCls} ${it.isPreview ? 'is-preview' : ''}`}
                      title={`${ITEM_ES[it.type]}: ${stateLabel}`}
                    >
                      <ItemIconSvg type={it.type} size={22} />
                      <span className="vst-badge">{stateLabel[0]}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mat-parchment-plaque vb-tracks-plaque">
            <span className="plaque-subhead">Té · Bolsas · Monedas</span>
            <div className="vb-tracks-rows">
              {trackGroups.map((slot) => (
                <div key={slot.type} className="vb-track-line">
                  <div>
                    <span className="vst-label">{ITEM_ES[slot.type]}</span>
                    <span className="vst-hint">{slot.hint}</span>
                  </div>
                  <div className="vst-slots-3">
                    {[0, 1, 2].map((idx) => {
                      const item = slot.items[idx];
                      return (
                        <div
                          key={idx}
                          className={`vb-track-slot ${
                            item
                              ? item.status === 'READY'
                                ? 'is-filled'
                                : 'is-filled is-exhausted'
                              : 'is-empty'
                          } ${item?.isPreview ? 'is-preview' : ''}`}
                          title={
                            item
                              ? `${ITEM_ES[slot.type]} (${
                                  item.status === 'READY' ? 'Listo' : 'Agotado'
                                })`
                              : `Espacio de ${ITEM_ES[slot.type]} disponible`
                          }
                        >
                          {item ? (
                            <ItemIconSvg type={slot.type} size={18} />
                          ) : (
                            <span className="vb-slot-ghost">
                              <ItemIconSvg type={slot.type} size={14} />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mat-parchment-plaque vb-quests-plaque">
            <div className="wa-zone-head">
              <span className="plaque-subhead">Misiones Activas ({vb.activeQuests.length})</span>
              <span className="muted-note" title="Misiones completadas por palo (Zorro · Conejo · Ratón)">
                Comp.: Z {vb.completedQuests.FOX} · C {vb.completedQuests.RABBIT} · R{' '}
                {vb.completedQuests.MOUSE}
              </span>
            </div>
            <div className="vb-quests-list">
              {vb.activeQuests.length === 0 ? (
                <span className="muted-note">Sin misiones disponibles</span>
              ) : (
                vb.activeQuests.map((qId) => {
                  const qDef = BASE_QUESTS.find((item) => item.id === qId);
                  const needed: Partial<Record<ItemType, number>> = {};
                  if (qDef) {
                    for (const req of qDef.requiredItems) {
                      needed[req] = (needed[req] ?? 0) + 1;
                    }
                  }
                  const hasAllReady = qDef
                    ? Object.entries(needed).every(
                        ([itType, reqCount]) =>
                          (readyCounts[itType as ItemType] ?? 0) >= (reqCount ?? 0),
                      )
                    : false;

                  return (
                    <button
                      key={qId}
                      type="button"
                      className={`vb-quest-ticket ${hasAllReady ? 'is-ready-quest' : ''}`}
                      onClick={() => {
                        audioManager.playSfx('uiClickSecondary');
                        onInspectQuest(qId);
                      }}
                      onMouseEnter={(e) =>
                        onHoverCard({
                          kind: 'QUEST',
                          questId: qId,
                          rect: rectFromEl(e.currentTarget),
                        })
                      }
                      onMouseLeave={() => onHoverCard(null)}
                      title={`Pasá el cursor o hacé clic para ver detalle de ${questNameEs(qId)}`}
                    >
                      {qDef && <SuitBadgeSvg suit={qDef.suit} size={15} />}
                      <span className="vb-qt-name">{questNameEs(qId)}</span>
                      {qDef && (
                        <span
                          className="vb-qt-reqs"
                          title={`Requiere: ${qDef.requiredItems
                            .map((req) => ITEM_ES[req])
                            .join(' + ')}`}
                        >
                          {qDef.requiredItems.map((req, idx) => (
                            <ItemIconSvg key={`${req}-${idx}`} type={req} size={14} />
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Physical Relationships Matrix: Hostil Box (Left) + Indif / +1 / +2 / Aliado Columns (Right) */}
        <div className="mat-parchment-plaque vb-rel-board">
          <div className="vb-rel-hostile-box" title="Hostil: gastás +1 Bota al entrar a claros de esta facción">
            <span className="vbr-col-head is-hostile">Hostil</span>
            <div className="vbr-badges">
              {relEntries
                .filter(([, rel]) => rel === 'HOSTILE')
                .map(([pId]) => {
                  const fac = view.players[pId]!.faction;
                  return (
                    <span
                      key={pId}
                      className="vbr-fac-chip"
                      style={{ background: FACTION_ES[fac].color }}
                      title={`${FACTION_ES[fac].name}: ${RELATIONSHIP_ES.HOSTILE}`}
                    >
                      {FACTION_ES[fac].short}
                    </span>
                  );
                })}
            </div>
          </div>

          <div className="vb-rel-columns">
            {REL_LEVELS.map((lvl) => (
              <div key={lvl.key} className="vb-rel-col">
                <span className="vbr-col-head">{lvl.label}</span>
                <div className="vbr-badges">
                  {relEntries
                    .filter(([, rel]) => rel === lvl.key)
                    .map(([pId]) => {
                      const fac = view.players[pId]!.faction;
                      return (
                        <span
                          key={pId}
                          className="vbr-fac-chip"
                          style={{ background: FACTION_ES[fac].color }}
                          title={`${FACTION_ES[fac].name}: ${RELATIONSHIP_ES[lvl.key]}`}
                        >
                          {FACTION_ES[fac].short}
                        </span>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
