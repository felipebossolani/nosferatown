// Base tile ids, in engine order. These are translation keys, not visible text.
export const TILE_KEYS = [
  'cathedral',
  'canal_straight', 'canal_bend', 'canal_fork', 'canal_end', 'canal_garden',
  'bridge', 'footbridge',
  'street', 'street_bend', 'street_fork', 'well', 'stairs', 'square', 'archway',
  'house_crooked', 'house_gable', 'cottage', 'manor',
  'row_house', 'row_end_left', 'row_end_right',
  'watchtower', 'corner_tower', 'clock_tower',
  'garden', 'hedge', 'garden_corner', 'garden_walk', 'graveyard', 'grove',
  'courtyard', 'rampart', 'ruin',
];
export const KIND = { cathedral: 0, canal: 1, street: 2, house: 3, tower: 4, park: 5, yard: 6 };
export const SOCKET = { empty: 0, garden: 1, wall: 2, street: 3, canal: 4 };
