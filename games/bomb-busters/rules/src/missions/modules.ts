// The mission rule hooks (Bomb Busters 07): each special rule of a mission is a `MissionModule`,
// registered here by its rule id (`MISSION_RULES`) and listed by the missions that use it
// (`Mission.rules`). The core rules ask `modulesOf(board)` for the board's modules and call their
// hooks; they never test for a mission or a rule by name. The training missions use none.
//
// A module keeps its open data in `Board.missionData[rule]` (copied into every view, through its
// `view` hook when it has one) and its hidden data, such as a deck's order, in
// `GameState.missionSecret[rule]` (never copied into a view; a module's `view` may show a player their
// own part of it: missions 29 and 39's Number cards in hand, mission 34's two facedown cards).
//
// The hooks below are the ones the core rules call: `setup` (`createGame`), `view` (`viewFor`),
// `schedule` (the definition), `onNamed` (a cut naming a value that explodes the bomb: `detector.ts`
// for every Dual Cut, `soloCut.ts`), `afterCut` (from `cutWires`), `startTurn` (`turns.ts`),
// `actsAsRed` (`actsAsRed` in `hand.ts`), `infoStep` (`info.ts`), `unlock` (`unlockEquipment`),
// `equipmentAdded` (False Bottom's cards), `checkSystem` / `playSystem` (the system moves a module
// schedules: the definition), `clock` (after every move, with its time: the definition), `rebase`
// (a prepared position, test routes only), `nextTurn` (`turns.ts`: who plays after the setup
// tokens and after each turn), the mission's own moves (`checkMove` / `playMove` / `moves`:
// `moves.ts`, `legal.ts`, the definition's `actors`), `popup` (a message every seat must close
// before anything else: the same three places, missions 19, 30 and 42), `checkAction` (an action the turn's seat may
// not make now: `dualCut.ts`, `soloCut.ts`, `revealRed.ts`), `canAct` (an action of the mission's
// own that counts in `canAct`, `turns.ts`) and `checkEquipment` (an Equipment
// card refused: `equipmentUse.ts`) and `onFailedCut` (`detector.ts`: a failed Dual Cut explodes the
// bomb, mission 14's rookie, or its Info token shows another value, mission 17's Rhett) and
// `fakeInfo` (`infoIsFake` in `hand.ts`: the Info tokens on a seat's stand are fake). Each later
// task adds the hook it needs to the contract and its call where the core rules run it. `predeal`
// (`createGame`: wires a module deals
// itself before the shuffled deal, mission 13's red wires), `holdDeal` (`createGame`: a setup step
// before the deal goes on the stands, mission 13's choice of the red wire's stand) and
// `infoStep.check` (`info.ts`: which wire a seat's setup token may go on, mission 13's drawn
// token) came with mission 13. The second box added `tokenOf` (`infoTokenOf` in `hand.ts`: what a
// true Info token shows, missions 21 and 24), `postItOnCut` (`equipmentEffects.ts`, mission 24) and
// `layStand` (`standsOf` in `setup.ts`: the order of a stand's tiles, mission 20) and
// `ignoresEquipment` (`ignoresEquipment` in `hand.ts`: a wire no Equipment can use, mission 20,
// the Walkie-Talkies included),
// `infoStep.ownMove` (`info.ts`: the setup step is a move of the module's own, mission 22) and
// `waitsFor` (one seat must answer the module before anything else, the action that caused it
// included: `moves.ts`, `legal.ts`, the definition's `actors`; missions 22, 27, 29, 30, 36 and 39). Mission 25 added
// `checkClue` and `clueOf` (a value named with a clue: `dualCut.ts`, `soloCut.ts`, General Radar in
// `equipmentEffects.ts`, `naming.ts`) and `named` (a move names a value, before it resolves: the same
// three places). Mission 26 added `cannotAct` (`canAct` in `turns.ts`: a seat the mission leaves
// without an action, skipped). Mission 29 added `endAction` (`afterAction` in `turns.ts`: the action is
// fully resolved, before the success check and the next turn). The third box added `setupStep` (one
// seat must send the module's move before the setup Info tokens: the character pick; called through
// `missionWaitsFor`, as `waitsFor` during play) and `constraintsOn` (the Constraint cards binding a seat
// now: read through `constraintsOf` in `constraints.ts`, which knows what each card forbids) and `midTurn`
// (`skipIfStuck` in `turns.ts`: Equipment was used during a turn, missions 31 and 34), and `standsApart`
// (`walkieTalkies.ts`: a wire out of the sorted order, missions 20, 35 and 38) and `blindWire` (mission 38: a
// wire its owner does not see; read through `blindWireOf` and `isBlind` in `hand.ts`) and `cannotMove`
// (`walkieTalkies.ts`: a wire no swap can move, mission 41), and `allowsTada` (`dualCut.ts`, `soloCut.ts`: a
// cut may be announced with "Ta-da!") and `placesValidation` (`placeValidations` in `turns.ts`), mission 42.
import type { ScheduledMove } from '@platform/engine';
import type { ConstraintId } from '../constraints';
import type { BoardEquipment } from '../equipment';
import type { ActionMove, BombBustersSystemMove, MissionMove, UseEquipmentMove } from '../moves';
import type { NamingMove } from '../naming';
import {
  fail,
  ok,
  type Aloud,
  type Board,
  type Check,
  type GameState,
  type InfoValue,
  type MissionExplosion,
  type SeatId,
  type Slot,
  type WireId,
} from '../types';
import { sortFaces, type Face, type NamedValue, type PlayValue } from '../wires';
import { captainSkipsTwoModule } from './captainSkips';
import { batRadarModule, type BatRadarData, type BatRadarSecret } from './batRadar';
import { characterPickModule, type CharacterPickData } from './characterPick';
import { constraintChoiceModule, type ConstraintChoiceData } from './constraintChoice';
import { constraintJokerModule } from './constraintJoker';
import { constraintSharedModule, type ConstraintSharedData } from './constraintShared';
import { circusModule, type CircusData, type CircusSecret } from './circus';
import { cluesModule, type CluesData } from './clues';
import { countTokensModule } from './countTokens';
import { cutFourModule, type CutFourData, type CutFourSecret } from './cutFour';
import {
  facedownEquipmentModule,
  type FacedownData,
  type FacedownSecret,
} from './facedownEquipment';
import { flippedWireModule, type FlippedWireData } from './flippedWire';
import { flipNumbersModule, type FlipNumbersData } from './flipNumbers';
import { guessingModule, type GuessingData, type GuessingSecret } from './guessing';
import { MISSIONS, missionOf, type MissionId } from './index';
import { movingSequenceModule, type MovingSequenceData } from './movingSequence';
import { negativeTokensModule, type NegativeTokensData } from './negativeTokens';
import { parityTokensModule } from './parityTokens';
import { randomInfoModule, type RandomInfoData } from './randomInfo';
import { redAlertModule, type RedAlertData, type RedAlertSecret } from './redAlert';
import { redTapeModule, type RedTapeSecret } from './redTape';
import { redValueModule, type RedValueData } from './redValue';
import { rhettModule } from './rhett';
import { carelessModule } from './careless';
import { nobleWiresModule, type NobleWiresData, type NobleWiresSecret } from './nobleWires';
import { noDetectorsModule } from './noDetectors';
import { rookieModule } from './rookie';
import { sequenceModule, type SequenceData, type SequenceSecret } from './sequence';
import type { SharedConstraintData, SharedConstraintSecret } from './sharedConstraint';
import { snipModule, type SnipData } from './snip';
import { speedModule, type SpeedData, type SpeedSecret } from './speed';
import { timerModule, type TimerData, type TimerSecret } from './timer';
import { tokenGiftModule } from './tokenGift';
import { tokenLineModule, type TokenLineData } from './tokenLine';
import type { MissionRule, MissionSetup } from './types';
import { tripwiresModule } from './tripwires';
import { weakestLinkModule, type WeakestLinkData, type WeakestLinkSecret } from './weakestLink';
import { xSingleModule, type XSingleData } from './xSingle';
import { xWiresModule, type XWiresData } from './xWires';
import type { TokenRoundData } from './yellowTokens';

/**
 * Each module's open data, by rule id (public: every view carries it). `undefined` until the
 * module's task gives it its own type.
 */
export interface MissionPublicData {
  sequence: SequenceData;
  'red-value': RedValueData;
  /** Mission 12's Number cards lie on the Equipment cards (`BoardEquipment.number`). */
  'red-tape': undefined;
  'facedown-equipment': FacedownData;
  timer: TimerData;
  snip: SnipData;
  'bat-radar': BatRadarData;
  'red-alert': RedAlertData;
  rookie: undefined;
  rhett: undefined;
  'x-wires': XWiresData;
  'parity-tokens': undefined;
  'negative-tokens': NegativeTokensData;
  'token-gift': TokenRoundData;
  'cut-four': CutFourData;
  'count-tokens': undefined;
  clues: CluesData;
  'flip-numbers': FlipNumbersData;
  'no-detectors': undefined;
  'token-line': TokenLineData;
  careless: undefined;
  guessing: GuessingData;
  speed: SpeedData;
  'character-pick': CharacterPickData;
  'constraint-choice': ConstraintChoiceData;
  'constraint-shared': ConstraintSharedData;
  'weakest-link': WeakestLinkData;
  'x-single': XSingleData;
  'moving-sequence': MovingSequenceData;
  'constraint-joker': SharedConstraintData;
  'flipped-wire': FlippedWireData;
  'random-info': RandomInfoData;
  'noble-wires': NobleWiresData;
  'captain-skips-two': undefined;
  tripwires: undefined;
  circus: CircusData;
}

/**
 * Each module's hidden data, by rule id (a deck's order, older answers kept for replay): only the
 * server's state holds it. `undefined` until the module's task gives it its own type.
 */
export interface MissionSecretData {
  sequence: SequenceSecret;
  /** The 11 Number cards left are never used. */
  'red-value': undefined;
  'red-tape': RedTapeSecret;
  'facedown-equipment': FacedownSecret;
  timer: TimerSecret;
  snip: undefined;
  'bat-radar': BatRadarSecret;
  'red-alert': RedAlertSecret;
  rookie: undefined;
  rhett: undefined;
  'x-wires': undefined;
  'parity-tokens': undefined;
  'negative-tokens': undefined;
  'token-gift': undefined;
  'cut-four': CutFourSecret;
  'count-tokens': undefined;
  clues: undefined;
  'flip-numbers': undefined;
  'no-detectors': undefined;
  'token-line': undefined;
  careless: undefined;
  guessing: GuessingSecret;
  speed: SpeedSecret;
  'character-pick': undefined;
  'constraint-choice': undefined;
  'constraint-shared': SharedConstraintSecret;
  'weakest-link': WeakestLinkSecret;
  'x-single': undefined;
  'moving-sequence': undefined;
  'constraint-joker': SharedConstraintSecret;
  'flipped-wire': undefined;
  'random-info': undefined;
  'noble-wires': NobleWiresSecret;
  'captain-skips-two': undefined;
  tripwires: undefined;
  circus: CircusSecret;
}

/** The missions' open data on the board: an entry per module of the mission that keeps some. */
export type MissionData = { [K in MissionRule]?: MissionPublicData[K] };

/** The missions' hidden data in the state: an entry per module that keeps some. */
export type MissionSecret = { [K in MissionRule]?: MissionSecretData[K] };

/** A stand in deal order (`createGame`): every first stand from the Captain clockwise, then every second. */
export interface DealStand {
  seat: SeatId;
  /** The stand, from 0. */
  stand: number;
}

/**
 * A deal before it goes on the stands (`createGame`): the stands in deal order, the wires the
 * modules dealt themselves on each (`preset`, a list per stand of `order`) and the rest, shuffled.
 */
export interface Deal {
  order: DealStand[];
  preset: Face[][];
  deck: Face[];
}

/**
 * What `predeal` gets: the stands in deal order, the red and yellow wires drawn for the deal, and every
 * blue wire (not shuffled). A module that draws at random moves `rng.state` on (the shuffle of the deal
 * starts from it).
 */
export interface PreDeal {
  order: readonly DealStand[];
  blue: readonly Face[];
  rng: { state: number };
  red: readonly Face[];
  yellow: readonly Face[];
}

/** A failed Dual Cut, as `onFailedCut` sees it. */
export interface FailedCut {
  /** The active player, who made the cut. */
  by: SeatId;
  /** The teammate whose wires were pointed at. */
  owner: SeatId;
  /** The values named: the Dual Cut's, then the X or Y Ray's. */
  values: readonly NamedValue[];
}

/**
 * What a mission rule makes of a failed Dual Cut: the bomb explodes at once (`explode`), the Info
 * token shows `info` instead of the wire's real value, or the owner of the wires chooses which of
 * the values in `choose` it shows (asked in the `choose-info` answer, even with one wire pointed
 * at).
 */
export type FailedCutRule =
  { explode: MissionExplosion } | { info: InfoValue } | { choose: NamedValue[] };

/** The one move everything waits for (`waitsFor`, `setupStep`): `seat` must send a move of type `prompt`. */
export interface AwaitedMove {
  seat: SeatId;
  prompt: MissionMove['type'];
}

/** A wire its owner does not see, and the reason a cut with it that is wrong explodes the bomb. */
export interface BlindWire {
  wire: WireId;
  reason: MissionExplosion;
}

/** A mission's special rule, as the core rules see it: its hooks, each optional. */
export interface MissionModule<K extends MissionRule = MissionRule> {
  id: K;
  /**
   * After the deal and the Equipment draw, before the setup Info tokens (on a draft): the
   * module puts its pieces in play and writes its entries in `missionData` and `missionSecret`.
   * Anything random draws from `state.rngState`, after the deal, so a seed's deal stays the same.
   */
  setup?(state: GameState, setup: MissionSetup): void;
  /**
   * Before the deal (`createGame`): the wires the module deals itself, a list per stand of
   * `deal.order` (each taken from `deal.red`, `deal.yellow` or `deal.blue`); they are left out of the shuffled
   * deal, which then goes on as usual (mission 13: the red wires, one per expert; mission 35: a random blue
   * wire per stand; mission 41: a yellow wire per expert).
   */
  predeal?(deal: PreDeal): Face[][];
  /**
   * Before the deal goes on the stands (`createGame`, on a draft whose stands are still empty):
   * `true` when the module holds it back for a setup step of its own. It keeps `deal` (in its
   * hidden data; it may take predealt wires off `deal.preset` until the step places them), the
   * stands show `deal.preset` meanwhile, nobody is active (`turn: null`) and the module calls
   * `finishDeal` (`setup.ts`) once the step is over; the modules' `setup` and the setup Info
   * tokens wait until then (mission 13: an expert with two stands chooses the stand of their red
   * wire before the blue wires are dealt, Q63).
   */
  holdDeal?(state: GameState, deal: Deal): boolean;
  /**
   * The tiles of one stand, given in the order they were dealt, in the order they stand, left to
   * right (every tile once; mission 20: the last one dealt goes to the far right). Without the hook
   * a stand is sorted.
   */
  layStand?(dealt: readonly Face[]): Face[];
  /**
   * Whether `wire` stands at the far right of its stand out of the sorted order, cut or not (on a state
   * or a view, open data only; missions 20 and 35: the X wire's place; mission 38: the flipped wire's). A wire the Walkie-Talkies bring
   * to that stand is sorted among the others, left of it (`walkieTalkies.ts`).
   */
  standsApart?(board: Board, wire: WireId): boolean;
  /**
   * The uncut wire whose face its owner does not see and the teammates do (on a state or a view, open data
   * only), or `null`; mission 38. The core never reads its face for its owner: it is not among the wires
   * they hold (`heldOf`), takes no Info token, and no refusal tells anything about it. Only the owner may
   * cut it, without knowing it: as their own wire of a Dual Cut, for any value it may still have, in a
   * Solo Cut that says so (`blind`), or among the red wires they reveal; when it does not fit, the bomb
   * explodes with `reason`.
   */
  blindWire?(board: Board): BlindWire | null;
  /**
   * The module's open entry as `viewer` sees it at `now` (ms since epoch); without the hook the
   * entry is copied as it is. Reads the full state, so it must leave out what the viewer may
   * not see.
   */
  view?(state: GameState, viewer: SeatId | null, now: number): MissionPublicData[K] | undefined;
  /** Moves the platform makes later as `'system'` (a timer running out). */
  schedule?(state: GameState): ScheduledMove<BombBustersSystemMove>[];
  /**
   * Whether the system move `move` may be made at `at` (ms since epoch): `null` when it is not
   * this module's move, else the check (the definition accepts system moves only from
   * `'system'`).
   */
  checkSystem?(state: GameState, move: BombBustersSystemMove, at: number): Check | null;
  /** Plays a system move this module accepted (on a draft). */
  playSystem?(state: GameState, move: BombBustersSystemMove, at: number): void;
  /**
   * After every move (player, system and table moves; on a draft), with the move's time: the
   * module's clock follows the state (a timer starts when play begins, pauses while a seat is
   * held, freezes when the mission ends).
   */
  clock?(state: GameState, at: number): void;
  /**
   * A prepared position replaced the state (test routes only; on a draft): the module's clock
   * starts again from `now` with the time left the state says.
   */
  rebase?(state: GameState, now: number): void;
  /**
   * Who plays next, after the setup tokens (`played` is `null`) and after each turn (`played`
   * just played; on a draft, the mission still going on): `true` when the module set `turn`
   * itself (possibly to `null`: nobody is active), `false` for the usual clockwise order.
   */
  nextTurn?(state: GameState, played: SeatId | null): boolean;
  /**
   * Whether `seat` may make the mission move `move` now (on a state or a view, open data only):
   * `null` when it is not this module's move. The core rules have already checked the game is
   * on, the seat is seated and no answer is pending.
   */
  checkMove?(board: Board, seat: SeatId, move: MissionMove): Check | null;
  /**
   * Plays a mission move this module accepted (on a draft): `true` when the move was the turn's
   * action (mission 13's "cut the 3 red wires"), so the core ends the action as after a cut
   * (`afterAction`), once nothing is awaited (`waitsFor`); `false` or nothing for a move that is not
   * one (Snip!, indicate).
   */
  playMove?(state: GameState, seat: SeatId, move: MissionMove): boolean | void;
  /**
   * A popup is open (on a state or a view, open data only): the seats that have still to press OK
   * (a held seat included), or `null` when none is open. Meanwhile the core rules refuse every
   * move but `ack-popup` (`popup-open`), Equipment and a pending answer included; the answer is
   * asked again once the popup closes (mission 19's timer).
   */
  popup?(board: Board): SeatId[] | null;
  /**
   * One seat must answer the module now (on a state or a view, open data only; during play): the
   * core rules refuse every move but that seat's `prompt` (`answer-first`), Equipment included, and
   * the action that caused it does not end meanwhile. The turn stays where it is; a module whose
   * answers are part of that action returns `true` from `playMove` for each, so the action ends
   * (`afterAction`) with the last one (missions 22 and 27: the tokens after the second yellow cut; mission 39: those after its special action).
   * An answer before the action (mission 29: the guess as a turn begins) returns nothing.
   */
  waitsFor?(board: Board): AwaitedMove | null;
  /**
   * One seat must send the module's move `prompt` in the `info` phase, before the setup Info tokens
   * (on a state or a view, open data only): every other move is refused (`answer-first`). The modules
   * are asked in `Mission.rules` order, again after each such move; nobody is active meanwhile (`turn:
   * null`), and the tokens begin once none awaits anything (`startInfo` in `info.ts`). From mission 31
   * on: the character pick.
   */
  setupStep?(board: Board): AwaitedMove | null;
  /** The module's moves `legalMoves` lists for `seat`, before the checks. */
  moves?(board: Board, seat: SeatId): MissionMove[];
  /**
   * Whether the turn's seat may make the action `move` (Dual Cut, Solo Cut, Reveal Your Red Wires)
   * now under the mission's rules (on a state or a view, open data only): a refusal, or `null`
   * when the module has no objection. Called once the turn is checked, before the action's own
   * rules (mission 18: the active expert indicates first, the indicated seat cuts the card's
   * value only).
   */
  checkAction?(board: Board, seat: SeatId, move: ActionMove): Check | null;
  /**
   * Whether the mission gives `seat` an allowed action of its own besides the rulebook's (on a
   * state or a view, whoever's turn it is; read by `canAct` in `turns.ts`, so a seat with only that
   * action is not skipped: mission 13's "cut the 3 red wires").
   */
  canAct?(board: Board, seat: SeatId): boolean;
  /**
   * Whether the mission leaves `seat` without an allowed action, whatever `canAct` would say (on a
   * state or a view, whoever's turn it is; a view does not know a teammate's faces, so it answers
   * `false` when they matter). Read by `canAct` in `turns.ts`: the turn order skips the seat, and
   * the Coffee Mug refuses it (mission 26: no wire of a faceup Number card's value).
   */
  cannotAct?(board: Board, seat: SeatId): boolean;
  /**
   * Whether `seat` may use the Equipment card of `move` under the mission's rules (on a state or a
   * view, once the card is ready and play is on): a refusal, or `null` when the module has no
   * objection (mission 18: General Radar is run by the game only, Q68).
   */
  checkEquipment?(board: Board, seat: SeatId, move: UseEquipmentMove): Check | null;
  /**
   * The Constraint cards binding `seat` now, whoever's turn it is (on the state, or on that seat's own
   * view: a view of another seat may not know them). The core checks them inside the action and
   * Equipment rules (`constraints.ts`), so a seat they leave without an allowed action is skipped
   * (`canAct`), and the Coffee Mug refuses it. A module that lifts a card under some condition reads it
   * here (missions 31, 32, 34 and 37).
   */
  constraintsOn?(board: Board, seat: SeatId): readonly ConstraintId[];
  /**
   * Whether a Dual Cut or a Solo Cut may be announced with "Ta-da!" now (`tada`; on a state or a view,
   * open data only; mission 42). Without a module that says so it is refused (`no-tada`).
   */
  allowsTada?(board: Board): boolean;
  /**
   * `false`: no Validation token is placed now, whatever is cut (on a state or a view; mission 42 once the
   * Clowns have come).
   */
  placesValidation?(board: Board): boolean;
  /**
   * A cut names `values` (a Dual Cut's value and the X or Y Ray's, with any detector, or a Solo
   * Cut's): a reason when naming them explodes the bomb at once, whatever the wires (the move is
   * accepted, nothing is cut, no answer is asked; the Stabilizer does not stop it), else `null`.
   * Reads only the `Board` (open data).
   */
  onNamed?(board: Board, values: readonly NamedValue[]): MissionExplosion | null;
  /**
   * Whether the clue `clue` may stand for `value` now (on a state or a view, open data only;
   * mission 25). Without a module that has the hook, no clue may be used (`no-clues`).
   */
  checkClue?(board: Board, clue: string, value: PlayValue): Check;
  /** The clue offered for `value` now, or `null` (for `withClues` in `naming.ts`; mission 25). */
  clueOf?(board: Board, value: PlayValue): string | null;
  /**
   * `seat`'s legal move names a value (a Dual Cut with any detector or the X or Y Ray, a Solo Cut,
   * General Radar's question), before it resolves and before `onNamed` (on a draft): the module moves
   * its pieces. It returns `advanced` when it moved the dial because a number was said aloud, `skull`
   * when that ended the mission (the module has called `endMission`: nothing is then cut, asked or
   * answered), else nothing (mission 25).
   */
  named?(state: GameState, seat: SeatId, move: NamingMove): Aloud | null | void;
  /**
   * A Dual Cut failed (no wire pointed at matches and not every one acts as red: the dial would
   * move and a wire would get an Info token), with any detector or the X or Y Ray; reads only the
   * `Board`. `{ explode }` ends the mission at once, before any prompt, with no token and no dial
   * move, whatever the Stabilizer (mission 14's rookie); `{ info }` is the value the token shows,
   * on the wire it goes on as usual (mission 17: on Rhett's wire, the value stated); `{ choose }`
   * lets the owner pick the value among those (mission 17: the X or Y Ray's two values, Q66);
   * `null` for the usual failure. Asked when the cut resolves (an explosion) and again when the token is
   * placed (its value), so it must give the same answer both times.
   */
  onFailedCut?(board: Board, cut: FailedCut): FailedCutRule | null;
  /**
   * After wires are cut by any means (`cutWires`, on a draft), before the Equipment cards unlock:
   * the module counts the cuts it watches and moves its pieces.
   */
  afterCut?(state: GameState, wires: readonly WireId[]): void;
  /**
   * The turn's action is fully resolved (every answer given, the Validation tokens placed; on a
   * draft), before the success check and the next turn, `state.turn` still being the player who
   * acted; not called when the action ended the mission. The module may end it (`endMission`:
   * mission 29's guess that takes the dial to the skull).
   */
  endAction?(state: GameState): void;
  /**
   * A turn of the playing phase begins for `state.turn` (play begins, the turn passes, the Coffee
   * Mug; on a draft): the module may end the mission (`endMission`), or this turn (`endTurnEarly`: mission
   * 34's stuck weakest link).
   */
  startTurn?(state: GameState): void;
  /**
   * An Equipment card (or the answer to the Walkie-Talkies) changed the table during `state.turn`'s turn,
   * before its action (on a draft): what the module checks as a turn begins may no longer hold. Called
   * before the core looks whether the player still has an allowed action (`skipIfStuck`), so a module may
   * lift the Constraint card that holds them back instead of letting the turn pass (mission 31), or end the
   * turn itself with its own penalty (mission 34, `endTurnEarly`), or let the Stabilizer lapse (mission 38).
   */
  midTurn?(state: GameState): void;
  /**
   * Whether every Info token in front of `seat`'s wires is fake on `board` (a state or a view): it
   * means "this wire is NOT this value" (mission 17's Rhett). Read through `infoIsFake` in
   * `hand.ts`.
   */
  fakeInfo?(board: Board, seat: SeatId): boolean;
  /**
   * What a true Info token shows on `wire` (on the state, or on the view of the wire's owner), or
   * `null` when none may go there; without the hook, the wire's own value. Called through
   * `infoTokenOf` in `hand.ts`, never for a wire that acts as red or whose face is hidden, wherever
   * a true token is written or checked: the setup tokens, a failed cut and Post-It (mission 21: the
   * wire's parity; mission 24: how many wires of its value the stand holds, none for 4).
   */
  tokenOf?(board: Board, wire: WireId): InfoValue | null;
  /** Post-It may also go in front of one of the user's own cut blue wires (mission 24). */
  postItOnCut?: true;
  /**
   * Whether no Equipment, personal included, can use `wire` on `board` (a state or a view, open
   * data only; the X wires of missions 20 and 35, mission 38's flipped wire). Read through `ignoresEquipment` in `hand.ts`: a detector or
   * the X or Y Ray cannot point at it (the Super Detector skips it), General Radar does not count
   * it, Post-It, the Labels and the Walkie-Talkies refuse it.
   */
  ignoresEquipment?(board: Board, wire: WireId): boolean;
  /**
   * Whether the Walkie-Talkies, the card or a character's, can neither give nor take `wire` (on a state or a
   * view: `walkieTalkies.ts`). It must say of a player's own wires, and of a teammate's whole hand, the same
   * on the state and on that player's view: a refusal would otherwise tell them a face (mission 41's
   * tripwires).
   */
  cannotMove?(board: Board, wire: WireId): boolean;
  /**
   * Whether the blue wires of `value` act as red wires on `board` (a state or a view): cut only
   * by Reveal Your Red Wires, exploding the bomb when pointed at, never given an Info token
   * (mission 11). Read through `actsAsRed` in `hand.ts`.
   */
  actsAsRed?(board: Board, value: number): boolean;
  /**
   * The setup Info tokens (`info.ts`), on a state or a view: `skips` says a seat places none (the
   * 2-player Captain of missions 11 and 13; missions 39 and 41: every seat, their tokens are drawn); `check` refuses a wire the seat's token may not go on
   * (`null` when the module has no objection; mission 13: only a wire of the drawn token's value;
   * mission 20: not an X wire);
   * `fakes` is how many fake tokens the seat places instead of its one true token (each on another
   * of its wires, with a value given in the move that is not the wire's; 0 for the usual token;
   * mission 17: Rhett places 2); `ownMove` says the seat's step is a mission move of the module's
   * own instead (mission 22's `place-negatives`): `place-info` is refused, `check` and `fakes` are
   * not asked, the seat has a step unless `skips` says otherwise, and the module's `playMove` calls
   * `endInfoStep` (`info.ts`) once it is done.
   */
  infoStep?: {
    skips?(board: Board, seat: SeatId): boolean;
    check?(board: Board, seat: SeatId, slot: Slot, wire: WireId): Check | null;
    fakes?(board: Board, seat: SeatId): number;
    ownMove?(board: Board, seat: SeatId): boolean;
  };
  /**
   * Whether `card`, still locked, may unlock now besides its own pair of wires (on a draft, before
   * the pair is looked at; it may move the module's pieces, such as discarding a Number card whose
   * pair is cut). `false` keeps it locked.
   */
  unlock?(state: GameState, card: BoardEquipment): boolean;
  /**
   * Cards joined the board during play (False Bottom's 2; on a draft), before the cards unlock:
   * the module puts its pieces on them.
   */
  equipmentAdded?(state: GameState, cards: readonly BoardEquipment[]): void;
}

type ModuleRegistry = { [K in MissionRule]?: MissionModule<K> };

let registry: ModuleRegistry | undefined;

/**
 * Every module written, by rule id (each module's task adds its entry), checked against the
 * missions on first use. Built lazily: the module files import the core rules, which import this
 * file, so the registry cannot be read while the files load.
 */
export function missionModules(): ModuleRegistry {
  if (registry) return registry;
  const modules: ModuleRegistry = {
    sequence: sequenceModule,
    'red-value': redValueModule,
    'red-tape': redTapeModule,
    'facedown-equipment': facedownEquipmentModule,
    timer: timerModule,
    snip: snipModule,
    'bat-radar': batRadarModule,
    'red-alert': redAlertModule,
    rookie: rookieModule,
    rhett: rhettModule,
    'x-wires': xWiresModule,
    'parity-tokens': parityTokensModule,
    'negative-tokens': negativeTokensModule,
    'token-gift': tokenGiftModule,
    'cut-four': cutFourModule,
    'count-tokens': countTokensModule,
    clues: cluesModule,
    'flip-numbers': flipNumbersModule,
    'no-detectors': noDetectorsModule,
    'token-line': tokenLineModule,
    careless: carelessModule,
    guessing: guessingModule,
    speed: speedModule,
    'character-pick': characterPickModule,
    'constraint-choice': constraintChoiceModule,
    'constraint-shared': constraintSharedModule,
    'weakest-link': weakestLinkModule,
    'x-single': xSingleModule,
    'moving-sequence': movingSequenceModule,
    'constraint-joker': constraintJokerModule,
    'flipped-wire': flippedWireModule,
    'random-info': randomInfoModule,
    'noble-wires': nobleWiresModule,
    'captain-skips-two': captainSkipsTwoModule,
    tripwires: tripwiresModule,
    circus: circusModule,
  };
  for (const mission of Object.values(MISSIONS)) {
    for (const rule of mission.rules) {
      if (!modules[rule]) throw new Error(`mission ${mission.id}: no module for ${rule}`);
      if (modules[rule].id !== rule) throw new Error(`module ${rule}: wrong id`);
    }
  }
  registry = modules;
  return modules;
}

/** The modules of a mission, in the order its card lists its rules. */
export function modulesOfMission(id: MissionId): MissionModule[] {
  const modules = missionModules();
  return missionOf(id).rules.map((rule) => modules[rule] as MissionModule);
}

/** The modules of the mission played on `board` (a state or a view). */
export const modulesOf = (board: { mission: MissionId }): MissionModule[] =>
  modulesOfMission(board.mission);

/** The open mission data `viewer` sees at `now`: each entry, through its module's `view`. */
export function missionDataFor(state: GameState, viewer: SeatId | null, now: number): MissionData {
  const data: MissionData = structuredClone(state.missionData);
  for (const module of modulesOf(state)) {
    if (!module.view) continue;
    const entry = module.view(state, viewer, now);
    if (entry === undefined) delete data[module.id];
    else (data as Record<MissionRule, unknown>)[module.id] = entry;
  }
  return data;
}

/** The moves the mission's modules want the platform to make later. */
export const missionSchedule = (state: GameState): ScheduledMove<BombBustersSystemMove>[] =>
  modulesOf(state).flatMap((module) => module.schedule?.(state) ?? []);

/** Whether a module accepts the system move `move` at `at` (`no-such-move` when none owns it). */
export function missionCheckSystem(
  state: GameState,
  move: BombBustersSystemMove,
  at: number,
): Check {
  for (const module of modulesOf(state)) {
    const check = module.checkSystem?.(state, move, at) ?? null;
    if (check) return check;
  }
  return fail('no-such-move');
}

/** Plays a system move (on a draft; it must pass `missionCheckSystem`) through its module. */
export function missionPlaySystem(state: GameState, move: BombBustersSystemMove, at: number): void {
  const owner = modulesOf(state).find((module) => module.checkSystem?.(state, move, at));
  owner?.playSystem?.(state, move, at);
}

/** Whether a module of the mission keeps a clock (so the moves need their time). */
export const hasMissionClock = (state: GameState): boolean =>
  modulesOf(state).some((module) => module.clock !== undefined);

/** Runs the modules' `clock` hooks after a move made at `at` (on a draft). */
export function missionClock(state: GameState, at: number): void {
  for (const module of modulesOf(state)) module.clock?.(state, at);
}

/**
 * Who plays next under the mission's rules (on a draft): `true` when a module set `turn` itself,
 * `false` for the usual clockwise order.
 */
export function missionNextTurn(state: GameState, played: SeatId | null): boolean {
  return modulesOf(state).some((module) => module.nextTurn?.(state, played) ?? false);
}

/** Whether `seat` may make the mission move `move` (`not-in-mission` when no module owns it). */
export function missionCheckMove(board: Board, seat: SeatId, move: MissionMove): Check {
  for (const module of modulesOf(board)) {
    const check = module.checkMove?.(board, seat, move) ?? null;
    if (check) return check;
  }
  return fail('not-in-mission');
}

/**
 * Plays a mission move (on a draft; it must pass `missionCheckMove`) through its module: `true`
 * when it was the turn's action (the core then ends the action).
 */
export function missionPlayMove(state: GameState, seat: SeatId, move: MissionMove): boolean {
  const owner = modulesOf(state).find((module) => module.checkMove?.(state, seat, move));
  return owner?.playMove?.(state, seat, move) === true;
}

/** The seats an open popup waits for, or `null` when no module has one open. */
export function missionPopup(board: Board): SeatId[] | null {
  for (const module of modulesOf(board)) {
    const seats = module.popup?.(board) ?? null;
    if (seats) return seats;
  }
  return null;
}

/**
 * The move a module waits for now, or `null` when none does: a setup step before the setup Info tokens
 * (`setupStep`), an answer during play (`waitsFor`).
 */
export function missionWaitsFor(board: Board): AwaitedMove | null {
  if (board.phase === 'over') return null;
  for (const module of modulesOf(board)) {
    const awaited =
      (board.phase === 'info' ? module.setupStep?.(board) : module.waitsFor?.(board)) ?? null;
    if (awaited) return awaited;
  }
  return null;
}

/** The mission moves `seat` could make now, before the checks (for `legalMoves`). */
export const missionMoves = (board: Board, seat: SeatId): MissionMove[] =>
  modulesOf(board).flatMap((module) => module.moves?.(board, seat) ?? []);

/** The first refusal of the action `move` by a module, or `ok` when none objects. */
export function missionCheckAction(board: Board, seat: SeatId, move: ActionMove): Check {
  for (const module of modulesOf(board)) {
    const check = module.checkAction?.(board, seat, move) ?? null;
    if (check && !check.ok) return check;
  }
  return ok;
}

/** Whether a module gives `seat` an allowed action of its own. */
export const missionCanAct = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.canAct?.(board, seat) ?? false);

/** Whether a module leaves `seat` without an allowed action. */
export const missionCannotAct = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.cannotAct?.(board, seat) ?? false);

/** The first refusal of the Equipment card of `move` by a module, or `ok` when none objects. */
export function missionCheckEquipment(board: Board, seat: SeatId, move: UseEquipmentMove): Check {
  for (const module of modulesOf(board)) {
    const check = module.checkEquipment?.(board, seat, move) ?? null;
    if (check && !check.ok) return check;
  }
  return ok;
}

/** The Constraint cards the modules say bind `seat` now. */
export const missionConstraintsOn = (board: Board, seat: SeatId): ConstraintId[] =>
  modulesOf(board).flatMap((module) => module.constraintsOn?.(board, seat) ?? []);

/** Runs the modules' `rebase` hooks (on a draft; test routes only). */
export function missionRebase(state: GameState, now: number): void {
  for (const module of modulesOf(state)) module.rebase?.(state, now);
}

/** Whether naming `values` in a cut explodes the bomb under the mission's rules, and why. */
export function missionOnNamed(
  board: Board,
  values: readonly NamedValue[],
): MissionExplosion | null {
  for (const module of modulesOf(board)) {
    const reason = module.onNamed?.(board, values) ?? null;
    if (reason) return reason;
  }
  return null;
}

/** Whether `value` may be named with `clue` now (`ok` without a clue). */
export function missionCheckClue(board: Board, clue: string | undefined, value: PlayValue): Check {
  if (clue === undefined) return ok;
  const module = modulesOf(board).find((entry) => entry.checkClue);
  return module?.checkClue?.(board, clue, value) ?? fail('no-clues');
}

/** Whether a cut may be announced with "Ta-da!" now (`ok` for one that is not). */
export function missionCheckTada(board: Board, tada: true | undefined): Check {
  if (!tada || modulesOf(board).some((module) => module.allowsTada?.(board) ?? false)) return ok;
  return fail('no-tada');
}

/** Whether Validation tokens are placed now (no module says otherwise). */
export const missionPlacesValidation = (board: Board): boolean =>
  modulesOf(board).every((module) => module.placesValidation?.(board) ?? true);

/** The clue the mission offers for `value` now, or `null` when it offers none. */
export function missionClueOf(board: Board, value: PlayValue): string | null {
  for (const module of modulesOf(board)) {
    const clue = module.clueOf?.(board, value) ?? null;
    if (clue !== null) return clue;
  }
  return null;
}

/**
 * Runs the modules' `named` hooks before a move that names a value resolves (on a draft): what was
 * said aloud, if anything (`skull`: the mission is over, the move does nothing more).
 */
export function missionNamed(state: GameState, seat: SeatId, move: NamingMove): Aloud | null {
  let aloud: Aloud | null = null;
  for (const module of modulesOf(state)) {
    aloud = module.named?.(state, seat, move) ?? aloud;
    if (aloud === 'skull') break;
  }
  return aloud;
}

/** What the mission's rules make of a failed Dual Cut (the first module's rule), or `null`. */
export function missionOnFailedCut(board: Board, cut: FailedCut): FailedCutRule | null {
  for (const module of modulesOf(board)) {
    const rule = module.onFailedCut?.(board, cut) ?? null;
    if (rule) return rule;
  }
  return null;
}

/** Runs the modules' `afterCut` hooks (on a draft). */
export function missionAfterCut(state: GameState, wires: readonly WireId[]): void {
  for (const module of modulesOf(state)) module.afterCut?.(state, wires);
}

/** Runs the modules' `endAction` hooks (on a draft): `true` when one of them ended the mission. */
export function missionEndAction(state: GameState): boolean {
  return modulesOf(state).some((module) => {
    module.endAction?.(state);
    return state.phase === 'over';
  });
}

/** Runs the modules' `startTurn` hooks while the mission goes on (on a draft). */
export function missionStartTurn(state: GameState): void {
  for (const module of modulesOf(state)) {
    if (state.phase !== 'playing') return;
    module.startTurn?.(state);
  }
}

/** Runs the modules' `midTurn` hooks while the mission goes on (on a draft). */
export function missionMidTurn(state: GameState): void {
  for (const module of modulesOf(state)) {
    if (state.phase !== 'playing') return;
    module.midTurn?.(state);
  }
}

/** Whether a module makes the blue wires of `value` act as red wires on `board`. */
export const missionActsAsRed = (board: Board, value: number): boolean =>
  modulesOf(board).some((module) => module.actsAsRed?.(board, value) ?? false);

/** Whether a module makes every Info token on `seat`'s stand fake. */
export const missionFakeInfo = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.fakeInfo?.(board, seat) ?? false);

/**
 * What a true Info token shows on `wire` under the first module with a `tokenOf` hook (`null`: none
 * may go there), or `undefined` when no module has one (the usual tokens).
 */
export const missionTokenOf = (board: Board, wire: WireId): InfoValue | null | undefined =>
  modulesOf(board)
    .find((module) => module.tokenOf)
    ?.tokenOf?.(board, wire);

/** Whether a module lets Post-It go in front of a cut wire. */
export const missionPostItOnCut = (board: Board): boolean =>
  modulesOf(board).some((module) => module.postItOnCut ?? false);

/** Whether a module says no Equipment can use `wire`. */
export const missionIgnoresEquipment = (board: Board, wire: WireId): boolean =>
  modulesOf(board).some((module) => module.ignoresEquipment?.(board, wire) ?? false);

/** Whether a module says the Walkie-Talkies cannot move `wire`. */
export const missionCannotMove = (board: Board, wire: WireId): boolean =>
  modulesOf(board).some((module) => module.cannotMove?.(board, wire) ?? false);

/** Whether a module says `wire` stands at the far right of its stand, out of the sorted order. */
export const missionStandsApart = (board: Board, wire: WireId): boolean =>
  modulesOf(board).some((module) => module.standsApart?.(board, wire) ?? false);

/** The uncut wire a module says its owner does not see, or `null`. */
export function missionBlindWire(board: Board): BlindWire | null {
  for (const module of modulesOf(board)) {
    const blind = module.blindWire?.(board) ?? null;
    if (blind) return blind;
  }
  return null;
}

/** Whether a module says `seat` places no setup Info token. */
export const missionInfoSkips = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.infoStep?.skips?.(board, seat) ?? false);

/** Whether `seat`'s setup step is a module's own move, not `place-info`. */
export const missionInfoOwnMove = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.infoStep?.ownMove?.(board, seat) ?? false);

/** How many fake setup tokens `seat` places instead of its one true token (0: the usual token). */
export const missionInfoFakes = (board: Board, seat: SeatId): number =>
  Math.max(0, ...modulesOf(board).map((module) => module.infoStep?.fakes?.(board, seat) ?? 0));

/** The first refusal of a setup token on `slot` (at `wire`) by a module, or `ok` when none objects. */
export function missionInfoCheck(board: Board, seat: SeatId, slot: Slot, wire: WireId): Check {
  for (const module of modulesOf(board)) {
    const check = module.infoStep?.check?.(board, seat, slot, wire) ?? null;
    if (check && !check.ok) return check;
  }
  return ok;
}

/**
 * The wires the mission's modules deal themselves before the shuffled deal, a list per stand of
 * `deal.order` (empty lists without such a module).
 */
export function missionPredeal(id: MissionId, deal: PreDeal): Face[][] {
  const preset: Face[][] = deal.order.map(() => []);
  for (const module of modulesOfMission(id)) {
    module.predeal?.(deal).forEach((faces, i) => preset[i]?.push(...faces));
  }
  return preset;
}

/**
 * The tiles of a stand (`dealt`, in deal order) in the order they stand: the first module's
 * `layStand`, or sorted.
 */
export function missionLayStand(id: MissionId, dealt: readonly Face[]): Face[] {
  const module = modulesOfMission(id).find((entry) => entry.layStand);
  return module?.layStand?.(dealt) ?? sortFaces(dealt);
}

/**
 * Whether every module lets `card` unlock now besides its own pair (on a draft): each module's
 * `unlock` runs, so each moves its pieces.
 */
export function missionUnlock(state: GameState, card: BoardEquipment): boolean {
  let allowed = true;
  for (const module of modulesOf(state)) {
    if (module.unlock && !module.unlock(state, card)) allowed = false;
  }
  return allowed;
}

/** Runs the modules' `equipmentAdded` hooks (on a draft). */
export function missionEquipmentAdded(state: GameState, cards: readonly BoardEquipment[]): void {
  for (const module of modulesOf(state)) module.equipmentAdded?.(state, cards);
}
