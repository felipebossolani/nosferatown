# Nosferatown

[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/)

[English](README.md) · [Português](README.pt-BR.md)

![Nosferatown](og.png)

**[Abrir Nosferatown](https://felipebossolani.github.io/nosferatown/?lang=es)**

Un pueblo de vampiros que se construye solo con Wave Function Collapse y cobra vida cuando la sangre corre por sus canales. Es un juguete, no un juego: sin puntos, vidas ni objetivos.

El motor está escrito en [Blood](https://github.com/anomalyco/blood), fijado en la versión **0.0.28**, y funciona como WebAssembly en un Web Worker. El dibujo, el sonido y las opciones para compartir son JavaScript puro, sin dependencias.

## Cómo jugar con él

- Toca una pieza para rehacerla junto con lo que la rodea.
- Pinta un canal, una casa, un parque o una torre. El pueblo se adapta o te explica por qué no puede.
- Pausa, avanza paso a paso, cambia la velocidad, deshaz las últimas 20 ediciones o mira cuántas opciones le quedan a cada pieza.
- Comparte un enlace o una imagen. El mismo enlace siempre muestra el mismo pueblo.

## Opciones del enlace

- `seed`: el pueblo, por ejemplo `?seed=BELL`
- `size`: `16x16` o `10x16`
- `edits`: tus cambios, que añade la página
- `lang`: `en`, `pt-BR` o `es`
- `record=1`: oculta la interfaz y muestra una construcción completa con la sangre corriendo

## Cómo ejecutarlo

El motor compilado ya está en el repositorio, así que basta con Node 22:

```sh
npm start
```

## Compilar y probar

Para compilar hacen falta Blood 0.0.28, clang 16+ y wasm-ld. Las pruebas de la página usan Google Chrome (define `CHROME` si no lo encuentra).

```sh
npm run build                       # compila el motor
npm test                            # pruebas del motor, los textos y la página
cd engine && blood test --release   # pruebas unitarias del motor
npm run survey                      # 1.000 semillas por tamaño
npm run frames                      # fotogramas por segundo en Chrome headless
npm run card                        # vuelve a dibujar la imagen del enlace
```

Cómo funciona: [docs/design.md](docs/design.md) (en inglés).

## Cifras

Medidas en un Mac con Apple Silicon.

| Qué | 16 x 16 | 10 x 16 |
| --- | --- | --- |
| Tamaño del WASM | 43.085 bytes, 17.721 con gzip | |
| Calcular un pueblo, mediana / peor | 2,9 / 8,6 ms | 1,2 / 7,3 ms |
| Semillas que reiniciaron | 6,1 % | 21,6 % |
| Semillas que usaron el pueblo de reserva | 0 % | 0 % |
| Fotogramas por segundo, de principio a reposo | 60 fps | 60 fps |

Los tiempos de cálculo y las semillas salen de `npm run survey` (Node, 1.000 semillas por tamaño). Los fotogramas por segundo salen de `node tools/frames.mjs`: Chrome headless a 1280 x 720 y a 390 x 844, con 3x píxeles y la CPU 4 veces más lenta. Es un móvil emulado, no uno real.

## Créditos

Creado por Felipe Bossolani ·
[X](https://x.com/felipebossolani) ·
[GitHub](https://github.com/felipebossolani)

Basado en el algoritmo [Wave Function Collapse](https://github.com/mxgmn/WaveFunctionCollapse), de Maxim Gumin. Fuentes: Grenze Gotisch y Alegreya Sans, con la SIL Open Font License (textos en `fonts/`).

## Licencia

[MIT](LICENSE). Las fuentes y otras partes de terceros conservan sus propias licencias, indicadas en [THIRD-PARTY.md](THIRD-PARTY.md).
