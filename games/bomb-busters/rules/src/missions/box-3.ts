// The third Surprise box, missions 31 to 42 (Bomb Busters 09): each one's setup, its "2 players"
// line, its special rules (mission modules, `modules.ts`) and the keys of its texts. Every card's
// text is in `docs/reference/bomb-busters-rules.md` ("Surprise box 3 missions"); mission 42's rules
// come from the transcript of its audio (Q143).
//
// The standing rule of box missions (settled with the user): unless a card says otherwise, all 48
// blue wires and one Equipment card per player drawn from 13 cards (False Bottom included), and the
// generic texts; a card that prints neither the blue wires nor the Equipment marks both `inferred`.
// From this box on every mission but 34 starts with the character pick (Q107).
import { BLUE_VALUES } from '../wires';
import { SURPRISE_EQUIPMENT, exact, onePerPlayer, outOf, type Mission } from './types';

export const BOX_3_IDS = [
  'm31',
  'm32',
  'm33',
  'm34',
  'm35',
  'm36',
  'm37',
  'm38',
  'm39',
  'm40',
  'm41',
  'm42',
] as const;
export type Box3Id = (typeof BOX_3_IDS)[number];

/** The generic success and failure texts (a card with no text of its own). */
const GENERIC_TEXTS = {
  success: 'missions.generic.success',
  failure: 'missions.generic.failure',
};

export const BOX_3_MISSIONS: Record<Box3Id, Mission> = {
  // Red 2 out of 3, no yellow, a Constraint card A-E chosen by each expert; with 2 players no A
  // with B nor C with D (module, Q124).
  m31: {
    id: 'm31',
    number: 31,
    box: 'box-3',
    development: false,
    card: { title: 'With One Hand Tied Behind My Back...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(2, 3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'constraint-choice'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, one visible Constraint card for everyone, replaced by the Captain; 2 players
  // red 3.
  m32: {
    id: 'm32',
    number: 32,
    box: 'box-3',
    development: false,
    card: { title: 'Pranks-A-Plenty', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'constraint-shared'],
    texts: GENERIC_TEXTS,
  },
  // Red 2 out of 3, no yellow, even / odd tokens as in mission 21; 2 players red 3.
  m33: {
    id: 'm33',
    number: 33,
    box: 'box-3',
    development: false,
    card: { title: 'What Happens in Vegas...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(2, 3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'parity-tokens'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, no yellow, the character and Constraint cards dealt facedown; not for 2 players (Q129),
  // and no character pick (Q116).
  m34: {
    id: 'm34',
    number: 34,
    box: 'box-3',
    development: false,
    card: { title: 'The Weakest Link', subtitle: '' },
    minPlayers: 3,
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['weakest-link'],
    texts: GENERIC_TEXTS,
  },
  // Red 2 out of 3, yellow 4, one X wire per stand, cut only after the yellow wires; 2 players red
  // 3, yellow 4; Walkie-Talkies (2) discarded and replaced.
  m35: {
    id: 'm35',
    number: 35,
    box: 'box-3',
    development: false,
    card: { title: 'No Link, Single Wire', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(2, 3),
    yellow: exact(4),
    equipment: { kind: 'per-player', redraw: [2], falseBottom: true },
    twoPlayers: { red: exact(3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'x-single'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 3, yellow 2, a line of 5 Number cards and the Sequence card at one end; 2 players
  // red 2 out of 3, yellow 4.
  m36: {
    id: 'm36',
    number: 36,
    box: 'box-3',
    development: false,
    card: { title: 'Panic under the Palm Trees', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 3),
    yellow: exact(2),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: outOf(2, 3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'moving-sequence'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, one visible Constraint card for everyone, replaced when a value is fully cut;
  // 2 players red 3.
  m37: {
    id: 'm37',
    number: 37,
    box: 'box-3',
    development: false,
    card: { title: "Joker's Gone Wild", subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'constraint-joker'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, one of the Captain's wires flipped around at the far right; 2 players red 3.
  m38: {
    id: 'm38',
    number: 38,
    box: 'box-3',
    development: false,
    card: { title: 'Knit a Wire, Purl a Wire...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'flipped-wire'],
    texts: GENERIC_TEXTS,
  },
  // Red 2 out of 3, yellow 4, no Equipment, random setup tokens, 4 wires to cut together; 2 players
  // red 3, yellow 4.
  m39: {
    id: 'm39',
    number: 39,
    box: 'box-3',
    development: false,
    card: { title: 'The 4 Noble Wires', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(2, 3),
    yellow: exact(4),
    equipment: { kind: 'none' },
    twoPlayers: { red: exact(3), yellow: exact(4) },
    inferred: ['blueValues'],
    rules: ['character-pick', 'random-info', 'noble-wires'],
    texts: GENERIC_TEXTS,
  },
  // Red 3, no yellow, x1 / x2 / x3 tokens as in mission 24. With 2 players the Captain places no
  // setup token (module).
  m40: {
    id: 'm40',
    number: 40,
    box: 'box-3',
    development: false,
    card: { title: 'Hard to Die (A Christmas Tale)', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'count-tokens', 'captain-skips-two'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 3, a yellow wire (tripwire) per player, at most 4, the dial just before the skull
  // (Q139), random setup tokens; 2 players red 2 out of 3, yellow 2; False Bottom out of the draw.
  m41: {
    id: 'm41',
    number: 41,
    box: 'box-3',
    development: false,
    card: { title: 'Latin Bombshell', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 3),
    yellow: onePerPlayer(4),
    equipment: { kind: 'per-player', redraw: [] },
    dialStart: 'empty',
    twoPlayers: { red: outOf(2, 3), yellow: exact(2) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'random-info', 'tripwires'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 3, yellow 4, the circus events; 2 players red 2 out of 3, yellow 4 (Q142).
  m42: {
    id: 'm42',
    number: 42,
    box: 'box-3',
    development: false,
    card: { title: 'Time to Run Away and Join The Circus...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 3),
    yellow: exact(4),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: outOf(2, 3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['character-pick', 'circus'],
    texts: { success: 'missions.m42.success', failure: 'missions.m42.failure' },
  },
};
