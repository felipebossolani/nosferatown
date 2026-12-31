# Nosferatown

[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/)

[Português](README.pt-BR.md) · [Español](README.es.md)

![Nosferatown](og.png)

**[Open Nosferatown](https://felipebossolani.github.io/nosferatown/)**

A vampire town that builds itself with Wave Function Collapse, then comes alive as blood flows through its canals. It is a toy, not a game: no score, no lives, no goals.

The engine is written in [Blood](https://github.com/anomalyco/blood), pinned to **0.0.28**, and runs as WebAssembly in a Web Worker. Drawing, sound and sharing are plain JavaScript with no dependencies.

## Play with it

- Tap a tile to rebuild it and its surroundings.
- Paint a canal, house, park or tower. The town adapts, or tells you why it cannot.
- Pause, step, change the speed, undo the last 20 edits, or show how many options each tile still has.
- Share a link or an image. The same link always gives the same town.

## Link options

- `seed`: the town, for example `?seed=BELL`
- `size`: `16x16` or `10x16`
- `edits`: your changes, added by the page
- `lang`: `en`, `pt-BR` or `es`
- `record=1`: hides the interface and plays one full build and flow

## Run it

The compiled engine is in the repository, so Node 22 is enough:

```sh
npm start
```

## Build and test

Building needs Blood 0.0.28, clang 16+ and wasm-ld. The page tests need Google Chrome (set `CHROME` if it is not found).

```sh
npm run build                       # compile the engine
npm test                            # engine, copy and page tests
cd engine && blood test --release   # engine unit tests
npm run survey                      # 1,000 seeds per board size
npm run frames                      # frame rate in headless Chrome
npm run card                        # redraw the link preview
```

How it works: [docs/design.md](docs/design.md).

## Numbers

Measured on an Apple Silicon Mac.

| What | 16 x 16 | 10 x 16 |
| --- | --- | --- |
| WASM size | 43,085 bytes, 17,721 gzipped | |
| Compute one town, median / worst | 2.9 / 8.6 ms | 1.2 / 7.3 ms |
| Seeds that restarted | 6.1% | 21.6% |
| Seeds that used the fallback | 0% | 0% |
| Frame rate, build to idle | 60 fps | 60 fps |

Compute times and seeds come from `npm run survey` (Node, 1,000 seeds per size). The frame rate comes from `node tools/frames.mjs`: headless Chrome at 1280 x 720, and at 390 x 844 with 3x pixels and the CPU slowed 4 times. That is an emulated phone, not a real one.

## Credits

Created by Felipe Bossolani ·
[X](https://x.com/felipebossolani) ·
[GitHub](https://github.com/felipebossolani)

Based on the [Wave Function Collapse](https://github.com/mxgmn/WaveFunctionCollapse) algorithm by Maxim Gumin. Fonts: Grenze Gotisch and Alegreya Sans, under the SIL Open Font License (texts in `fonts/`).

## License

[MIT](LICENSE). Fonts and other third-party parts keep their own licenses, listed in [THIRD-PARTY.md](THIRD-PARTY.md).
