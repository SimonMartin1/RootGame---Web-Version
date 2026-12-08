# Rediseño del Componente `<RootCard />` — Root Web Edition

Implementá un componente híbrido de cartas que combine **ilustraciones recortadas en `.webp`** con **marcos, iconografía de palos y tipografía nítida en React/Tailwind**, eliminando los espacios vacíos y mejorando la lectura rápida tanto en la mano como durante las animaciones.

---

## 1. Arquitectura de Arte (`artId` compartido)

* **Ruta de assets:** `/public/assets/cards/{artId}.webp` (formato `3:2` o `4:3`, `~320×220 px`).
* **Fallback limpio:** Si un archivo `.webp` todavía no está cargado en `/public/assets/cards/`, mostrar un fondo de pergamino ilustrado con el ícono grande del palo en marca de agua para evitar imágenes rotas (`onError`).
* **Mapeo de ilustraciones únicas del Mazo Base (22 `artId` cubren las 54 cartas):**
  * **Objetos (11):** `craft-boots`, `craft-bag`, `craft-crossbow`, `craft-hammer`, `craft-sword`, `craft-tea`, `craft-coins`, `craft-root-tea`, `craft-protection-racket`, `craft-gently-used-knapsack`, `craft-smugglers-trail` (o reutilizar por ícono de objeto si se simplifica a 7 artes base).
  * **Persistentes (7):** `armorers`, `sappers`, `brutal-tactics`, `royal-claim`, `stand-and-deliver`, `tax-collector`, `command-warren` / `better-burrow-bank` / `cobbler` / `scouting-party` / `codebreakers`.
  * **Inmediatas / Especiales (4):** `ambush` (compartida por las 5 Emboscadas), `favor-fox`, `favor-rabbit`, `favor-mouse`, `dominance` (4 variantes por palo).

---

## 2. Dos Modos de Visualización (`compact` vs `expanded`)

### A. Modo Mano (`variant="compact"`, ~`120×172 px`)
Diseñado para leerse de un vistazo en el dock inferior sin texto minúsculo ilegible:
1. **Cabecera (28 px):** Fondo del color del palo (`Zorro #d95d24`, `Conejo #eab308`, `Ratón #9a6b4c`, `Pájaro #2563eb`), ícono circular del animal a la izquierda y título en serif (`font-serif font-bold text-xs truncate`).
2. **Ventana de Ilustración (55% del alto):** Imagen `<img src={...} className="w-full h-full object-cover" />` enmarcada con borde tinta `#3a2a1d` y leve sombra interior.
3. **Etiqueta de Categoría:** Franja fina indicando el tipo (*Objeto*, *Persistente*, *Inmediata*, *Emboscada*, *Dominación*).
4. **Pie de Fabricación y Recompensa (30 px):**
   * **Izquierda:** Íconos reales de los palos requeridos para fabricar (`Zorro`, `Conejo`, `Ratón` o comodín multicolor) en lugar de puntos vacíos. Si la carta no se fabrica (*Emboscada*, *Dominación*), mostrar su badge específico.
   * **Derecha (si otorga objeto/PV):** Mini-ícono del objeto + badge dorado metálico (`+1 PV`, `+2 PV`, `+3 PV`).

### B. Modo Inspección (`hover` / clic derecho / animación `T2`, ~`240×340 px`)
* Al hacer `hover` en la mano (o mantener presionado en pantalla táctil), la carta se eleva suavemente con **Motion** (`y: -85`, `scale: 1.55`, `zIndex: 50`) sin empujar a las cartas vecinas ni generar scrollbars.
* En este estado ampliado se despliega la **caja de texto completa de reglas** con tipografía legible (`text-xs leading-relaxed`) sobre fondo pergamino claro.

---

## 3. Diferenciación Visual por Tipo de Carta

Aplicar estilos distintivos en el marco según `card.kind`:
* **`item` (Fabricación de Objeto):** Marco pergamino clásico + sello dorado en la esquina inferior derecha con el objeto y los PV.
* **`persistent` (Persistente):** Doble borde interior verde oliva/pizarra y cinta con ícono de infinito/engranaje (*"Efecto continuo"*).
* **`ambush` (¡Emboscada!):** Marco con acento carmesí (`#991b1b`) e ícono de espadas cruzadas en el pie indicando uso exclusivo en combate.
* **`immediate` (Favor / Efecto único):** Marco con acento ámbar y badge de rayo/pergamino (*"Al fabricar"*).
* **`dominance` (Dominación):** Sin costo de fabricación; franja inferior dorada con corona y texto resumido de condición (*"Controlar 3 claros de..."*).

---

## 4. Estados Interactivos en Partida

* **Indicador de "Fabricable ahora" (`canCraft`):** Durante la subfase de Fabricar en Día, si el jugador tiene piezas de fabricación disponibles en los claros requeridos, resaltar el pie de costo de esa carta con un brillo verde/dorado sutil (`ring-2 ring-amber-400`).
* **Cartas no jugables (`isDisabled`):** Cuando una decisión pide un palo o tipo específico (ej. añadir al Decreto o responder a una Emboscada), atenuar las cartas no válidas (`opacity-55 grayscale-[30%]`) manteniendo intacta la opción de inspeccionarlas con `hover`.
* **Vuelo con Motion (`layoutId`):** Asignar `layoutId={`card-${card.uid}`}` para que al jugar una carta hacia el Decreto, Partidarios o el centro de pantalla (animación `T2`), se desplace de forma fluida desde su posición exacta en la mano.