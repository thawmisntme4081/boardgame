// The second Surprise box, missions 20 to 30 (Bomb Busters 08): each one's setup, its "2 players"
// line, its special rules (mission modules, `modules.ts`) and the keys of its texts. Every card's
// text is in `docs/reference/bomb-busters-rules.md` ("Surprise box 2 missions"); mission 30's
// rules come from the transcript of its audio (Q89), its times are in `speedStages.ts`.
//
// The standing rule of box missions (settled with the user): unless a card says otherwise, all 48
// blue wires and one Equipment card per player drawn from 13 cards (False Bottom included), and the
// generic texts; a card that prints neither the blue wires nor the Equipment marks both `inferred`.
import { BLUE_VALUES } from '../wires';
import { SPEED_TIMER_MS } from './speedStages';
import { SURPRISE_EQUIPMENT, exact, outOf, type EquipmentSetup, type Mission } from './types';

export const BOX_2_IDS = [
  'm20',
  'm21',
  'm22',
  'm23',
  'm24',
  'm25',
  'm26',
  'm27',
  'm28',
  'm29',
  'm30',
] as const;
export type Box2Id = (typeof BOX_2_IDS)[number];

/** The generic success and failure texts (a card with no text of its own). */
const GENERIC_TEXTS = {
  success: 'missions.generic.success',
  failure: 'missions.generic.failure',
};

/** The standing draw with the cards in `redraw` discarded and replaced. */
const redrawing = (...redraw: number[]): EquipmentSetup => ({
  kind: 'per-player',
  redraw,
  falseBottom: true,
});

export const BOX_2_MISSIONS: Record<Box2Id, Mission> = {
  // Red 2, yellow 2, X tokens on the last wire dealt to each stand; 2 players red 2 out of 3,
  // yellow 4; Walkie-Talkies (2) discarded and replaced.
  m20: {
    id: 'm20',
    number: 20,
    box: 'box-2',
    development: false,
    card: { title: 'The Big Bad Wolf', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: exact(2),
    equipment: redrawing(2),
    twoPlayers: { red: outOf(2, 3), yellow: exact(4) },
    inferred: ['blueValues'],
    rules: ['x-wires'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 2, no yellow, even / odd tokens instead of Info tokens; 2 players red 2.
  m21: {
    id: 'm21',
    number: 21,
    box: 'box-2',
    development: false,
    card: { title: 'Death by Haggis', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(2) },
    inferred: ['blueValues', 'equipment'],
    rules: ['parity-tokens'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, yellow 4, "negative" tokens at setup and a token exchange after 2 yellow wires are cut.
  m22: {
    id: 'm22',
    number: 22,
    box: 'box-2',
    development: false,
    card: { title: 'Negative Impressions', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(4),
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['negative-tokens', 'token-gift'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 3, no yellow, no Equipment dealt (the module makes a facedown deck of 7); 2
  // players red 2 out of 3.
  m23: {
    id: 'm23',
    number: 23,
    box: 'box-2',
    development: false,
    card: { title: 'Defusing in Fordwich', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 3),
    yellow: null,
    equipment: { kind: 'none' },
    twoPlayers: { red: outOf(2, 3) },
    inferred: ['blueValues'],
    rules: ['cut-four'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, x1 / x2 / x3 tokens instead of Info tokens; 2 players red 3.
  m24: {
    id: 'm24',
    number: 24,
    box: 'box-2',
    development: false,
    card: { title: 'Tally Ho!', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['count-tokens'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, no number said aloud (clue cards); 2 players red 3.
  m25: {
    id: 'm25',
    number: 25,
    box: 'box-2',
    development: false,
    card: { title: 'The Better to Hear You with...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['clues'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, the 12 Number cards flipped by naming a value; X or Y Ray (10) replaced.
  m26: {
    id: 'm26',
    number: 26,
    box: 'box-2',
    development: false,
    card: { title: 'Speaking of the Wolf...', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: redrawing(10),
    inferred: ['blueValues'],
    rules: ['flip-numbers'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, yellow 4, no Double Detectors, tokens drawn after the second yellow wire is cut;
  // Emergency Batteries (7) replaced. With 2 players the Captain places no setup token (module).
  m27: {
    id: 'm27',
    number: 27,
    box: 'box-2',
    development: false,
    card: { title: 'Playing with Wire', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(4),
    equipment: redrawing(7),
    inferred: ['blueValues'],
    rules: ['no-detectors', 'token-line'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, yellow 4, Captain Careless; 2 players red 3, yellow 4.
  m28: {
    id: 'm28',
    number: 28,
    box: 'box-2',
    development: false,
    card: { title: 'Captain Careless', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: exact(4),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['careless'],
    texts: GENERIC_TEXTS,
  },
  // Red 3, no yellow, Number cards dealt in hand and guessed. With 2 players the Captain places no
  // setup token (module).
  m29: {
    id: 'm29',
    number: 29,
    box: 'box-2',
    development: false,
    card: { title: 'Guessing Game', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['guessing'],
    texts: GENERIC_TEXTS,
  },
  // Red 1 out of 2, yellow 4, timed steps on the mission timer (module `speed`), which starts once
  // every player has closed the opening popup; no "2 players" line on the card.
  m30: {
    id: 'm30',
    number: 30,
    box: 'box-2',
    development: false,
    card: { title: 'Speed Mission!', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: outOf(1, 2),
    yellow: exact(4),
    equipment: SURPRISE_EQUIPMENT,
    timerMs: SPEED_TIMER_MS,
    timerPopups: { opening: true },
    inferred: ['blueValues', 'equipment'],
    rules: ['timer', 'speed'],
    texts: { success: 'missions.m30.success', failure: 'missions.m30.failure' },
  },
};
