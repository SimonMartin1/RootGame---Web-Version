import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ALL_CLEARING_IDS,
  ALL_FOREST_IDS,
  AUTUMN_MAP,
  type ClearingId,
  type FactionId,
  type ForestId,
  type ItemType,
  type LocationId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import autumnBgUrl from '../ui/autumn-bg.webp';
import marcoFrameUrl from '../ui/marcotablero-frame.webp';
import {
  clearingNum,
  describeForestCompactEs,
  describeForestEs,
  FACTION_ES,
  ITEM_ES,
  SUIT_ES,
} from '../ui/i18n.js';
import { ItemIconSvg } from '../ui/icons.js';
import {
  AUTUMN_CLEARING_COORDS,
  AUTUMN_FOREST_COORDS,
  AUTUMN_FOREST_PATHS,
  AUTUMN_VIEWBOX,
  BoardBuildingSvg,
  BoardMeepleBadgeSvg,
  BoardTokenSvg,
  CLEARING_ELLIPSE,
  ClearingSuitGlyph,
  MapSvgDefs,
} from '../ui/mapSprites.js';
import { TOKEN_SPRITES } from '../ui/sprites.js';
import { audioManager } from '../ui/audio.js';
import { hasBlockingBeat } from '../ui/playback.js';

const SUPPLY_ITEM_TYPES: ItemType[] = [
  'BOOT',
  'BAG',
  'CROSSBOW',
  'HAMMER',
  'SWORD',
  'TEA',
  'COIN',
];

function getLocationCoords(loc: LocationId): { x: number; y: number } {
  if (loc.startsWith('C')) {
    return AUTUMN_CLEARING_COORDS[loc as ClearingId];
  }
  return AUTUMN_FOREST_COORDS[loc as ForestId];
}

function computeRuler(
  view: NonNullable<ReturnType<typeof useGameStore.getState>['view']>,
  cId: ClearingId,
): FactionId | null {
  const cl = view.board.clearings[cId];
  const counts: Record<string, number> = {};
  for (const p of Object.values(view.players)) {
    if (p.faction === 'VAGABOND') continue;
    const w = cl.warriors[p.faction] ?? 0;
    const b = cl.slots.filter((s) => s.kind === 'BUILDING' && s.owner === p.id).length;
    counts[p.id] = w + b;
  }
  const max = Math.max(0, ...Object.values(counts));
  if (max === 0) return null;
  const tied = Object.entries(counts)
    .filter(([, v]) => v === max)
    .map(([id]) => id);
  if (tied.length === 1) return view.players[tied[0]!]!.faction;
  const eyrie = Object.values(view.players).find((p) => p.faction === 'EYRIE');
  if (eyrie && tied.includes(eyrie.id)) return 'EYRIE';
  return null;
}

export const AutumnBoardSvg: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const legalInputs = useGameStore((s) => s.legalInputs);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const floatingDeltas = useGameStore((s) => s.floatingDeltas);
  const lastActionFocus = useGameStore((s) => s.lastActionFocus);
  const highlightedClearingId = useGameStore((s) => s.highlightedClearingId);
  const hoveredLocationId = useGameStore((s) => s.hoveredLocationId);
  const animationSpeed = useGameStore((s) => s.animationSpeed);
  const submitDecision = useGameStore((s) => s.submitDecision);

  const [moveFrom, setMoveFrom] = useState<LocationId | null>(null);
  const [hoveredForest, setHoveredForest] = useState<ForestId | null>(null);

  // Interactive Cursor-Centered Pan & Zoom State (bounded inside wooden table)
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<{ zoom: number; pan: { x: number; y: number } }>({
    zoom: 1,
    pan: { x: 0, y: 0 },
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isSmoothCam, setIsSmoothCam] = useState(false);
  const smoothTimerRef = useRef<number | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const pendingWheelRef = useRef<{ delta: number; dx: number; dy: number } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const triggerSmoothCam = () => {
    setIsSmoothCam(true);
    if (smoothTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(smoothTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      smoothTimerRef.current = window.setTimeout(() => {
        setIsSmoothCam(false);
        smoothTimerRef.current = null;
      }, 240);
    }
  };

  const cancelSmoothCam = () => {
    if (smoothTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(smoothTimerRef.current);
      smoothTimerRef.current = null;
    }
    setIsSmoothCam(false);
  };

  const getMinZoom = () => 1;

  const clampPan = (nextPan: { x: number; y: number }, nextZoom: number) => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return { x: 0, y: 0 };
    const maxX = Math.max(0, (frame.offsetWidth * nextZoom - stage.clientWidth) / 2);
    const maxY = Math.max(0, (frame.offsetHeight * nextZoom - stage.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextPan.x)),
      y: Math.max(-maxY, Math.min(maxY, nextPan.y)),
    };
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelSmoothCam();
      const rect = el.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const rawStep = e.ctrlKey ? -e.deltaY * 0.008 : e.deltaY < 0 ? 0.14 : -0.14;

      if (pendingWheelRef.current) {
        pendingWheelRef.current.delta += rawStep;
        pendingWheelRef.current.dx = dx;
        pendingWheelRef.current.dy = dy;
      } else {
        pendingWheelRef.current = { delta: rawStep, dx, dy };
      }

      if (wheelRafRef.current === null && typeof requestAnimationFrame !== 'undefined') {
        wheelRafRef.current = requestAnimationFrame(() => {
          wheelRafRef.current = null;
          const pending = pendingWheelRef.current;
          pendingWheelRef.current = null;
          if (!pending) return;

          setCam((prev) => {
            const minZ = getMinZoom();
            const nextZoom = Math.min(
              2.6,
              Math.max(minZ, Number((prev.zoom + pending.delta).toFixed(2))),
            );
            if (nextZoom === prev.zoom) return prev;
            const scaleRatio = nextZoom / prev.zoom;
            const nextPan = clampPan(
              {
                x: pending.dx - (pending.dx - prev.pan.x) * scaleRatio,
                y: pending.dy - (pending.dy - prev.pan.y) * scaleRatio,
              },
              nextZoom,
            );
            return { zoom: nextZoom, pan: nextPan };
          });
        });
      }
    };
    const onResize = () => {
      setCam((prev) => {
        const minZ = getMinZoom();
        const nextZoom = Math.max(minZ, prev.zoom);
        return { zoom: nextZoom, pan: clampPan(prev.pan, nextZoom) };
      });
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(el);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      if (wheelRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(wheelRafRef.current);
      }
      if (smoothTimerRef.current !== null) {
        window.clearTimeout(smoothTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setMoveFrom(null);
  }, [view?.meta.seq]);

  if (!view) return null;

  const supplyCounts: Record<ItemType, number> = {
    BOOT: 0,
    BAG: 0,
    CROSSBOW: 0,
    HAMMER: 0,
    SWORD: 0,
    TEA: 0,
    COIN: 0,
    TORCH: 0,
  };
  for (const id of view.zones.craftedItemSupply) {
    const t = view.zones.items[id]?.type;
    if (t) supplyCounts[t] += 1;
  }

  const clickableLocations = new Set<LocationId>();
  const locationToOption = new Map<LocationId, string>();
  const isPlaybackBlocking = hasBlockingBeat(activeBeat, playbackQueue);

  if (!isPlaybackBlocking && legalInputs?.kind === 'CHOOSE_LOCATION') {
    for (const loc of legalInputs.locationIds) clickableLocations.add(loc);
  } else if (!isPlaybackBlocking && legalInputs?.kind === 'CHOOSE_OPTION') {
    for (const optId of legalInputs.optionIds) {
      if (optId.startsWith('REVOLT:') || optId.startsWith('SPREAD:')) {
        const loc = optId.split(':')[1] as LocationId;
        clickableLocations.add(loc);
        locationToOption.set(loc, optId);
      } else if (
        ALL_CLEARING_IDS.includes(optId as ClearingId) ||
        ALL_FOREST_IDS.includes(optId as ForestId)
      ) {
        clickableLocations.add(optId as LocationId);
        locationToOption.set(optId as LocationId, optId);
      }
    }
  } else if (!isPlaybackBlocking && legalInputs?.kind === 'CHOOSE_MOVE') {
    if (!moveFrom) {
      for (const m of legalInputs.allowedMoves) clickableLocations.add(m.from);
    } else {
      clickableLocations.add(moveFrom);
      for (const m of legalInputs.allowedMoves) {
        if (m.from === moveFrom) clickableLocations.add(m.to);
      }
    }
  }

  const handleLocationClick = (loc: LocationId) => {
    if (isPlaybackBlocking) return;
    if (dragRef.current.moved) return;
    if (!clickableLocations.has(loc) || !legalInputs) return;
    audioManager.playSfx('uiClickPrimary');
    if (legalInputs.kind === 'CHOOSE_LOCATION') {
      submitDecision({ kind: 'CHOOSE_LOCATION', locationId: loc });
      return;
    }
    if (legalInputs.kind === 'CHOOSE_OPTION') {
      const optId = locationToOption.get(loc);
      if (optId) submitDecision({ kind: 'CHOOSE_OPTION', optionId: optId });
      return;
    }
    if (legalInputs.kind === 'CHOOSE_MOVE') {
      if (!moveFrom) {
        setMoveFrom(loc);
        return;
      }
      if (moveFrom === loc) {
        setMoveFrom(null);
        return;
      }
      const spec = legalInputs.allowedMoves.find((m) => m.from === moveFrom && m.to === loc);
      if (spec) {
        submitDecision({
          kind: 'CHOOSE_MOVE',
          from: spec.from,
          to: spec.to,
          count: spec.maxCount,
        });
        setMoveFrom(null);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      pinchDistRef.current = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y);
      dragRef.current.active = false;
      setIsDragging(false);
      return;
    }
    if (e.button !== 0) return;
    const stage = stageRef.current;
    const frame = frameRef.current;
    const canPanNow =
      cam.zoom > 1 ||
      (stage !== null &&
        frame !== null &&
        (frame.offsetWidth * cam.zoom > stage.clientWidth + 4 ||
          frame.offsetHeight * cam.zoom > stage.clientHeight + 4));
    if (!canPanNow) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: cam.pan.x,
      origY: cam.pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && stageRef.current) {
      cancelSmoothCam();
      const [p1, p2] = [...pointersRef.current.values()];
      const dist = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y);
      const prevDist = pinchDistRef.current;
      pinchDistRef.current = dist;
      if (prevDist && prevDist > 0) {
        const rect = stageRef.current.getBoundingClientRect();
        const midX = (p1!.x + p2!.x) / 2 - (rect.left + rect.width / 2);
        const midY = (p1!.y + p2!.y) / 2 - (rect.top + rect.height / 2);
        const ratio = dist / prevDist;
        setCam((prev) => {
          const minZ = getMinZoom();
          const nextZoom = Math.min(2.6, Math.max(minZ, Number((prev.zoom * ratio).toFixed(2))));
          const appliedRatio = nextZoom / prev.zoom;
          return {
            zoom: nextZoom,
            pan: clampPan(
              {
                x: midX - (midX - prev.pan.x) * appliedRatio,
                y: midY - (midY - prev.pan.y) * appliedRatio,
              },
              nextZoom,
            ),
          };
        });
      }
      return;
    }

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
      setIsDragging(true);
    }
    if (dragRef.current.moved) {
      cancelSmoothCam();
      const nextPan = clampPan(
        {
          x: dragRef.current.origX + dx,
          y: dragRef.current.origY + dy,
        },
        cam.zoom,
      );
      setCam((prev) => ({ ...prev, pan: nextPan }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    dragRef.current.active = false;
    setIsDragging(false);
    window.setTimeout(() => {
      dragRef.current.moved = false;
    }, 0);
  };

  const resetView = () => {
    triggerSmoothCam();
    setCam({ zoom: 1, pan: { x: 0, y: 0 } });
  };

  const adjustZoom = (delta: number) => {
    triggerSmoothCam();
    setCam((prev) => {
      const minZ = getMinZoom();
      const nextZoom = Math.min(2.6, Math.max(minZ, Number((prev.zoom + delta).toFixed(2))));
      return {
        zoom: nextZoom,
        pan: clampPan(
          {
            x: prev.pan.x * (nextZoom / prev.zoom),
            y: prev.pan.y * (nextZoom / prev.zoom),
          },
          nextZoom,
        ),
      };
    });
  };

  const deltaOffsets = new Map<ClearingId, number>();
  const moveDurSec = animationSpeed === '2x' ? 0.36 : 0.72;
  const isDefaultCam = cam.zoom === 1 && cam.pan.x === 0 && cam.pan.y === 0;

  return (
    <div
      ref={stageRef}
      className={`map-stage full-bleed-map ${cam.zoom >= 1 ? 'can-pan' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onDoubleClick={() => {
        if (!isDefaultCam) resetView();
      }}
    >
      {/* Floating Suministro Global + Mazo / Descarte Pill */}
      <div
        className="map-supply-bar"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="supply-items" title="Suministro global de objetos fabricables en la mesa">
          {SUPPLY_ITEM_TYPES.map((t) => (
            <span
              key={t}
              className={`supply-chip ${supplyCounts[t] === 0 ? 'is-empty' : ''}`}
              title={`${ITEM_ES[t]}: ${supplyCounts[t]} ${supplyCounts[t] === 1 ? 'disponible' : 'disponibles'} para fabricar`}
            >
              <ItemIconSvg type={t} size={17} />
              <span>{supplyCounts[t]}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Subtle Bottom-Right Zoom & Center Screen HUD Pill */}
      <div
        className="map-zoom-hud"
        role="group"
        aria-label="Controles de cámara y zoom"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="zoom-hud-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            adjustZoom(-0.2);
          }}
          title="Alejar zoom"
          aria-label="Alejar zoom"
        >
          −
        </button>
        <span className="zoom-hud-pct" title="Nivel de zoom actual">
          {Math.round(cam.zoom * 100)}%
        </span>
        <button
          type="button"
          className="zoom-hud-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            adjustZoom(0.2);
          }}
          title="Acercar zoom"
          aria-label="Acercar zoom"
        >
          +
        </button>
        <span className="zoom-hud-sep" />
        <button
          type="button"
          className={`zoom-hud-center-btn ${!isDefaultCam ? 'is-active' : ''}`}
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            resetView();
          }}
          title="Centrar y ajustar el tablero en pantalla (o doble clic en el mapa)"
          aria-label="Centrar pantalla"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="5" />
            <line x1="12" y1="2" x2="12" y2="5" />
            <line x1="12" y1="19" x2="12" y2="22" />
            <line x1="2" y1="12" x2="5" y2="12" />
            <line x1="19" y1="12" x2="22" y2="12" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
          </svg>
          <span>Centrar</span>
        </button>
      </div>

      {/* Zoom/Pan Viewport Transform Wrapper + Framed Wooden Tabletop */}
      <div
        className={`map-pan-canvas ${isDragging ? 'is-dragging' : ''} ${
          isSmoothCam ? 'is-smooth-cam' : ''
        }`}
        style={{
          transform: `translate3d(${cam.pan.x.toFixed(1)}px, ${cam.pan.y.toFixed(1)}px, 0) scale(${cam.zoom})`,
        }}
      >
        <div ref={frameRef} className="board-table-frame">
          <div className="board-svg-window">
            <svg
              className="board-svg select-none"
              viewBox={`0 0 ${AUTUMN_VIEWBOX.width} ${AUTUMN_VIEWBOX.height}`}
              preserveAspectRatio="none"
            >
              <MapSvgDefs />

              {/* Illustrated Autumn Map Artwork Background */}
              <image
                href={autumnBgUrl}
                x="0"
                y="0"
                width={AUTUMN_VIEWBOX.width}
                height={AUTUMN_VIEWBOX.height}
                preserveAspectRatio="none"
              />

              <rect
                x="0"
                y="0"
                width={AUTUMN_VIEWBOX.width}
                height={AUTUMN_VIEWBOX.height}
                fill="url(#boardVignette)"
                pointerEvents="none"
              />

              {/* Subtle folding board crease & double gold/cream inner trim */}
              <rect
                x="4"
                y="4"
                width={AUTUMN_VIEWBOX.width - 8}
                height={AUTUMN_VIEWBOX.height - 8}
                fill="none"
                stroke="#d6b67c"
                strokeWidth="4"
                strokeOpacity="0.6"
                pointerEvents="none"
              />
              <rect
                x="10"
                y="10"
                width={AUTUMN_VIEWBOX.width - 20}
                height={AUTUMN_VIEWBOX.height - 20}
                fill="none"
                stroke="#f4ecdc"
                strokeWidth="1.5"
                strokeOpacity="0.4"
                pointerEvents="none"
              />
              <line
                x1={AUTUMN_VIEWBOX.width / 2}
                y1="0"
                x2={AUTUMN_VIEWBOX.width / 2}
                y2={AUTUMN_VIEWBOX.height}
                stroke="#1b120b"
                strokeWidth="3"
                strokeOpacity="0.16"
                pointerEvents="none"
              />
              <line
                x1={AUTUMN_VIEWBOX.width / 2 + 2}
                y1="0"
                x2={AUTUMN_VIEWBOX.width / 2 + 2}
                y2={AUTUMN_VIEWBOX.height}
                stroke="#fef3c7"
                strokeWidth="1.2"
                strokeOpacity="0.14"
                pointerEvents="none"
              />

          {/* Legal Move Route Preview Overlay */}
          {!isPlaybackBlocking && legalInputs?.kind === 'CHOOSE_MOVE' && (
            <g pointerEvents="none">
              {legalInputs.allowedMoves
                .filter((m) => (!moveFrom ? true : m.from === moveFrom))
                .map((m) => {
                  const p1 = getLocationCoords(m.from);
                  const p2 = getLocationCoords(m.to);
                  const isSelectedRoute = Boolean(moveFrom && m.from === moveFrom);
                  return (
                    <g key={`route-${m.from}-${m.to}`}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={isSelectedRoute ? '#facc15' : '#fef08a'}
                        strokeWidth={isSelectedRoute ? 12 : 6}
                        strokeOpacity={isSelectedRoute ? 0.82 : 0.35}
                        strokeLinecap="round"
                      />
                      {isSelectedRoute && (
                        <line
                          className="path-march-flow"
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="#713f12"
                          strokeWidth="4.5"
                          strokeDasharray="12 10"
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  );
                })}
            </g>
          )}

          {/* Forests: Polygons highlighted ONLY when Vagabond can choose a forest (zero raw F1..F7 IDs!) */}
          {ALL_FOREST_IDS.map((fId) => {
            const coords = AUTUMN_FOREST_COORDS[fId];
            const isHighlighted = clickableLocations.has(fId);
            const hasVagabond = view.board.vagabondLocation === fId;
            const isOptionHovered = hoveredLocationId === fId;
            const isHovered = hoveredForest === fId || isOptionHovered;
            const isDimmedChoice = Boolean(hoveredLocationId && hoveredLocationId !== fId);
            if (!isHighlighted && !hasVagabond) return null;

            const forestName = describeForestEs(fId);

            return (
              <g key={fId}>
                {isHighlighted && (
                  <path
                    d={AUTUMN_FOREST_PATHS[fId]}
                    fill={isHovered ? '#fef08a' : '#fde047'}
                    fillOpacity={isHovered ? 0.36 : isDimmedChoice ? 0.06 : 0.14}
                    stroke={isOptionHovered ? '#f59e0b' : '#facc15'}
                    strokeOpacity={isDimmedChoice && !isHovered ? 0.4 : 1}
                    strokeWidth={isHovered ? 5 : 3}
                    strokeDasharray={isOptionHovered ? undefined : '9 6'}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    style={{ cursor: 'pointer', transition: 'fill-opacity 0.15s ease, stroke-opacity 0.15s ease' }}
                    onMouseEnter={() => setHoveredForest(fId)}
                    onMouseLeave={() => setHoveredForest(null)}
                    onClick={() => handleLocationClick(fId)}
                  >
                    <title>{forestName}</title>
                  </path>
                )}

                {isHighlighted && (
                  <g
                    transform={`translate(${coords.x}, ${coords.y - (isHovered ? 34 : 0)})`}
                    pointerEvents="none"
                  >
                    <rect
                      x={isHovered ? -115 : -68}
                      y="-13"
                      width={isHovered ? 230 : 136}
                      height="24"
                      rx="12"
                      fill="#faf4e8"
                      fillOpacity={isHovered ? 0.98 : 0.88}
                      stroke={isHovered ? '#2b241c' : '#ca8a04'}
                      strokeWidth="1.8"
                    />
                    <text x="0" y="3" textAnchor="middle" fill="#2b241c" fontSize="11.5" fontWeight="800">
                      {isHovered ? forestName : describeForestCompactEs(fId)}
                    </text>
                  </g>
                )}

                {hasVagabond && (
                  <g
                    transform={`translate(${coords.x}, ${coords.y})`}
                    onClick={() => handleLocationClick(fId)}
                    style={{ cursor: isHighlighted ? 'pointer' : 'default' }}
                  >
                    <title>{forestName} (Vagabundo)</title>
                    <BoardMeepleBadgeSvg faction="VAGABOND" />
                  </g>
                )}
              </g>
            );
          })}

          {/* 12 Aligned Clearings with Faction Control Rings */}
          {ALL_CLEARING_IDS.map((cId) => {
            const def = AUTUMN_MAP.clearings[cId];
            const cl = view.board.clearings[cId];
            const coords = AUTUMN_CLEARING_COORDS[cId];
            const suitMeta = SUIT_ES[def.suit];
            const isHighlighted = clickableLocations.has(cId);
            const isMoveOrigin = moveFrom === cId;
            const isLastAction = lastActionFocus?.clearingId === cId;
            const isLogFlash = highlightedClearingId === cId;
            const isOptionHovered = hoveredLocationId === cId;
            const isDimmedChoice = Boolean(hoveredLocationId && hoveredLocationId !== cId);
            const ruler = computeRuler(view, cId);
            const hasVagabond = view.board.vagabondLocation === cId;

            const warriorEntries = Object.entries(cl.warriors).filter(([, n]) => (n ?? 0) > 0) as Array<
              [FactionId, number]
            >;

            const tokens: Array<{ kind: 'KEEP' | 'WOOD' | 'SYMPATHY'; count?: number }> = [];
            if ((cl.tokens.MARQUISE_KEEP ?? 0) > 0) tokens.push({ kind: 'KEEP' });
            if ((cl.tokens.MARQUISE_WOOD ?? 0) > 0)
              tokens.push({ kind: 'WOOD', count: cl.tokens.MARQUISE_WOOD });
            if ((cl.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) tokens.push({ kind: 'SYMPATHY' });

            return (
              <g
                key={cId}
                transform={`translate(${coords.x}, ${coords.y})`}
                onClick={() => handleLocationClick(cId)}
                style={{ cursor: isHighlighted ? 'pointer' : 'default' }}
              >
                {/* Transparent hit-target */}
                <ellipse
                  className={isHighlighted ? 'clearing-hit-clickable' : undefined}
                  rx={CLEARING_ELLIPSE.rx}
                  ry={CLEARING_ELLIPSE.ry}
                  fill="rgba(255, 255, 255, 0.001)"
                />

                {/* Faction Control Ring (colorblind-paired with Crown badge) */}
                <ellipse
                  rx={91}
                  ry={77}
                  fill="none"
                  stroke={ruler ? FACTION_ES[ruler].color : suitMeta.color}
                  strokeWidth={ruler ? 4.8 : 2.2}
                  strokeOpacity={ruler ? 0.78 : 0.35}
                  pointerEvents="none"
                >
                  <title>
                    {ruler
                      ? `Claro ${clearingNum(cId)} (${suitMeta.label}) — Gobierna: ${FACTION_ES[ruler].name}`
                      : `Claro ${clearingNum(cId)} (${suitMeta.label}) — Sin gobernante`}
                  </title>
                </ellipse>

                {/* Subtle Last-Action Focus Ring */}
                {isLastAction && !isHighlighted && !isMoveOrigin && !isLogFlash && (
                  <ellipse
                    className="last-action-ring"
                    rx={103}
                    ry={88}
                    fill="none"
                    stroke={lastActionFocus!.color}
                    strokeWidth="4.5"
                    pointerEvents="none"
                  />
                )}

                {/* Log Entry Click Highlight Ring */}
                {isLogFlash && (
                  <ellipse
                    className="log-flash-ring"
                    rx={106}
                    ry={91}
                    fill="rgba(250, 204, 21, 0.16)"
                    stroke="#facc15"
                    strokeWidth="6"
                    pointerEvents="none"
                  />
                )}

                {/* Hovered Decision Option Spotlight */}
                {isOptionHovered && (
                  <g pointerEvents="none">
                    <ellipse
                      rx={102}
                      ry={87}
                      fill="rgba(250, 204, 21, 0.32)"
                      stroke="#f59e0b"
                      strokeWidth="8"
                      filter="url(#vagabondHalo)"
                    />
                    <ellipse
                      className="option-hover-ring"
                      rx={112}
                      ry={96}
                      fill="none"
                      stroke="#fef08a"
                      strokeWidth="3.5"
                    />
                  </g>
                )}

                {/* Outer selection halo when clickable or move origin */}
                {(isHighlighted || isMoveOrigin) && !isOptionHovered && (
                  <ellipse
                    className={isMoveOrigin || isDimmedChoice ? undefined : 'clearing-halo-pulse'}
                    rx={101}
                    ry={86}
                    fill="none"
                    stroke={isMoveOrigin ? '#22c55e' : '#facc15'}
                    strokeWidth={isDimmedChoice ? 4.5 : 6.5}
                    strokeOpacity={isDimmedChoice ? 0.32 : 1}
                    strokeDasharray={isMoveOrigin ? undefined : '12 7'}
                    pointerEvents="none"
                  />
                )}

                {/* Top-right numbered tag */}
                <g transform="translate(62, -59)" filter="url(#pieceShadow)">
                  <rect
                    x="-15.5"
                    y="-14"
                    width="31"
                    height="28"
                    rx="7"
                    fill="#faf4e8"
                    stroke="#2b241c"
                    strokeWidth="2.1"
                  />
                  <text x="0" y="5.5" textAnchor="middle" fill="#2b241c" fontSize="16.5" fontWeight="900">
                    {clearingNum(cId)}
                  </text>
                </g>

                {/* Top-left Ruler crown badge */}
                {ruler && (
                  <g transform="translate(-59, -59)" filter="url(#pieceShadow)">
                    <title>Gobierna este claro: {FACTION_ES[ruler].name}</title>
                    <rect
                      x="-24"
                      y="-14"
                      width="48"
                      height="27"
                      rx="7"
                      fill={FACTION_ES[ruler].color}
                      stroke="#2b241c"
                      strokeWidth="2"
                    />
                    <image
                      href={TOKEN_SPRITES.crown}
                      x="-21"
                      y="-10.5"
                      width="20"
                      height="20"
                      preserveAspectRatio="xMidYMid meet"
                    />
                    <text x="10.5" y="5" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">
                      {FACTION_ES[ruler].short}
                    </text>
                  </g>
                )}

                {/* Building Slots Row */}
                <g transform={`translate(${-(cl.slots.length * 44) / 2 + 1}, -49)`}>
                  {cl.slots.map((slot, idx) => {
                    const ownerFaction =
                      slot.kind === 'BUILDING' ? view.players[slot.owner]?.faction : undefined;
                    return (
                      <g key={idx} transform={`translate(${idx * 44}, 0)`}>
                        <BoardBuildingSvg slot={slot} ownerFaction={ownerFaction} />
                      </g>
                    );
                  })}
                </g>

                {/* Warriors & Vagabond Badges (with Multi-Unit Squad Sprites) */}
                <g transform="translate(0, 11)">
                  {warriorEntries.length === 0 && !hasVagabond ? null : (() => {
                    const totalGroups = warriorEntries.length + (hasVagabond ? 1 : 0);
                    const step = totalGroups >= 3 ? 58 : 74;
                    const groupScale = totalGroups >= 3 ? 0.82 : totalGroups === 2 ? 0.92 : 1;
                    return (
                      <g
                        transform={`translate(${-((totalGroups - 1) * step) / 2}, 0)`}
                      >
                        {warriorEntries.map(([faction, count], idx) => (
                          <g key={faction} transform={`translate(${idx * step}, 0) scale(${groupScale})`}>
                            <BoardMeepleBadgeSvg faction={faction} count={count} />
                          </g>
                        ))}
                        {hasVagabond && (
                          <g transform={`translate(${warriorEntries.length * step}, 0) scale(${groupScale})`}>
                            <BoardMeepleBadgeSvg faction="VAGABOND" />
                          </g>
                        )}
                      </g>
                    );
                  })()}
                </g>

                {/* Tokens Row (Keep / Wood / Sympathy) */}
                {tokens.length > 0 && (
                  <g transform={`translate(${-(tokens.length * 40) / 2 + 20}, 48)`}>
                    {tokens.map((tk, idx) => (
                      <g key={`${tk.kind}-${idx}`} transform={`translate(${idx * 40}, 0)`}>
                        <BoardTokenSvg kind={tk.kind} count={tk.count} />
                      </g>
                    ))}
                  </g>
                )}

                {/* Bottom Suit Medallion */}
                <g transform="translate(0, 80)">
                  <title>Claro de palo {suitMeta.label}</title>
                  <ClearingSuitGlyph suit={def.suit} />
                </g>
              </g>
            );
          })}

          {/* Motion T3 MOVE Arrow + Interpolated Meeple & T4 Staggered Floating Deltas */}
          <g pointerEvents="none">
            {activeBeat?.tier === 'T3' && activeBeat.kind === 'MOVE' && (() => {
              const from = getLocationCoords(activeBeat.from);
              const to = getLocationCoords(activeBeat.to);
              const d = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
              return (
                <g key={activeBeat.id}>
                  <motion.path
                    d={d}
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="13"
                    strokeOpacity="0.65"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: moveDurSec * 0.7, ease: 'easeOut' }}
                  />
                  <motion.path
                    d={d}
                    fill="none"
                    stroke={FACTION_ES[activeBeat.faction].color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    markerEnd="url(#moveArrowHead)"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: moveDurSec * 0.75, ease: 'easeOut' }}
                  />
                  <motion.g
                    initial={{ x: from.x, y: from.y, scale: 0.92, opacity: 0.9 }}
                    animate={{ x: to.x, y: to.y, scale: 1.08, opacity: 1 }}
                    transition={{ duration: moveDurSec, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <circle
                      r="30"
                      fill="#faf4e8"
                      fillOpacity="0.92"
                      stroke={FACTION_ES[activeBeat.faction].color}
                      strokeWidth="3.5"
                    />
                    <BoardMeepleBadgeSvg faction={activeBeat.faction} count={activeBeat.count} />
                  </motion.g>
                </g>
              );
            })()}

            {floatingDeltas.map((delta) => {
              const coords = AUTUMN_CLEARING_COORDS[delta.clearingId];
              const stackIdx = deltaOffsets.get(delta.clearingId) ?? 0;
              deltaOffsets.set(delta.clearingId, stackIdx + 1);
              const yPos = coords.y - 64 - stackIdx * 30;
              const delaySec = (animationSpeed === '2x' ? 0.022 : 0.045) * delta.staggerIndex;
              const durSec = animationSpeed === '2x' ? 0.5 : 1.0;
              return (
                <g key={delta.id} transform={`translate(${coords.x}, ${yPos})`}>
                  <motion.g
                    initial={{ y: 10, opacity: 0, scale: 0.85 }}
                    animate={{ y: -26, opacity: [0, 1, 1, 0], scale: 1 }}
                    transition={{ duration: durSec, delay: delaySec, ease: 'easeOut' }}
                  >
                    <rect
                      x="-63"
                      y="-15"
                      width="126"
                      height="28"
                      rx="14"
                      fill={delta.isVp ? '#fef3c7' : '#faf4e8'}
                      stroke={delta.color}
                      strokeWidth="2.5"
                    />
                    <text
                      x="0"
                      y="4.5"
                      textAnchor="middle"
                      fill={delta.color}
                      fontSize="14.5"
                      fontWeight="900"
                    >
                      {delta.label}
                    </text>
                  </motion.g>
                </g>
              );
            })}
          </g>
            </svg>
          </div>
          <img
            src={marcoFrameUrl}
            alt=""
            className="board-frame-overlay"
            draggable={false}
            decoding="async"
          />
        </div>
      </div>

      {!isPlaybackBlocking && legalInputs?.kind === 'CHOOSE_MOVE' && (
        <div className="map-hint-toast">
          {moveFrom
            ? `Origen: ${
                moveFrom.startsWith('C')
                  ? `Claro ${clearingNum(moveFrom)}`
                  : describeForestEs(moveFrom as ForestId)
              }. Tocá un destino iluminado (o tocá el origen para cancelar).`
            : 'Tip: Hacé clic en el claro de origen y luego en el destino sobre el mapa.'}
        </div>
      )}
    </div>
  );
};
