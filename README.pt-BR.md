# Nosferatown

[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/)

[English](README.md) · [Español](README.es.md)

![Nosferatown](og.png)

**[Abrir Nosferatown](https://felipebossolani.github.io/nosferatown/?lang=pt-BR)**

Uma cidade de vampiros que se constrói sozinha com Wave Function Collapse e ganha vida quando o sangue corre pelos canais. É um brinquedo, não um jogo: sem pontos, vidas ou objetivos.

O motor é escrito em [Blood](https://github.com/anomalyco/blood), fixado na versão **0.0.28**, e roda como WebAssembly em um Web Worker. Desenho, som e compartilhamento são JavaScript puro, sem dependências.

## Como brincar

- Toque em uma peça para refazer ela e o que está em volta.
- Pinte um canal, casa, parque ou torre. A cidade se adapta ou explica por que não dá.
- Pause, avance passo a passo, mude a velocidade, desfaça as últimas 20 edições ou veja quantas opções cada peça ainda tem.
- Compartilhe um link ou uma imagem. O mesmo link sempre mostra a mesma cidade.

## Opções do link

- `seed`: a cidade, por exemplo `?seed=BELL`
- `size`: `16x16` ou `10x16`
- `edits`: suas mudanças, incluídas pela página
- `lang`: `en`, `pt-BR` ou `es`
- `record=1`: esconde a interface e mostra uma construção completa com o sangue correndo

## Como rodar

O motor compilado já está no repositório, então basta o Node 22:

```sh
npm start
```

## Compilar e testar

Para compilar é preciso ter Blood 0.0.28, clang 16+ e wasm-ld. Os testes da página usam o Google Chrome (defina `CHROME` se ele não for encontrado).

```sh
npm run build                       # compila o motor
npm test                            # testes do motor, dos textos e da página
cd engine && blood test --release   # testes unitários do motor
npm run survey                      # 1.000 seeds por tamanho
npm run frames                      # quadros por segundo no Chrome headless
npm run card                        # redesenha a imagem do link
```

Como funciona: [docs/design.md](docs/design.md) (em inglês).

## Números

Medidos em um Mac com Apple Silicon.

| O quê | 16 x 16 | 10 x 16 |
| --- | --- | --- |
| Tamanho do WASM | 43.085 bytes, 17.721 com gzip | |
| Calcular uma cidade, mediana / pior | 2,9 / 8,6 ms | 1,2 / 7,3 ms |
| Seeds que recomeçaram | 6,1% | 21,6% |
| Seeds que usaram a cidade reserva | 0% | 0% |
| Quadros por segundo, do início ao repouso | 60 fps | 60 fps |

Os tempos de cálculo e as seeds vêm de `npm run survey` (Node, 1.000 seeds por tamanho). Os quadros por segundo vêm de `node tools/frames.mjs`: Chrome headless em 1280 x 720 e em 390 x 844, com 3x pixels e CPU 4 vezes mais lenta. É um celular emulado, não um aparelho real.

## Créditos

Criado por Felipe Bossolani ·
[X](https://x.com/felipebossolani) ·
[GitHub](https://github.com/felipebossolani)

Baseado no algoritmo [Wave Function Collapse](https://github.com/mxgmn/WaveFunctionCollapse), de Maxim Gumin. Fontes: Grenze Gotisch e Alegreya Sans, sob a SIL Open Font License (textos em `fonts/`).

## Licença

[MIT](LICENSE). As fontes e outras partes de terceiros mantêm as próprias licenças, listadas em [THIRD-PARTY.md](THIRD-PARTY.md).
