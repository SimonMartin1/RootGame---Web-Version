import React, { useState } from 'react';
import { FACTION_REACH, RECOMMENDED_MIN_REACH, type FactionId } from '@root/engine';
import { FACTION_ES } from '../ui/i18n.js';
import { useGameStore } from '../store.js';
import { FactionPortraitIcon } from '../ui/FactionPortraitIcon.js';
import { AudioSettingsPanel } from './AudioSettingsControl.js';
import autumnMapImage from '../ui/autumn-bg.webp';
import winterMapImage from '../ui/winter.webp';
import mountainMapImage from '../ui/mountain.webp';
import lakeMapImage from '../ui/lake.webp';
import marshMapImage from '../ui/marsh.webp';
import georgeMapImage from '../ui/george.webp';
import marquisePresentation from '../ui/faction-presentations/marquise.jpg';
import eyriePresentation from '../ui/faction-presentations/eyrie.jpg';
import alliancePresentation from '../ui/faction-presentations/alliance.jpg';
import vagabondPresentation from '../ui/faction-presentations/vagabond.jpg';
import riverfolkPresentation from '../ui/faction-presentations/riverfolk.jpg';
import lizardCultPresentation from '../ui/faction-presentations/lizard-cult.jpg';
import corvidPresentation from '../ui/faction-presentations/corvid.jpg';
import undergroundDuchyPresentation from '../ui/faction-presentations/underground-duchy.jpg';
import lordOfHundredsPresentation from '../ui/faction-presentations/lord-of-hundreds.jpg';
import ironKeepersPresentation from '../ui/faction-presentations/iron-keepers.jpg';
import lilypadDiasporaPresentation from '../ui/faction-presentations/lilypad-diaspora.jpg';
import deepwoodBanditsPresentation from '../ui/faction-presentations/deepwood-bandits.jpg';
import twilightCouncilPresentation from '../ui/faction-presentations/twilight-council.jpg';

const FACTION_ENTRIES: Array<{
  id: FactionId;
  tagline: string;
  lore: string;
  playstyle: string;
  difficulty: string;
  abilities: Array<{ name: string; description: string }>;
}> = [
  {
    id: 'MARQUISE',
    tagline: 'Industria, madera y dominio territorial',
    lore: 'Tras la guerra civil entre las aves, el Marquesado llegó desde tierras lejanas para ocupar el vacío de poder. Para la Marquesa, el Bosque es una frontera de recursos: busca industrializarlo con aserraderos, talleres y reclutadores, y consolidar un imperio bajo su estandarte.',
    playstyle: 'Desplegá una fuerza amplia, generá madera y conectá tus claros para construir. Tus edificios aumentan el valor de cada nueva construcción.',
    difficulty: 'Fácil de aprender',
    abilities: [
      { name: 'La Fortaleza', description: 'Solo vos podés colocar piezas en el claro que contiene tu Fortaleza.' },
      { name: 'Hospitales de Campaña', description: 'Cuando retiran tus guerreros, podés descartar una carta del palo del claro para devolverlos a la Fortaleza.' },
      { name: 'Economía de madera', description: 'Los aserraderos producen madera; gastala a través de una ruta de claros gobernados para construir.' },
    ],
  },
  {
    id: 'EYRIE',
    tagline: 'Decretos, expansión y una dinastía bajo presión',
    lore: 'Las orgullosas aves gobernaron el Bosque desde las copas hasta que las intrigas y las luchas por el trono fracturaron su reino. Ahora, desde un claro periférico, buscan reconquistar el territorio nido a nido y restaurar su antiguo esplendor, aunque su propia política pueda derribarlas.',
    playstyle: 'Cada turno sumás órdenes al Decreto y las resolvés en orden. Cuanto más crece tu presencia de Nidos, más puntos obtenés; una orden imposible puede provocar una crisis.',
    difficulty: 'Fácil de aprender · difícil de dominar',
    abilities: [
      { name: 'El Decreto', description: 'Agregá cartas a las órdenes de reclutar, mover, combatir y construir. Debés resolver todas las órdenes posibles.' },
      { name: 'Señores del Bosque', description: 'Gobernás también los claros donde empatás en presencia con otra facción.' },
      { name: 'Turmoil', description: 'Si no podés cumplir una orden, perdés puntos, descartás el Decreto y elegís un nuevo líder.' },
    ],
  },
  {
    id: 'ALLIANCE',
    tagline: 'Simpatía popular, partidarios y rebeliones',
    lore: 'Entre la expansión del Marquesado y el orgullo del Nido, ratones, conejos y zorros empezaron a reunirse en secreto. Así nació una insurgencia que busca devolver el Bosque a quienes lo habitan, ganando simpatía y preparando revueltas populares.',
    playstyle: 'Extendé simpatía para puntuar y reunir partidarios. Aunque empezás con pocas piezas, tus revueltas pueden cambiar quién controla el mapa.',
    difficulty: 'Compleja',
    abilities: [
      { name: 'Indignación', description: 'Quien mueva guerreros o retire simpatía de un claro con tu simpatía debe entregarte una carta de ese palo o mostrarte su mano.' },
      { name: 'Guerra de Guerrillas', description: 'En batalla como defensor usás el dado mayor; el atacante usa el menor.' },
      { name: 'Revueltas', description: 'Gastá partidarios para retirar piezas enemigas y establecer una base con guerreros.' },
    ],
  },
  {
    id: 'VAGABOND',
    tagline: 'Exploración, objetos, misiones y diplomacia',
    lore: 'Mientras los ejércitos chocan, un mapache solitario recorre senderos ocultos y ruinas olvidadas. Forastero y oportunista, el Vagabundo puede forjar su leyenda como héroe, mercenario o bandido, y decidir qué relaciones construye con las facciones.',
    playstyle: 'Recorré ruinas, reuní y repará objetos, completá misiones y decidí con quién cooperar o combatir. Tus objetos preparados determinan cuántas acciones podés hacer.',
    difficulty: 'Intermedia',
    abilities: [
      { name: 'Grácil', description: 'Podés moverte sin importar quién gobierne el claro.' },
      { name: 'Errante y Solitario', description: 'Tu peón no cuenta como guerrero y no puede ser retirado del mapa.' },
      { name: 'Objetos y misiones', description: 'Agotá objetos para realizar acciones. Explorá ruinas y completá misiones para obtener puntos y recompensas.' },
    ],
  },
];

const FACTION_ROSTER: Array<{
  id: string;
  name: string;
  summary: string;
  icon: { x: number; y: number };
  presentation: string;
  lore?: string;
  archetype?: string;
  implementedFaction?: FactionId;
}> = [
  { id: 'marquise', name: 'Marquesado Gatuno', summary: 'Imperio felino: extrae madera para construir edificios.', icon: { x: 274, y: 541 }, presentation: marquisePresentation, implementedFaction: 'MARQUISE' },
  { id: 'eyrie', name: 'Nido de Águilas', summary: 'Aristocracia aviaria: planifica acciones estrictas que debes cumplir.', icon: { x: 675, y: 541 }, presentation: eyriePresentation, implementedFaction: 'EYRIE' },
  { id: 'alliance', name: 'Alianza del Bosque', summary: 'Rebelión de criaturas: organiza revueltas en los claros.', icon: { x: 1075, y: 541 }, presentation: alliancePresentation, implementedFaction: 'ALLIANCE' },
  { id: 'vagabond', name: 'El Vagabundo', summary: 'Aventurero solitario: explora ruinas, cumple misiones y comercia.', icon: { x: 1477, y: 541 }, presentation: vagabondPresentation, implementedFaction: 'VAGABOND' },
  { id: 'riverfolk', name: 'Compañía del Río', summary: 'Comerciantes nutrias: vende servicios y mercancías a otros jugadores.', icon: { x: 332, y: 1058 }, presentation: riverfolkPresentation, archetype: 'Mercaderes fluviales y capitalistas de guerra', lore: 'Cuando estalló la guerra en el Gran Bosque, estas nutrias astutas vieron una oportunidad. Navegan por los ríos centrales y venden información, mercenarios y transporte a cualquier bando que pueda pagarlo: mientras fluyan las ganancias, no importa quién gane.' },
  { id: 'lizard-cult', name: 'Culto de los Lagartos', summary: 'Cultistas lagartos: usa descartes para expandir tus jardines.', icon: { x: 892, y: 1058 }, presentation: lizardCultPresentation, archetype: 'Fanáticos religiosos y profetas de los descartados', lore: 'Llegados de tierras lejanas para predicar la palabra del gran Dragón de Fuego, los lagartos reciben a quienes la guerra dejó al margen. Construyen jardines sagrados y convierten a guerreros enemigos en acólitos, canalizando el odio de las cartas descartadas.' },
  { id: 'corvid', name: 'Conspiración de los Córvidos', summary: 'Espías cuervos: trama complots secretos y engaña a tus rivales.', icon: { x: 1404, y: 1058 }, presentation: corvidPresentation, archetype: 'Espías, saboteadores y maestros del engaño', lore: 'Esta sociedad secreta de cuervos opera mediante el chantaje, los rumores y el sabotaje. Sin grandes ejércitos ni fortalezas, siembra complots ocultos en los claros y obliga a sus rivales a adivinar dónde caerá el próximo golpe.' },
  { id: 'underground-duchy', name: 'El Ducado Subterráneo', summary: 'Reino de topos: excava túneles y convoca ministros para expandirte.', icon: { x: 333, y: 1517 }, presentation: undergroundDuchyPresentation, archetype: 'Reino monárquico de topos y excavadores', lore: 'Debajo de las raíces vive una civilización aristocrática de topos que observa con desdén el caos de la superficie. Convencidos de que sus habitantes no pueden gobernarse, excavan túneles para emerger con sus legiones y anexar el Bosque al Ducado.' },
  { id: 'lord-of-hundreds', name: 'El Señor de los Cientos', summary: 'Señor de las ratas: lidera hordas de saqueadores y quema claros.', icon: { x: 892, y: 1517 }, presentation: lordOfHundredsPresentation, archetype: 'Horda saqueadora y caudillo tiránico', lore: 'Bajo un señor de la guerra despiadado y megalómano, la horda de ratas avanza como un incendio. No busca administrar ni negociar: arrasa claros, acapara objetos y alimenta la furia insaciable de su caudillo.' },
  { id: 'iron-keepers', name: 'Guardianes de Hierro', summary: 'Caballeros tejones: escolta caravanas y recupera reliquias.', icon: { x: 1413, y: 1517 }, presentation: ironKeepersPresentation, archetype: 'Orden de caballeros tejones y buscadores de reliquias', lore: 'Una orden caballeresca de tejones veteranos regresa al Bosque ancestral para recuperar las reliquias perdidas de su orden antes de que caigan en manos indignas. Su disciplina blindada abre camino entre los conflictos.' },
  { id: 'lilypad-diaspora', name: 'Diáspora del Nenúfar', summary: 'Colonos ranas: reclama claros y añade un palo de cartas.', icon: { x: 333, y: 1980 }, presentation: lilypadDiasporaPresentation, archetype: 'Colonos anfibios y cultivo de claros', lore: 'Expulsados de sus pantanos natales, estos colonos ranas buscan un nuevo hogar en los claros húmedos del Gran Bosque. Reivindican territorios y extienden su cultura, incluso incorporando un nuevo palo de cartas a la vida del Bosque.' },
  { id: 'deepwood-bandits', name: 'Granujas del Bosque Profundo', summary: 'Bandidos zorrillos: toma prisioneros y embosca desde el bosque.', icon: { x: 893, y: 1980 }, presentation: deepwoodBanditsPresentation, archetype: 'Bandidos zorrillos y captura de prisioneros', lore: 'Esta hermandad de forajidos zorrillos acecha en los senderos más oscuros. Embosca patrullas desprevenidas y lleva prisioneros a guaridas ocultas en el bosque para pedir rescates.' },
  { id: 'twilight-council', name: 'Consejo del Crepúsculo', summary: 'Murciélagos diplomáticos: celebra asambleas para mediar conflictos.', icon: { x: 1418, y: 1980 }, presentation: twilightCouncilPresentation, archetype: 'Pacificadores murciélagos y diplomacia de asambleas', lore: 'Al caer la tarde, esta orden de murciélagos diplomáticos desciende sobre los claros en disputa. Convoca asambleas forzadas para negociar treguas, redefinir el control de los territorios y mediar entre los bandos.' },
];

const COMBINATIONS: Array<{ players: number; picks: FactionId[][]; highlighted: number[] }> = [
  { players: 2, picks: [['MARQUISE', 'EYRIE'], ['MARQUISE', 'ALLIANCE'], ['EYRIE', 'ALLIANCE'], ['EYRIE', 'VAGABOND']], highlighted: [0] },
  { players: 3, picks: [['MARQUISE', 'EYRIE', 'VAGABOND'], ['MARQUISE', 'EYRIE', 'ALLIANCE'], ['EYRIE', 'ALLIANCE', 'VAGABOND']], highlighted: [0, 1] },
  { players: 4, picks: [['MARQUISE', 'EYRIE', 'ALLIANCE', 'VAGABOND']], highlighted: [0] },
];

const FactionBalanceReference: React.FC = () => (
  <div className="main-guide-grid faction-balance-reference">
    <article className="main-guide-card main-guide-card-wide">
      <h3>Combinaciones recomendadas</h3>
      <p>La estrella señala las combinaciones destacadas en la referencia del juego.</p>
      <div className="main-combination-columns">
        {COMBINATIONS.map(({ players, picks, highlighted }) => (
          <section className="main-combination-group" key={players}>
            <h4>{players} jugadores</h4>
            {picks.map((pick, index) => (
              <div className="main-combination-row" key={pick.join('-')}>
                <span className="main-combination-shortcodes">
                  {pick.map((id) => <b key={id} style={{ color: FACTION_ES[id].color }}>{FACTION_ES[id].short}</b>)}
                </span>
                <span>{pick.map((id) => FACTION_ES[id].name).join(' + ')}</span>
                {highlighted.includes(index) && <b className="main-combination-star" aria-label="Destacada">★</b>}
              </div>
            ))}
          </section>
        ))}
      </div>
    </article>
    <article className="main-guide-card">
      <h3>¿Qué es el alcance (Reach)?</h3>
      <p>Es una medida aproximada de cuánto puede disputar una facción en el mapa. La suma orienta el equilibrio de la mesa; no son puntos de victoria ni una medida de habilidad.</p>
      <div className="reach-reference-list">
        {FACTION_ENTRIES.map(({ id }) => (
          <span key={id}><b style={{ color: FACTION_ES[id].color }}>{FACTION_ES[id].name}</b><strong>{FACTION_REACH[id]}</strong></span>
        ))}
      </div>
      <p>Umbral orientativo: {RECOMMENDED_MIN_REACH[2]} para 2 jugadores, {RECOMMENDED_MIN_REACH[3]} para 3 y {RECOMMENDED_MIN_REACH[4]} para 4 jugadores.</p>
    </article>
  </div>
);

export const FactionCompendium: React.FC = () => {
  const [selected, setSelected] = useState<string | null>(null);

  if (!selected) {
    return (
      <section className="main-library" aria-label="Facciones">
        <div className="main-library-heading">
          <div>
            <span className="library-eyebrow">GALERÍA DEL BOSQUE</span>
            <h2>Facciones</h2>
            <p>Conoce su historia, su estilo de juego y sus habilidades.</p>
            <span className="faction-roster-count">{FACTION_ENTRIES.length} disponibles · {FACTION_ROSTER.length - FACTION_ENTRIES.length} bloqueadas</span>
          </div>
        </div>
        <div className="champion-roster-grid">
          {FACTION_ROSTER.map((entry) => {
            const isImplemented = entry.implementedFaction !== undefined;
            const meta = entry.implementedFaction ? FACTION_ES[entry.implementedFaction] : null;
            return (
              <button
                type="button"
                key={entry.id}
                className={`champion-roster-card ${isImplemented ? 'is-available' : 'is-locked'}`}
                style={meta ? { '--faction-color': meta.color, '--faction-tint': meta.tint } as React.CSSProperties : undefined}
                aria-label={`${entry.name}: ${isImplemented ? 'disponible' : 'bloqueada, ver presentación'}`}
                onClick={() => setSelected(entry.id)}
              >
                <span className="champion-icon-frame">
                  <FactionPortraitIcon crop={entry.icon} className="champion-faction-icon" />
                  {!isImplemented && (
                    <span className="champion-lock-overlay" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="4" y="10" width="16" height="11" rx="2" />
                        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                      </svg>
                    </span>
                  )}
                </span>
                <strong>{entry.name}</strong>
                <span className="champion-roster-summary">{entry.summary}</span>
                <span className="champion-roster-status">{isImplemented ? 'Ver presentación' : 'Bloqueada · Ver'}</span>
              </button>
            );
          })}
        </div>
        <FactionBalanceReference />
      </section>
    );
  }

  const rosterEntry = FACTION_ROSTER.find((entry) => entry.id === selected);
  if (!rosterEntry) return null;
  const faction = rosterEntry.implementedFaction
    ? FACTION_ENTRIES.find((entry) => entry.id === rosterEntry.implementedFaction) ?? null
    : null;
  const meta = rosterEntry.implementedFaction ? FACTION_ES[rosterEntry.implementedFaction] : null;

  return (
    <section className="main-library" aria-label={`Presentación: ${rosterEntry.name}`}>
      <button type="button" className="champion-back-button" onClick={() => setSelected(null)}>
        <span aria-hidden="true">←</span> Volver a las facciones
      </button>
      <article
        className={`faction-dossier faction-dossier-detail ${faction ? '' : 'is-locked'}`}
        style={meta
          ? { '--faction-color': meta.color, '--faction-tint': meta.tint } as React.CSSProperties
          : { '--faction-color': '#847969', '--faction-tint': 'rgba(132, 121, 105, 0.16)' } as React.CSSProperties}
      >
        <figure className="faction-presentation-frame">
          <img src={rosterEntry.presentation} alt={`Presentación ilustrada de ${rosterEntry.name}`} className="faction-presentation-image" />
          {!faction && <figcaption className="faction-presentation-lock">Bloqueada · Aún no implementada</figcaption>}
        </figure>
        {faction && meta ? (
          <>
            <header className="faction-dossier-header">
              <FactionPortraitIcon crop={rosterEntry.icon} className="champion-detail-icon" />
              <div>
                <span className="library-eyebrow">DOSSIER DE FACCIÓN · ALCANCE {FACTION_REACH[faction.id]}</span>
                <h3>{meta.name}</h3>
                <p>{faction.tagline}</p>
                <span className="faction-difficulty">{faction.difficulty}</span>
              </div>
            </header>
            <blockquote className="faction-lore">{faction.lore}</blockquote>
            <section className="faction-dossier-section">
              <h4>Cómo se juega</h4>
              <p>{faction.playstyle}</p>
            </section>
            <section className="faction-dossier-section">
              <h4>Habilidades y reglas propias</h4>
              <div className="faction-ability-list">
                {faction.abilities.map((ability) => (
                  <div className="faction-ability" key={ability.name}>
                    <strong>{ability.name}</strong>
                    <p>{ability.description}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <header className="faction-dossier-header">
              <FactionPortraitIcon crop={rosterEntry.icon} className="champion-detail-icon" />
              <div>
                <span className="library-eyebrow">DOSSIER DE FACCIÓN · PRÓXIMAMENTE</span>
                <h3>{rosterEntry.name}</h3>
                <p>{rosterEntry.archetype}</p>
                <span className="faction-difficulty">Bloqueada · Aún no implementada</span>
              </div>
            </header>
            {rosterEntry.lore && <blockquote className="faction-lore">{rosterEntry.lore}</blockquote>}
            <section className="faction-dossier-section">
              <h4>Presencia en el Bosque</h4>
              <p>{rosterEntry.summary}</p>
            </section>
          </>
        )}
      </article>
    </section>
  );
};
export const MainGameGuide: React.FC = () => (
  <section className="main-library" aria-label="Cómo jugar">
    <div className="main-library-heading">
      <div>
        <span className="library-eyebrow">APRENDE A JUGAR</span>
        <h2>Cómo jugar</h2>
        <p>Una guía breve para orientarte durante la partida.</p>
      </div>
    </div>
    <div className="main-guide-grid main-howto-grid">
      <article className="main-guide-card">
        <h3>El turno y el tablero</h3>
        <p>Cada facción resuelve Amanecer, Día y Atardecer a su manera. Prestá atención al tablero de facción y a la decisión activa: ahí vas a encontrar tus acciones válidas.</p>
        <p>En tu turno, seguí las fases y elegí entre las decisiones disponibles. Las opciones habilitadas reflejan las reglas de tu facción y el estado actual del Bosque.</p>
        <p>El control de un claro depende de la presencia de guerreros y edificios; el Nido también gana los empates. Para conocer acciones particulares, consultá la presentación de cada facción.</p>
      </article>
    </div>
  </section>
);

const GAME_MAPS = [
  { id: 'autumn', name: 'Bosque otoñal', image: autumnMapImage, description: 'Caminos entre claros, bosques frondosos y ríos que cruzan el territorio.', available: true },
  { id: 'winter', name: 'Bosque invernal', image: winterMapImage, description: 'Un paisaje nevado donde los claros y senderos quedan cubiertos por el invierno.', available: false },
  { id: 'lake', name: 'Lago', image: lakeMapImage, description: 'Un gran lago conecta los claros y transforma el centro del Bosque.', available: false },
  { id: 'mountain', name: 'Montaña', image: mountainMapImage, description: 'Pasos elevados y claros aislados entre senderos de montaña.', available: false },
  { id: 'marsh', name: 'Pantano', image: marshMapImage, description: 'Una espesura húmeda atravesada por cursos de agua y claros dispersos.', available: false },
  { id: 'george', name: 'Desfiladero', image: georgeMapImage, description: 'Un escenario de riscos y pasos estrechos que conectan los claros del Bosque.', available: false },
] as const;

export const MapCompendium: React.FC = () => (
  <section className="main-library" aria-label="Mapas">
    <div className="main-library-heading">
      <div>
        <span className="library-eyebrow">EL BOSQUE Y SUS CAMINOS</span>
        <h2>Mapas</h2>
        <p>Explorá los distintos escenarios del Bosque y sus paisajes.</p>
      </div>
    </div>
    <div className="map-gallery-grid">
      {GAME_MAPS.map((map) => (
        <article className={`map-gallery-card ${map.available ? 'is-available' : 'is-coming-soon'}`} key={map.id}>
          <div className="map-gallery-art">
            <img src={map.image} alt={`Ilustración del mapa ${map.name}`} />
            <span className="map-gallery-status">{map.available ? 'Disponible' : 'Próximamente'}</span>
          </div>
          <div className="map-gallery-copy">
            <h3>{map.name}</h3>
            <p>{map.description}</p>
            {!map.available && <span>Las reglas y la partida en este mapa todavía no están implementadas.</span>}
          </div>
        </article>
      ))}
    </div>
  </section>
);

export const FactionMapCompendium: React.FC = () => {
  const [collectionTab, setCollectionTab] = useState<'FACTIONS' | 'MAPS'>('FACTIONS');

  return (
    <div className="faction-map-compendium">
      <div className="segmented-tabs collection-tabs" role="tablist" aria-label="Facciones o mapas">
        <button type="button" role="tab" aria-selected={collectionTab === 'FACTIONS'} className={`seg-tab-btn ${collectionTab === 'FACTIONS' ? 'is-active' : ''}`} onClick={() => setCollectionTab('FACTIONS')}>
          Facciones
        </button>
        <button type="button" role="tab" aria-selected={collectionTab === 'MAPS'} className={`seg-tab-btn ${collectionTab === 'MAPS' ? 'is-active' : ''}`} onClick={() => setCollectionTab('MAPS')}>
          Mapas
        </button>
      </div>
      {collectionTab === 'FACTIONS' ? <FactionCompendium /> : <MapCompendium />}
    </div>
  );
};

export const MainMenuSettings: React.FC = () => {
  const assistantEnabled = useGameStore((state) => state.beginnerAssistantEnabled);
  const setAssistantEnabled = useGameStore((state) => state.setBeginnerAssistantEnabled);

  return (
    <section className="main-library" aria-label="Configuración">
      <div className="main-library-heading">
        <div>
          <span className="library-eyebrow">PERSONALIZÁ TU EXPERIENCIA</span>
          <h2>Configuración</h2>
          <p>Ajustá el sonido y las ayudas para tus partidas.</p>
        </div>
      </div>
      <div className="main-settings-grid">
        <article className="main-guide-card">
          <h3>Sonido</h3>
          <AudioSettingsPanel />
        </article>
        <article className="main-guide-card main-assistant-setting">
          <h3>Asistente para primeras partidas</h3>
          <p>Ofrece consejos contextuales para aprender las reglas y las acciones de tu facción.</p>
          <label className="tb-check main-assistant-toggle">
            <input
              type="checkbox"
              checked={assistantEnabled}
              onChange={(event) => setAssistantEnabled(event.target.checked)}
            />
            <span>{assistantEnabled ? 'Activado' : 'Desactivado'}</span>
          </label>
        </article>
        <article className="main-guide-card">
          <h3>Controles de la mesa</h3>
          <p><kbd>B</kbd> expandir tablero · <kbd>T</kbd> ver dorso · <kbd>F</kbd> voltear tablero · <kbd>H</kbd> modo foco · <kbd>]</kbd> registro · <kbd>M</kbd> fijar mano · <kbd>Espacio</kbd> continuar animación.</p>
          <p>Usá la rueda o arrastrá el mapa para acercar y desplazar la vista.</p>
        </article>
      </div>
    </section>
  );
};
