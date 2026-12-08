# Plan de Refactor UI/UX, Layout y Animaciones — Root Web Edition

Implementá las siguientes mejoras en orden de prioridad. El objetivo es maximizar el área visible del mapa, unificar las decisiones en una sola superficie, corregir bugs de estado/UI detectados y reemplazar las transiciones actuales por un sistema de animaciones basado en **Motion (`motion/react`)** con cola por niveles.

---

## Fase 1: Arreglos Rápidos y Bugs de Estado (Prioridad Alta)

1. **Corregir scrolls por su causa real (no solo ocultarlos):**
   * **Columna izquierda:** Eliminar el scroll horizontal aplicando `min-width: 0` en hijos flex, `flex-wrap` en encabezados y botones de solo-ícono con tooltip para *Deshacer* y *Bot* (evitar que el título de facción se corte en 3 líneas).
   * **Bandeja de cartas inferior:** Quitar el scroll vertical y evitar que las cartas se corten abajo. Renderizarlas en abanico/solapadas (`-ml-6` dinámico según cantidad, incluso si supera 5 cartas) con elevación al hover (`hover:-translate-y-6 hover:scale-110 z-50`).
   * **Log de partida:** Corregir el orden de auto-scroll (mostrar siempre lo más reciente), agrupar eventos repetitivos (ej. *"Colocó 1 guerrero en 11 claros"* en lugar de 11 líneas sueltas; quitar `"(s)"`) y asegurarse de que el Setup emita `PLACE` y no `RECRUIT`. Agregar separadores de turno/fase y highlight de claros al hacer clic en una entrada.

2. **Sincronizar el panel "Tablero" y renderizar el Vagabundo:**
   * Hacer que el panel izquierdo *"Tablero"* muestre siempre la facción del jugador activo (o la facción seleccionada en la barra superior), no fijo en el Marquesado.
   * Reemplazar texto plano por **tracks visuales** (ej. Marquesado: mostrar columnas con costo en madera y PV del próximo edificio; Nido: columnas del Decreto; Alianza: track de Simpatía y Oficiales).
   * **Vagabundo:** Asegurar que en *Amanecer* y durante todo su turno se rendericen su personaje elegido, objetos (`READY / EXHAUSTED / DAMAGED`), tracks de Té/Bolsa/Moneda, matriz de relaciones y misiones activas.

3. **Test de invariante de cartas (Verificar posible bug de conteo):**
   * Agregar un test automatizado que verifique tras cada acción que la conservación total del mazo sea exacta: `mazo + descarte + manos + partidarios + decreto + enJuego + removidas === 54` (o `50` en partidas de 2 jugadores).

---

## Fase 2: Espacio de Mapa, HUD Mínimo y Decisión Única

4. **Mapa Full-Bleed y Paneles Plegables:**
   * Hacer que el mapa `<svg viewBox="0 0 1500 1000" preserveAspectRatio="xMidYMid meet">` ocupe el **100% del viewport** con pan/zoom (rueda, arrastre y botón *"Ajustar"*).
   * Los paneles laterales flotan sobre los bordes con 3 modos persistidos en `localStorage`: **Normal**, **Compacto** (rieles con íconos) y **Foco** (solo mapa + HUD mínimo). Atajos: `H` (alternar foco), `[` / `]` (plegar paneles), `M` (mano).
   * **Regla estricta:** Lo necesario para actuar **nunca se pliega**. Mantener siempre visible el HUD mínimo: jugador activo + fase (unificar en un solo indicador principal, sin repetirlo en 4 lugares), PV y la barra flotante de **decisión pendiente**.
   * Mano en modo *peek* (asoma por abajo y sube con hover/foco o cuando la decisión requiere cartas).

5. **Unificar la Decisión en una Sola Superficie:**
   * **Problema a resolver:** No dividir una misma decisión entre el panel izquierdo y la bandeja inferior derecha.
   * **Solución:** Usar **una única barra flotante compacta** para la decisión pendiente (que nunca tape el claro en conflicto) y priorizar el **clic directo sobre el mapa o sobre las cartas de la mano** como entrada principal, dejando la lista de botones como respaldo accesible.
   * **Decreto del Nido:** Al seleccionar 1 o 2 cartas de la mano en Amanecer, iluminar las 4 columnas (`Reclutar`, `Mover`, `Combatir`, `Construir`) como destinos clicables directos.
   * **Bosques y Contexto:** Ocultar IDs internos (`F1`–`F7`); mostrar nombres descriptivos (*"Bosque entre 4, 8 y 12"*) y resaltar el polígono del bosque al hacer hover, mostrándolos solo cuando el Vagabundo pueda moverse a un bosque. Mostrar palo del claro y ocupación en opciones de movimiento.

6. **Legibilidad del Mapa y Piezas:**
   * **Anillos de control:** Dibujar un borde/aro del color de la facción controladora alrededor de cada claro.
   * **Peón del Vagabundo:** Hacerlo más grande y con halo destacado para que no se pierda entre guerreros.
   * **Agrupación y claridad:** Mostrar íconos de Ruina vs. Reclutador (sin letras `R` ambiguas), agrupar guerreros por facción con contador grande + forma/sigla (`MQ/ND/AL/VB`) para daltonismo, y agregar tooltips explicativos en íconos de suministro, casillas 10/20 del track de PV y etiquetas de estado (ej. *"Despejado"*).

---

## Fase 3: Sistema de Animaciones con Motion (`motion/react`)

Instalar **`motion`** y construir una **cola de reproducción alimentada por eventos del motor** (nunca por diff de estados) que respete el selector de velocidad (`1x / 2x / Saltar`) y `prefers-reduced-motion`.

7. **Reglas de la Cola de Eventos:**
   * **No bloquear el input:** El estado lógico se actualiza al instante; la animación es solo visual. Si existe una `PendingDecision`, mostrarla de inmediato sin esperar `onComplete` (usar timeouts máximos de seguridad).
   * **Coalescencia:** Agrupar ráfagas idénticas (ej. 11 colocaciones en el setup) en una única animación con *stagger* de `35 ms`.
   * **Privacidad:** Mostrar cara visible solo en cartas públicas/jugadas; usar dorso en robos privados o Partidarios.
   * Animar exclusivamente con `transform` y `opacity` (aceleración GPU).

8. **Jerarquía de Niveles (T1 a T5):**
   * **T1 — Cinemático (`800–1100 ms`, salteable con clic/Espacio):** Inicio de turno, *Crisis* del Nido, *Revuelta* de la Alianza, *Dominación* y Victoria. Banda horizontal con color/escudo de facción y atenuación del tablero al `35%`. Omitir en modo *Saltar* y en turnos de bot a `2x`.
   * **T2 — Carta (`1000–1400 ms`):** Al fabricar o activar cartas/interrupciones (*Emboscada*, *Armeros*, *Zapadores*, *Favor*, *Indignación*, *Hospitales de Campaña*), usar `layoutId` / `AnimatePresence` para volar la carta al centro ampliada (`1.5x`) con subtítulo de contexto y enviarla luego a su destino.
   * **T3 — Tablero Local (`200–500 ms`, sin atenuar pantalla):**
     * *Movimiento (`MOVE`):* Trazar flecha luminosa en el camino (`pathLength`) y deslizar el meeple desde el claro origen al destino con `useAnimate()`.
     * *Combate (`BATTLE`):* Panel flotante compacto junto al claro en conflicto mostrando Emboscadas, tirada de 2d4 (indicando *Guerra de Guerrillas* o modificadores) y retiro de bajas.
   * **T4 — Micro (`300–500 ms`, en paralelo):** Números flotantes (`+1 PV`, `-2 🐱`, `+1 🪵`) subiendo hacia el track o desapareciendo, más un anillo pulsante sutil en el último claro modificado por un rival.
   * **T5 — Silencioso:** Resto de ajustes menores van directo al log sin animación en mapa.