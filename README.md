# FORMICARIUM — etapa 1 jugable

## Ejecutar
    npm install
    npm run dev      # desarrollo
    npm test         # pruebas del motor
    npm run build    # genera dist/index.html (un solo archivo, funciona sin conexión)

## Estructura
- `src/data/`     especies (con fiabilidad y fuente) y alimentos
- `src/sim/`      reloj, biología, ambiente, IA y feromonas, recursos, genética, Web Worker
- `src/persist/`  IndexedDB (partida + copia horaria y diaria), validación
- `src/render/`   Phaser 3 (solo lee la simulación)
- `src/ui/`       interfaz y gráficas

## Modelo y simplificaciones (no son hechos científicos)
- Biología y ambiente avanzan en pasos fijos de 5 minutos; con la página abierta, el movimiento en pasos de 1 s o menos.
- Durante la ausencia el forrajeo es estadístico (sin trayectorias) y los rastros se reinician.
- La ausencia transcurre a x1 (opcional: a la velocidad elegida). En pausa no pasa nada.
- Desarrollo: grados-día lineal. Mortalidad: salud afectada por hambre, sed, temperatura, aire y enfermedad, más longevidad individual.
- Reparto de nutrientes por reservas colectivas: no se simula cada trofalaxia.
- Velocidad de marcha reducida respecto a la real para poder observar.
- Composición de alimentos, consumos, evaporación y feromonas: valores aproximados.

## Pendiente
- Trofalaxia, alimentación de larvas y acicalamiento animados individualmente.
- Amenazas y defensa activa (la tarea "defensa" solo sitúa obreras en la entrada).
- Excavación y editor de plano (hoy: ampliaciones predefinidas en `world.ts`).
- Varias reinas, vuelo nupcial, fundación por parasitismo/gemación en Formica.
- Pocos eventos de apareamiento: la reina tiene un único macho fundador.
- Editor de parámetros de especie en la interfaz (hoy se editan en `species.ts`).
- Revisar los datos de especies con literatura revisada por pares.
