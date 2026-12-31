# Design

## References

All three links were read on 2026-12-31. They were used for understanding only;
no code or tiles were copied.

**[mxgmn/WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse)**, the original.
Every cell starts as a superposition of all tiles. Repeatedly take the cell with
the lowest nonzero entropy, collapse it by weight, and propagate. A cell with no
options left is a contradiction: the original stops there, with no backtracking.
The simple tiled model only constrains neighbors, and the README notes that tile
sets in which contradictions cannot happen tend to give dull layouts. Global
properties such as connected paths are outside the core algorithm.

**[Wave Function Collapse Explained](https://boristhebrave.com/2020/04/13/wave-function-collapse-explained)**, Boris the Brave.
Presents WFC as constraint solving: domains, propagation, a guess, and a
contradiction. Backtracking restores the state before the guess and removes the
failed option, so each step shrinks a domain and the search always ends.

**[Tips and tricks](https://www.boristhebrave.com/2020/02/08/wave-function-collapse-tips-and-tricks/)**, Boris the Brave.
Local rules produce disconnected paths. A path constraint keeps chosen tiles in
one connected component. Weights set the size of features, junctions should be
rare for rivers, and fixed tiles can pin important places.

## Tiles and sockets

`engine/tiles.blood` lists 34 base tiles. Each edge has one socket: empty,
garden, wall, street or canal. Two neighbors fit when the edge between them
shows the same socket. Rotations are generated from the table and give 97
variants, so a set of options is two 64-bit words.

## Solver

1. The cathedral is placed first, near the middle, by the seeded generator. The
   other cells may not be the cathedral, so there is always exactly one.
2. Take the undecided cell with the fewest options. Ties go to the generator.
3. Draw an option by integer weight.
4. Propagate to neighbors, then apply the global rule, until nothing changes.
5. On a contradiction, undo the last decision, ban that option and go on.

**Global rule.** After each propagation the solver floods the canals that are
still *possible*, starting at the cathedral, then the streets that can still
touch them. Canal and street options outside the flood are removed, and so are
buildings whose open sides face nothing reachable. The flood is optimistic, so it
never removes a valid option, and it is exact once every cell is decided. A
finished board therefore cannot contain a loose canal.

**Steering.** Weights are adjusted by integers while the town grows. Kinds
below their share of the board are favored, canals and streets that run side by
side are discouraged, dead ends are held back until the canals cover their
share, and a building is only favored where a decided canal or street already
reaches its door. Without that last rule a house would bet on a street that
might come, and one stray house would drag streets across the whole board.

**Limits.** 400 backtracking steps per attempt, then a restart with a derived
seed, 12 attempts at most, then a pinned fallback seed that a test proves on both
board sizes.

## Decision log

The log and the undo trail grow and shrink together, so a finished log contains
only decisions that survived. Each entry is a cell, a kind (open, decide,
narrow) and the exact options left. JS animates the log and never makes choices.

## Edits

An edit reopens a square around the tapped cell, keeps the rest fixed and runs the
same solver with the same global rule. It starts with the smallest square and
grows it only if needed, so the town changes as little as possible. Painted
cells keep their kind through later edits nearby. A refused edit returns a code
and leaves the town untouched. The seed, board size and list of edits fully
determine a town, which is what a link carries.

## Blood distance

A breadth-first search from the fountain: canal to canal through canal edges,
canal to any street beside it, street to street through street edges, and either
one to a building through an open side. Blood is drawn only in canals. Along
streets the same distance lights the lamps, then the windows.

## Rendering

The board is drawn on one canvas in four layers: ground, blood, shadows,
and standing objects from back to front. Everything on the ground is flat, so
blood drawn before the objects is always hidden correctly. Tiles are drawn in
code for each rotation with one fixed light, and cached as bitmaps.
The state of the animation is a pure function of its clock, which makes pause,
step, speed and recording simple.
