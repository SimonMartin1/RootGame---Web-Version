# Tablero de Facción sobre Mesa — Root Web Edition

Reemplazá el panel lateral izquierdo angosto por una **arquitectura en grilla vertical sobre la mesa de madera**, ubicando el **tablero de facción horizontal apaisado** en la zona inferior y una **barra de decisión de 1 sola fila** en la unión entre el mapa y el tapete de facción, eliminando cualquier solapamiento.

## 1. Arquitectura de Grilla sobre la Mesa (Sin Solapamientos)

Estructurá el viewport principal (`h-screen overflow-hidden`) como una grilla CSS de 4 filas (`grid-rows-[auto_1fr_auto_auto]`) apoyada sobre el fondo de madera (`bg-wood-table`):

1. **Fila 1 (`auto`) — `TopHudBar`:** Barra superior compacta con chips de facciones, track de PV (`0–30`) y controles (`Normal / Compacto / Foco`, velocidad `1x / 2x / Saltar`, `Priv.`, `Guía`, `Salir`).
2. **Fila 2 (`1fr`) — `FramedBoardViewport`:** El mapa dentro del marco de madera tallada, ocupando todo el espacio vertical disponible con soporte de pan & zoom.
3. **Fila 3 (`auto`) — `DecisionActionStrip`:** Franja horizontal de decisión activa apoyada justo entre el borde inferior del marco del mapa y el borde superior del tablero de facción.
4. **Fila 4 (`auto`) — `TabletopFactionMat`:** Tapete de facción horizontal a la izquierda/centro junto al abanico de `Mano` a la derecha, dejando el `Registro / Chat` como un cajón plegable discreto en el borde derecho (`right-0`).

## 2. Barra de Decisión Activa (`DecisionActionStrip`)

* **Puente visual entre mapa y tablero:** Al ubicarse en la unión central sin `position: absolute` flotante, nunca tapa los claros inferiores del mapa ni las columnas del Decreto o las cartas de la mano.
* **Diseño compacto de 1 sola fila:**
  * **Consigna en lenguaje natural:** Ej. *"Amanecer: Elegí 1 o 2 cartas de tu mano y hacé clic en una columna del Decreto"* o *"Deslizarse gratis a un claro o bosque adyacente"*.
  * **Entrada directa como prioridad:** El clic sobre los claros/bosques iluminados del mapa, las cartas de la mano o las columnas del Decreto ejecuta la acción directamente. Las píldoras de opciones en la barra funcionan solo como respaldo compacto (`Claro 1`, `Claro 9`, `Bosque 1-5-2-10`) o para elecciones fuera del mapa (ej. elegir Líder o descartar exceso de mano).
  * **Acciones y controles de turno a la derecha:** Botón principal (`Confirmar` / `Pasar`) acompañado de `Deshacer` (`↩`) y `Bot` (`🤖`) integrados en la misma línea.
* **Comportamiento en turnos rivales / interrupciones:** Cuando el tapete de facción pasa a estado `peek`, la franja de decisión desciende pegada a su borde superior, quedando lista para mostrar de inmediato cualquier interrupción (*Emboscada*, *Indignación*, *Gastar carta*).

## 3. Estética Física y Estados del Tablero (`TabletopFactionMat`)

* **Acabado de cartón troquelado:** Textura de pergamino/color de facción, borde biselado (`border-2 border-[#3b2818]`), sombra proyectada sobre la mesa (`shadow-[0_14px_30px_rgba(0,0,0,0.55)]`) y cabecera ilustrada propia de la facción.
* **Tres estados dinámicos (animados con `motion/react`):**
  1. **Expandido / Protagonista (`expanded`, ~`250 px` de alto):** Activo durante tu turno (o pulsando `B`) para interactuar directamente con las columnas, tracks y cartas.
  2. **Semi-retraído / Peek (`peek`, ~`110 px` de alto):** Se retrae suavemente en turnos rivales o al operar sobre el mapa, dejando visibles las zonas clave (encabezados del Decreto con cartas asomando, retrato del Líder y PV del track).
  3. **Inspección de Rival (`inspecting`):** Al hacer clic en cualquier facción de la barra superior (`MQ`, `ND`, `AL`, `VB`), el tablero desliza mostrando el cartón de esa facción con una cinta superior *"Inspeccionando a [Facción] — Volver a mi tablero"*.

## 4. Implementación Completa: Nido de Águilas (`EyrieBoard`)

Replicar las zonas reales del tablero físico del Nido con interacción directa:

1. **Franja Superior — El Decreto Interactivo (4 Columnas):**
   * Columnas lado a lado: **Reclutar** (*en claro con nido*), **Mover** (*desde claro*), **Combatir** (*en claro*), **Construir** (*en claro gobernado sin nido*).
   * **Cascada de cartas:** Cada carta asignada (incluidos los 2 *Visires Leales* con etiqueta azul pájaro) se apila verticalmente mostrando su solapa de color y título; al pasar el mouse se despliega la carta completa.
   * **Interacción directa:** Durante *Amanecer* (al elegir cartas para el Decreto), las 4 columnas se iluminan como destinos clicables para asignar la carta seleccionada. Durante *Día*, la columna en resolución se resalta con borde dorado activo.
2. **Zona Inferior Derecha — Carta de Líder + Track de 7 Nidos:**
   * **Carta de Líder:** Mostrar la ilustración y nombre del Líder activo en formato vertical (`~110×150 px`) con badge de sus 2 Visires iniciales; al hacer clic permite ver los líderes disponibles/depuestos.
   * **Track de Nidos (`+0` a `+5` PV):** 7 casilleros horizontales. Las fichas de madera de *Nido* no construidas están **apoyadas físicamente** sobre las casillas `+1` a `+5`; a medida que se construyen en el mapa, las fichas desaparecen del track revelando el valor de PV de *Atardecer* (resaltando la casilla revelada más a la derecha) y los íconos de robo de carta extra.
3. **Zona Inferior Izquierda — Pasivas y Alerta de Caos:**
   * Badges compactos para **Señores del Bosque** (empates de control) y **Desdén por el Comercio** (máx. +1 PV al fabricar) con tooltip explicativo.
   * Indicador de **Caos (Turmoil)**: recuadro oscuro con resumen de penalización (*Humilla → Purga → Depón → Descansa*) que emite un pulso ámbar de advertencia si el jugador está por agregar una carta difícil de cumplir en el Decreto.

## 5. Estructura Base para las Otras 3 Facciones

Usar el mismo contenedor `<TabletopFactionMat />` cambiando el cuerpo interior según la facción activa:

* **Marquesado Gatuno (`MarquiseBoard`):**
  * **3 Tracks de Edificios** (*Aserraderos*, *Talleres*, *Reclutadores*) con fichas cuadradas de madera apoyadas encima que descubren los `+PV` e íconos de robo de carta a medida que salen hacia el mapa.
  * Contador visual de **Madera** en reserva, badge de **La Fortaleza** y **Hospitales de Campaña**.
* **Alianza del Bosque (`AllianceBoard`):**
  * **Mazo de Partidarios** boca abajo con contador (boca arriba si es tu tablero, con opción de desplegarlos), **3 ranuras de Bases** (Zorro, Conejo, Ratón) con sus fichas de edificio listos para construir, **Caja de Oficiales** con meeples verdes asignados y track de **10 fichas de Simpatía**.
* **Vagabundo (`VagabondBoard`):**
  * **Carta de Personaje** a la izquierda, **Mochila (Satchel)** central con tokens físicos de objetos (*Espada, Botas, Antorcha, Ballesta, Martillo*) que se giran/oscurecen al agotarse o dañarse, **Tracks laterales** de *Té / Bolsas / Monedas* y **Matriz de Relaciones** abajo.

## 6. Mano de Cartas, Filtrado Visual y Atajos

* **Abanico de Mano (`HandFan`):** Anclado a la derecha del tapete de facción dentro de la Fila 4, con elevación al hacer `hover` (`y: -60, scale: 1.45, zIndex: 50`) para leer el texto completo sin empujar la barra de decisión.
* **Oscurecer cartas no elegibles en decisiones:** Siempre que exista una decisión activa que requiera seleccionar cartas (ej. responder a *Emboscada*, gastar carta por *Indignación*, fabricar un objeto, añadir segunda carta de Pájaro al Decreto o activar una carta persistente), calcular qué cartas de la mano son válidas para esa decisión y **oscurecer y reducir la opacidad de las cartas que no se pueden usar** (`opacity-40 brightness-50 grayscale-[40%] cursor-not-allowed`), resaltando en cambio las válidas (`ring-2 ring-amber-400/80`). Debe seguir permitiéndose el `hover` para leer su texto, pero bloqueando el clic de selección.
* **Atajos de teclado:** `B` para alternar el tapete entre `expanded` y `peek`; `H` para modo *Foco*.