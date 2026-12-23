// The first Surprise box, missions 9 to 19 (Bomb Busters 07): each one's setup, its "2 players"
// line, its special rules (mission modules, `modules.ts`) and the keys of its success and failure
// texts. Every card's text is in `docs/reference/bomb-busters-rules.md` ("Surprise box
// missions"); each mission is added by the first task that needs it.
//
// The standing rule from mission 9 on (settled with the user): unless a card says otherwise, all
// 48 blue wires and one Equipment card per player drawn from 13 cards (False Bottom included),
// and the generic success and failure texts; a card that prints neither the blue wires nor the
// Equipment marks both `inferred`.
import { BLUE_VALUES } from '../wires';
import { SURPRISE_EQUIPMENT, exact, outOf, type EquipmentSetup, type Mission } from './types';

export const BOX_1_IDS = [
  'm9',
  'm10',
  'm11',
  'm12',
  'm13',
  'm14',
  'm15',
  'm16',
  'm17',
  'm18',
  'm19',
] as const;
export type Box1Id = (typeof BOX_1_IDS)[number];

/** The generic success and failure texts (a card with no text of its own). */
const GENERIC_TEXTS = {
  success: 'missions.generic.success',
  failure: 'missions.generic.failure',
};

/** A minute in ms (the timers of missions 10 and 19). */
const MINUTE_MS = 60_000;

/** Mission 10's Equipment: the standing draw, Coffee Mug (11) discarded and replaced. */
const NO_COFFEE_MUG: EquipmentSetup = {
  kind: 'per-player',
  redraw: [11],
  falseBottom: true,
};

export const BOX_1_MISSIONS: Record<Box1Id, Mission> = {
  // Red 1, yellow 2, the Sequence card on side A (2 wires of each Number card, Q26-Q28); with 2
  // players red 2, yellow 4.
  m9: {
    id: 'm9',
    number: 9,
    box: 'box-1',
    development: false,
    card: { title: 'A Sense of Priorities', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(2),
    equipment: SURPRISE_EQUIPMENT,
    sequence: 'A',
    twoPlayers: { red: exact(2), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['sequence'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, yellow 4, Coffee Mug (11) discarded and replaced (in False Bottom's draw too, Q61),
  // a 15-minute mission timer (Q30, module `timer`) and turns in any order, claimed with "Snip!"
  // (Q31, Q32, Q34, module `snip`); with 2 players the timer is 12 minutes.
  m10: {
    id: 'm10',
    number: 10,
    box: 'box-1',
    development: false,
    card: { title: 'A Rough Patch', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(4),
    equipment: NO_COFFEE_MUG,
    timerMs: 15 * MINUTE_MS,
    twoPlayers: { timerMs: 12 * MINUTE_MS },
    inferred: ['blueValues'],
    rules: ['timer', 'snip'],
    texts: GENERIC_TEXTS,
  },
  // No red, yellow 2, one Number card whose 4 wires act as red wires (Q37-Q40, module
  // `red-value`); with 2 players yellow 4 and no setup Info token for the Captain (in the module).
  m11: {
    id: 'm11',
    number: 11,
    box: 'box-1',
    development: false,
    card: { title: 'Blue on Red, Looks Like We Are Dead', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: null,
    yellow: exact(2),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['red-value'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, yellow 4, a Number card on each Equipment card whose pair must be cut too (Q42, Q43,
  // module `red-tape`); with 2 players red 2, yellow 4.
  m12: {
    id: 'm12',
    number: 12,
    box: 'box-1',
    development: false,
    card: { title: 'Wrapped in Red Tape', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(4),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(2), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['red-tape'],
    texts: GENERIC_TEXTS,
  },
  // Red 3, dealt one per expert from the Captain (Q45, Q63), no yellow (so no False Bottom in the
  // draw), setup Info tokens drawn at random (Q46) and the special action "cut the 3 red wires"
  // (Q44, Q64), all in module `red-alert`; with 2 players no setup Info token for the Captain (in
  // the module).
  m13: {
    id: 'm13',
    number: 13,
    box: 'box-1',
    development: false,
    card: { title: 'Red Alert!', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    inferred: ['blueValues', 'equipment'],
    rules: ['red-alert'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, yellow "2 out of 3", the Captain card's holder is the rookie, whose failed Dual Cut
  // explodes the bomb and who may not use the Stabilizer (Q47, Q48, module `rookie`); with 2
  // players red 3, yellow 4.
  m14: {
    id: 'm14',
    number: 14,
    box: 'box-1',
    development: false,
    card: { title: 'High-Risk Bomb Disposal Expert', subtitle: 'aka. NOOB' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: outOf(2, 3),
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['rookie'],
    texts: GENERIC_TEXTS,
  },
  // Red "1 out of 3", no yellow (so no False Bottom in the draw), the Equipment cards facedown,
  // flipped one by one by the Number deck (Q49, Q50, module `facedown-equipment`); with 2 players
  // red "2 out of 3".
  m15: {
    id: 'm15',
    number: 15,
    box: 'box-1',
    development: false,
    card: {
      title: 'Mission in НОВОСИБИРСК',
      subtitle: "Don't worry, we can't pronounce it either...",
    },
    blueValues: BLUE_VALUES,
    red: outOf(1, 3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: outOf(2, 3) },
    inferred: ['blueValues'],
    rules: ['facedown-equipment'],
    texts: GENERIC_TEXTS,
  },
  // Mission 9's rule on side B (all 4 wires of each Number card): red 1, yellow "2 out of 3";
  // with 2 players red 2, yellow 4.
  m16: {
    id: 'm16',
    number: 16,
    box: 'box-1',
    development: false,
    card: { title: 'Time to Reprioritize', subtitle: 'Is this déjà vu?' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: outOf(2, 3),
    equipment: SURPRISE_EQUIPMENT,
    sequence: 'B',
    twoPlayers: { red: exact(2), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: ['sequence'],
    texts: GENERIC_TEXTS,
  },
  // Red "2 out of 3", no yellow (so no False Bottom in the draw), the Captain card's holder is
  // Rhett, who places 2 fake setup Info tokens, whose Info tokens are all fake and who may not use
  // Equipment cards (Q51-Q54, Q65-Q67, module `rhett`); with 2 players red 3.
  m17: {
    id: 'm17',
    number: 17,
    box: 'box-1',
    development: false,
    card: { title: 'Rhett Herrings', subtitle: "The truth? You can't handle the truth!" },
    blueValues: BLUE_VALUES,
    red: outOf(2, 3),
    yellow: null,
    equipment: SURPRISE_EQUIPMENT,
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues', 'equipment'],
    rules: ['rhett'],
    texts: GENERIC_TEXTS,
  },
  // Red 2, no yellow, no Equipment drawn: General Radar alone, faceup, always usable, run by the
  // game on each turn's Number card (Q55-Q58, Q68, module `bat-radar`); no setup Info tokens; with
  // 2 players red 3.
  m18: {
    id: 'm18',
    number: 18,
    box: 'box-1',
    development: false,
    card: { title: 'BAT-Helping-Hand', subtitle: 'For this mission, there is no Equipment!' },
    blueValues: BLUE_VALUES,
    red: exact(2),
    yellow: null,
    equipment: { kind: 'none' },
    twoPlayers: { red: exact(3) },
    inferred: ['blueValues'],
    rules: ['bat-radar'],
    texts: GENERIC_TEXTS,
  },
  // Red 1, yellow "2 out of 3", a 15-minute mission timer (module `timer`) with two popups that stop
  // it until every player presses OK: the opening message before it starts, and the surprise at 10
  // minutes left, which sets it to 5. The usual clockwise turns; no "2 players" line on the card.
  m19: {
    id: 'm19',
    number: 19,
    box: 'box-1',
    development: false,
    card: { title: 'In the Belly of the Beast', subtitle: '' },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: outOf(2, 3),
    equipment: SURPRISE_EQUIPMENT,
    timerMs: 15 * MINUTE_MS,
    timerPopups: { opening: true, surprise: { atMs: 10 * MINUTE_MS, toMs: 5 * MINUTE_MS } },
    inferred: ['blueValues', 'equipment'],
    rules: ['timer'],
    texts: {
      success: 'missions.m19.success',
      failure: 'missions.m19.failure',
      timeUp: 'missions.m19.timeUp',
    },
  },
};
