import type { Model } from './envelope';

/** Plot 4 The White House, Luston (Border Oak 6181) - reference case from the hand calculation of 4 Dec 2026.
 *  Expected: envelope 542.09 m², GF 118.66 m², FF 124.86 m², volume 596.72 m³. */
export const plot4: Model = {
  storeys: [
    { name: 'Ground floor', level: 0 },
    { name: 'First floor', level: 2560 },
  ],
  wings: [
    {
      id: 'kv', name: 'Kitchen wing - vaulted bedroom 13 end', x: 4122.5, y: 92.5, length: 3596, width: 4455, ridgeAlong: 'y',
      sideA: { eaves: 5179.5, pitch: 47.5 }, sideB: { eaves: 5179.5, pitch: 47.5 }, ceiling: null,
    },
    {
      id: 'kf', name: 'Kitchen wing - flat ceiling', x: 4122.5, y: 3688.5, length: 7774, width: 4455, ridgeAlong: 'y',
      sideA: { eaves: 5254, pitch: null }, sideB: { eaves: 5254, pitch: null }, ceiling: 5254,
    },
    {
      id: 'nw', name: 'North wing', x: 8577.5, y: 1562.5, length: 8195, width: 6895, ridgeAlong: 'x',
      sideA: { eaves: 2799.9, pitch: 47.5 }, sideB: { eaves: 4860, pitch: null }, ceiling: 4860,
    },
    {
      id: 'an', name: 'Annex', x: 177.5, y: 3537.5, length: 3945, width: 4595, ridgeAlong: 'x',
      sideA: { eaves: 2501.6, pitch: 47.5 }, sideB: { eaves: 2501.6, pitch: 47.5 }, ceiling: 4600,
    },
  ],
  boxes: [
    { id: 'rec', name: 'West recess under first floor (D2-1)', kind: 'remove', x0: 8577.5, x1: 12827.5, y0: 1562.5, y1: 3120.5, z0: -100, z1: 2298 },
    { id: 'd11', name: 'Dormer W11-1', kind: 'add', x0: 10000, x1: 11470, y0: 2189.5, y1: 4500, z0: 2560, z1: 4490 },
    { id: 'd10', name: 'Dormer W10-1', kind: 'add', x0: 13500, x1: 14970, y0: 2189.5, y1: 4500, z0: 2560, z1: 4490 },
  ],
};
