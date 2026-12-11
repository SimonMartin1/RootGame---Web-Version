import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../store.js';
import autumnBgUrl from '../ui/autumn-bg.webp';
import rootLogoUrl from '../ui/logo.webp';
import marcoFrameUrl from '../ui/marcotablero-frame.webp';
import woodTableBgUrl from '../ui/wood-table-bg.webp';
import { CARD_BACK_URL, getCardArtUrl } from '../ui/cardMeta.js';
import { EYRIE_LEADER_ART, VAGABOND_CHAR_ART } from '../ui/factionCards.js';
import { FACTION_ES } from '../ui/i18n.js';
import { FactionCrestImg } from '../ui/icons.js';
import { CREST_SPRITE } from '../ui/sprites.js';

function preloadImage(url: string): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    const done = () => resolve();
    img.onload = done;
    img.onerror = done;
    img.src = url;
    if (img.complete) {
      resolve();
    }
  });
}

export const GameTransitionOverlay: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const gameId = view?.meta.gameId ?? null;

  const prevGameIdRef = useRef<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState('Preparando el Claro de Otoño...');

  useEffect(() => {
    if (!gameId) {
      prevGameIdRef.current = null;
      setVisible(false);
      setProgress(0);
      return;
    }

    if (prevGameIdRef.current === gameId) return;
    prevGameIdRef.current = gameId;

    setVisible(true);
    setProgress(12);
    setPhaseLabel('Preparando el Claro de Otoño...');

    let cancelled = false;
    const minWaitMs = 1600;
    const maxWaitMs = 3200;
    const startAt = Date.now();

    const viewerHand =
      view?.viewerId && view.players[view.viewerId]?.hand
        ? view.players[view.viewerId]!.hand!
        : [];
    const factionUrls = view
      ? view.turn.order.map((pId) => CREST_SPRITE[view.players[pId]!.faction])
      : [];

    const urls = Array.from(
      new Set([
        rootLogoUrl,
        woodTableBgUrl,
        autumnBgUrl,
        marcoFrameUrl,
        CARD_BACK_URL,
        ...factionUrls,
        ...Object.values(EYRIE_LEADER_ART),
        ...Object.values(VAGABOND_CHAR_ART),
        ...viewerHand.map((cId) => getCardArtUrl(cId)),
      ]),
    );

    let loaded = 0;
    const total = Math.max(1, urls.length);

    const allPreloads = Promise.all(
      urls.map((url) =>
        preloadImage(url).then(() => {
          if (cancelled) return;
          loaded += 1;
          const pct = Math.min(96, Math.round(14 + (loaded / total) * 82));
          setProgress((p) => Math.max(p, pct));
          if (loaded / total >= 0.45) {
            setPhaseLabel('Repartiendo cartas y piezas...');
          }
        }),
      ),
    );

    const finish = () => {
      if (cancelled) return;
      setProgress(100);
      setPhaseLabel('¡Todo listo en el bosque!');
      window.setTimeout(() => {
        if (!cancelled) setVisible(false);
      }, 360);
    };

    const safetyTimer = window.setTimeout(finish, maxWaitMs);

    allPreloads.then(() => {
      if (cancelled) return;
      const elapsed = Date.now() - startAt;
      const remaining = Math.max(0, minWaitMs - elapsed);
      window.setTimeout(() => {
        window.clearTimeout(safetyTimer);
        finish();
      }, remaining);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [gameId]);

  if (!view) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="game-transition-backdrop"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          aria-live="polite"
        >
          <motion.div
            className="game-transition-card"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.32 }}
          >
            <img
              src={rootLogoUrl}
              alt="ROOT — Edición de Mesa"
              className="gtc-logo-img"
              draggable={false}
            />
            <h2 className="gtc-title">{phaseLabel}</h2>

            <div className="gtc-factions-row">
              {view.turn.order.map((pId, idx) => {
                const fac = view.players[pId]!.faction;
                return (
                  <motion.div
                    key={pId}
                    className="gtc-faction-badge"
                    style={{ borderColor: FACTION_ES[fac].color }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 * idx, duration: 0.28 }}
                  >
                    <FactionCrestImg faction={fac} height={46} />
                    <span>{FACTION_ES[fac].name}</span>
                  </motion.div>
                );
              })}
            </div>

            <div className="gtc-progress-track">
              <motion.div
                className="gtc-progress-fill"
                initial={{ width: '10%' }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
