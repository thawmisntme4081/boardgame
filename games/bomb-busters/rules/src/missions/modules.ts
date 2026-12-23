// The mission rule hooks (Bomb Busters 07): each special rule of a mission is a `MissionModule`,
// registered here by its rule id (`MISSION_RULES`) and listed by the missions that use it
// (`Mission.rules`). The core rules ask `modulesOf(board)` for the board's modules and call their
// hooks; they never test for a mission or a rule by name. The training missions use none.
//
// A module keeps its open data in `Board.missionData[rule]` (copied into every view, through its
// `view` hook when it has one) and its hidden data, such as a deck's order, in
// `GameState.missionSecret[rule]` (never copied into a view).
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
// before anything else: the same three places, mission 19), `checkAction` (an action the turn's seat may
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
// token) came with mission 13.
import type { ScheduledMove } from '@platform/engine';
import type { BoardEquipment } from '../equipment';
import type { ActionMove, BombBustersSystemMove, MissionMove, UseEquipmentMove } from '../moves';
import {
  fail,
  ok,
  type Board,
  type Check,
  type GameState,
  type InfoValue,
  type MissionExplosion,
  type SeatId,
  type Slot,
  type WireId,
} from '../types';
import type { Face, NamedValue } from '../wires';
import { batRadarModule, type BatRadarData, type BatRadarSecret } from './batRadar';
import {
  facedownEquipmentModule,
  type FacedownData,
  type FacedownSecret,
} from './facedownEquipment';
import { MISSIONS, missionOf, type MissionId } from './index';
import { redAlertModule, type RedAlertData, type RedAlertSecret } from './redAlert';
import { redTapeModule, type RedTapeSecret } from './redTape';
import { redValueModule, type RedValueData } from './redValue';
import { rhettModule } from './rhett';
import { rookieModule } from './rookie';
import { sequenceModule, type SequenceData, type SequenceSecret } from './sequence';
import { snipModule, type SnipData } from './snip';
import { timerModule, type TimerData, type TimerSecret } from './timer';
import type { MissionRule, MissionSetup } from './types';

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

/** What `predeal` gets: the stands in deal order and the red and yellow wires drawn for the deal. */
export interface PreDeal {
  order: readonly DealStand[];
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
   * `deal.order` (each taken from `deal.red` / `deal.yellow`); they are left out of the shuffled
   * deal, which then goes on as usual (mission 13: the red wires, one per expert).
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
   * (`afterAction`); `false` or nothing for a move that is not one (Snip!, indicate).
   */
  playMove?(state: GameState, seat: SeatId, move: MissionMove): boolean | void;
  /**
   * A popup is open (on a state or a view, open data only): the seats that have still to press OK
   * (a held seat included), or `null` when none is open. Meanwhile the core rules refuse every
   * move but `ack-popup` (`popup-open`), Equipment and a pending answer included; the answer is
   * asked again once the popup closes (mission 19's timer).
   */
  popup?(board: Board): SeatId[] | null;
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
   * Whether `seat` may use the Equipment card of `move` under the mission's rules (on a state or a
   * view, once the card is ready and play is on): a refusal, or `null` when the module has no
   * objection (mission 18: General Radar is run by the game only, Q68).
   */
  checkEquipment?(board: Board, seat: SeatId, move: UseEquipmentMove): Check | null;
  /**
   * A cut names `values` (a Dual Cut's value and the X or Y Ray's, with any detector, or a Solo
   * Cut's): a reason when naming them explodes the bomb at once, whatever the wires (the move is
   * accepted, nothing is cut, no answer is asked; the Stabilizer does not stop it), else `null`.
   * Reads only the `Board` (open data).
   */
  onNamed?(board: Board, values: readonly NamedValue[]): MissionExplosion | null;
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
   * A turn of the playing phase begins for `state.turn` (play begins, the turn passes, the Coffee
   * Mug; on a draft): the module may end the mission (`endMission`).
   */
  startTurn?(state: GameState): void;
  /**
   * Whether every Info token in front of `seat`'s wires is fake on `board` (a state or a view): it
   * means "this wire is NOT this value" (mission 17's Rhett). Read through `infoIsFake` in
   * `hand.ts`.
   */
  fakeInfo?(board: Board, seat: SeatId): boolean;
  /**
   * Whether the blue wires of `value` act as red wires on `board` (a state or a view): cut only
   * by Reveal Your Red Wires, exploding the bomb when pointed at, never given an Info token
   * (mission 11). Read through `actsAsRed` in `hand.ts`.
   */
  actsAsRed?(board: Board, value: number): boolean;
  /**
   * The setup Info tokens (`info.ts`), on a state or a view: `skips` says a seat places none (the
   * 2-player Captain of missions 11 and 13); `check` refuses a wire the seat's token may not go on
   * (`null` when the module has no objection; mission 13: only a wire of the drawn token's value);
   * `fakes` is how many fake tokens the seat places instead of its one true token (each on another
   * of its wires, with a value given in the move that is not the wire's; 0 for the usual token;
   * mission 17: Rhett places 2).
   */
  infoStep?: {
    skips?(board: Board, seat: SeatId): boolean;
    check?(board: Board, seat: SeatId, slot: Slot): Check | null;
    fakes?(board: Board, seat: SeatId): number;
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

/** The first refusal of the Equipment card of `move` by a module, or `ok` when none objects. */
export function missionCheckEquipment(board: Board, seat: SeatId, move: UseEquipmentMove): Check {
  for (const module of modulesOf(board)) {
    const check = module.checkEquipment?.(board, seat, move) ?? null;
    if (check && !check.ok) return check;
  }
  return ok;
}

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

/** Runs the modules' `startTurn` hooks while the mission goes on (on a draft). */
export function missionStartTurn(state: GameState): void {
  for (const module of modulesOf(state)) {
    if (state.phase !== 'playing') return;
    module.startTurn?.(state);
  }
}

/** Whether a module makes the blue wires of `value` act as red wires on `board`. */
export const missionActsAsRed = (board: Board, value: number): boolean =>
  modulesOf(board).some((module) => module.actsAsRed?.(board, value) ?? false);

/** Whether a module makes every Info token on `seat`'s stand fake. */
export const missionFakeInfo = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.fakeInfo?.(board, seat) ?? false);

/** Whether a module says `seat` places no setup Info token. */
export const missionInfoSkips = (board: Board, seat: SeatId): boolean =>
  modulesOf(board).some((module) => module.infoStep?.skips?.(board, seat) ?? false);

/** How many fake setup tokens `seat` places instead of its one true token (0: the usual token). */
export const missionInfoFakes = (board: Board, seat: SeatId): number =>
  Math.max(0, ...modulesOf(board).map((module) => module.infoStep?.fakes?.(board, seat) ?? 0));

/** The first refusal of a setup token on `slot` by a module, or `ok` when none objects. */
export function missionInfoCheck(board: Board, seat: SeatId, slot: Slot): Check {
  for (const module of modulesOf(board)) {
    const check = module.infoStep?.check?.(board, seat, slot) ?? null;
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
