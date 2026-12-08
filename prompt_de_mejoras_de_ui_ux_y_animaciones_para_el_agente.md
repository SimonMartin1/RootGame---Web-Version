# Tareas de Pulido UI/UX, Animaciones y Claridad Visual — Root Web Edition

Por favor, implementá las siguientes mejoras en la interfaz, el flujo de interacción y el sistema de animaciones para que el jugador entienda en todo momento qué ocurre en el tablero sin depender de leer el registro de texto:

---

## Parte A: Correcciones de Flujo e Interfaz

### 1. Unificar la selección de cartas (Eliminar duplicación)
* **Problema actual:** El flujo para elegir cartas está dividido entre una lista de botones en el panel izquierdo, la mano visual inferior y controles flotantes desincronizados.
* **Acción requerida:**
  * Eliminar la lista de botones de cartas en el panel izquierdo. Dejar ese panel exclusivamente para instrucciones textuales y estado de la acción actual.
  * Hacer que toda selección de carta ocurra **directamente haciendo clic en las cartas de la mano inferior**. Al seleccionarse, la carta debe elevarse (`-translate-y-4` o `scale-105`) y mostrar un borde destacado (dorado/naranja).
  * Centralizar el botón de `Confirmar` en un único lugar, sin duplicados.

### 2. Flujo explícito para el Decreto del Nido de Águilas
* **Problema actual:** Al agregar cartas al Decreto en *Amanecer*, no queda claro a qué columna (*Reclutar, Mover, Combatir, Construir*) irá la carta seleccionada.
* **Acción requerida:**
  * Cuando el jugador selecciona 1 (o 2) cartas de su mano inferior para el Decreto, iluminar/habilitar las 4 columnas en el tablero del Nido (`Reclutar`, `Mover`, `Combatir`, `Construir`) como destinos clicables, o mostrar 4 botones explícitos de destino (`+ Reclutar`, `+ Mover`, `+ Combatir`, `+ Construir`) antes de confirmar.

### 3. Eliminar el scrollbar horizontal del mapa
* **Acción requerida:**
  * Aplicar `overflow-hidden` al contenedor padre del mapa.
  * Configurar el `<svg>` del tablero con `viewBox="0 0 1500 1000"`, `preserveAspectRatio="xMidYMid meet"` y clases `w-full h-full select-none` para que escale sin desbordar.

### 4. Ocultar etiquetas de Bosques (`F1`–`F7`) por defecto
* **Acción requerida:**
  * Ocultar los nodos `F1`–`F7` por defecto. Renderizarlos **únicamente** cuando el **Vagabundo** está activo en su turno y se encuentra en una ventana de movimiento válido hacia un bosque (ej. acción *Slip* en Amanecer).

### 5. Diferenciar visualmente "Ruina" de "Reclutador"
* **Acción requerida:**
  * Reemplazar la letra `R` ambigua por los íconos gráficos correspondientes: piedra rota con hiedra para las **Ruinas** y campamento militar para los **Reclutadores** del Marquesado.

### 6. Limpiar la barra inferior derecha y mejorar tipografía
* **Acción requerida:**
  * Eliminar el cuadro de texto `Elegí en el panel o mapa` y reubicar el botón `Deshacer` dentro del panel de estado del turno actual (izquierda) o en la barra superior derecha.
  * Aplicar una fuente serif clásica (`Cinzel` o `Merriweather`) a títulos principales, encabezado de ronda/fase, nombres de facción y números del track de PV, dejando sans-serif (`Inter`/sistema) solo para el log y el chat.

---

## Parte B: Cola de Animaciones y Claridad de Transiciones en Pantalla

Para evitar que las fichas se teletransporten y que los eventos pasen desapercibidos, desacoplá la recepción del nuevo estado del motor de su representación visual:

### 7. Cola Secuencial de Reproducción (`EventPlaybackQueue`)
* **Arquitectura:** Cuando el cliente reciba una actualización con nuevos eventos (`GameEvent[]`), en lugar de renderizar el estado final de golpe, encolarlos y reproducirlos secuencialmente con pausas breves (`400 ms` a `1100 ms` según el tipo de evento) antes de consolidar el tablero definitivo.
* **Control de velocidad:** Agregar en la barra superior un selector discreto de velocidad de animaciones (`1x`, `2x`, `Saltar`) para que los jugadores puedan acelerar o saltar transiciones si lo desean.

### 8. Banner de Cambio de Turno y Fase
* Cada vez que cambia el jugador activo o se transiciona entre `Amanecer`, `Día` y `Atardecer`, mostrar un banner centrado semitransparente durante ~`1000 ms` con el retrato/ícono de la facción y el título de la fase (ej. *"Turno de Nido de Águilas — Día"*).

### 9. Animación de Movimiento y Flecha de Ruta (`MOVE`)
* Al ejecutarse un movimiento de piezas entre dos claros $(A \rightarrow B)$:
  * Dibujar una flecha luminosa sobre el camino entre ambos claros.
  * Interpolar visualmente el meeple/grupo desplazándose desde las coordenadas de $A$ hacia las de $B$ durante ~`450 ms` antes de actualizar los contadores estáticos.

### 10. Panel Flotante de Resolución de Combate (`BATTLE`)
* Al iniciarse un combate, abrir un overlay compacto y claro (sin tapar el claro en conflicto) que muestre paso a paso:
  1. **Bandos:** Atacante vs. Defensor en el claro correspondiente.
  2. **Ventana de Emboscadas:** Mostrar si se jugó o canceló una *Emboscada* (y las bajas inmediatas si aplicó).
  3. **Tirada de Dados:** Animación breve de los 2 dados d4 (`0–3`) mostrando claramente qué dado se asigna a cada bando (indicando si aplica *Guerra de Guerrillas* de la Alianza) y cualquier modificador extra (*Comandante*, *Indefenso*, *Tácticas Brutales*, *Zapadores*, *Armeros*).
  4. **Resultado de Bajas:** Resumen visual de guerreros/edificios retirados y PV ganados antes de cerrar el panel.

### 11. Visor Temporal de Cartas Jugadas / Fabricadas / Interrupciones
* Siempre que un jugador fabrique una carta, active un efecto persistente o dispare una interrupción (*Indignación*, *Hospitales de Campaña*, *Favor*, *Dominación*), mostrar la carta ampliada en un lateral de la pantalla durante ~`1200 ms` acompañada de un subtítulo explicativo (ej. *"Marquesado activó Hospitales de Campaña en Claro 4"*) antes de enviarla al descarte o al área de juego.

### 12. Deltas Flotantes y Marcador de "Última Jugada"
* **Deltas en el tablero:** Cada vez que se agreguen o retiren piezas, madera o puntos en un claro, mostrar un texto flotante que sube y se desvanece (`+1 🪵`, `-2 🐱`, `+1 PV` en dorado).
* **Foco de última acción:** Mantener un anillo pulsante sutil alrededor del último claro modificado por un rival hasta que el jugador local realice su próxima acción, para ubicar inmediatamente dónde ocurrió el último movimiento o ataque.