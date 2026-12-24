// The plain board's words for seats, values, wires and missions (texts from the game's locale
// files; the drawn board comes in Bomb Busters 03).
import {
  MAX_PLAYERS,
  MISSION_IDS,
  clueById,
  infoTokenOf,
  slotAt,
  valueOf,
  type WireId,
  minPlayersOf,
  missionOf,
  parseWireId,
  tileOf,
  type DetectorKind,
  type Face,
  type InfoValue,
  type MissionId,
  type PlayValue,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import { playerName, type SeatPresence } from '@platform/ui/game';
import i18n from '@platform/ui/i18n';
import { NS, t } from '../i18n';

/** A seat's player by name, or "Player N" when nobody was seen there. */
export function seatName(presence: SeatPresence | null, seat: SeatId): string {
  return playerName(presence, seat) ?? t('board.seat', { n: seat.slice(1) });
}

/** A value as named in play (a blue number, "Yellow" or "Red"), or as an Info token shows it. */
export function valueLabel(value: PlayValue | InfoValue): string {
  if (value === 'yellow') return t('values.yellow');
  if (value === 'red') return t('values.red');
  if (typeof value === 'string') return t(`values.${value}`);
  return String(value);
}

/** A clue (mission 25) in words: its sentence, or the drawing's generic name; never its number. */
export function clueText(id: string): string {
  const kind = clueById(id)?.kind;
  if (!kind) return '?';
  return t((kind === 'text' ? `clues.${id}` : `clues.${kind}`) as 'clues.fingers');
}

/**
 * A value a player named, as the table heard it: the clue in quotes when it was named with one
 * (mission 25: a view has no number then), else the value.
 */
export function namedLabel(value: PlayValue | undefined, clue?: string): string {
  if (clue !== undefined) return t('clues.quoted', { clue: clueText(clue) });
  return value === undefined ? '?' : valueLabel(value);
}

/** A tile's face as printed, with its color for red and yellow tiles ("Yellow 4.1"). */
export function faceLabel(face: Face): string {
  const tile = tileOf(face);
  if (tile.color === 'yellow') return t('values.yellowFace', { face });
  if (tile.color === 'red') return t('values.redFace', { face });
  return face;
}

/** A wire by its owner and place: "Ann, wire 4", or "Ann, stand 2, wire 4" with two stands. */
export function wireLabel(view: TableView, presence: SeatPresence | null, id: string): string {
  const place = parseWireId(id);
  if (!place) return id;
  const name = seatName(presence, place.seat);
  return (view.stands[place.seat]?.length ?? 0) > 1
    ? t('board.wireOnStand', { name, stand: place.stand, position: place.position })
    : t('board.wire', { name, position: place.position });
}

/** Wires in a sentence: "Ann, wire 2, Ann, wire 3 and Ann, wire 5". */
export function wiresLabel(
  view: TableView,
  presence: SeatPresence | null,
  wires: readonly string[],
): string {
  const names = wires.map((wire) => wireLabel(view, presence, wire));
  const last = names.pop();
  return names.length ? `${names.join(', ')}${t('actions.and')}${last}` : (last ?? '');
}

/**
 * The detector (or the X or Y Ray alone) of a Dual Cut by name: "Triple Detector", or "Triple
 * Detector (personal)" when it was the player's own character card.
 */
export function detectorLabel({
  detector,
  personal,
  rayPersonal,
}: {
  detector?: DetectorKind;
  personal?: true;
  rayPersonal?: true;
}): string {
  const name = t(`detectors.${detector ?? 'ray'}`);
  return (detector ? personal : rayPersonal) ? t('detectors.personal', { name }) : name;
}

/**
 * The wires a detector pointed at: the stand for the Super Detector ("Ann's stand", "Ann's stand
 * 2" with two stands), else each wire.
 */
export function pointedLabel(
  view: TableView,
  presence: SeatPresence | null,
  detector: DetectorKind | undefined,
  wires: readonly string[],
): string {
  const place = wires[0] ? parseWireId(wires[0]) : null;
  if (detector !== 'super' || !place) return wiresLabel(view, presence, wires);
  const name = seatName(presence, place.seat);
  return (view.stands[place.seat]?.length ?? 0) > 1
    ? t('last.standN', { name, stand: place.stand })
    : t('last.stand', { name });
}

/**
 * A box mission's title or subtitle as printed (`missionNames` in the locale, so a language can
 * translate it); the card's own English text for a mission with no entry.
 */
export function missionTitle(id: MissionId, part: 'title' | 'subtitle' = 'title'): string {
  const key = `missionNames.${id}.${part}`;
  if (i18n.exists(key, { ns: NS })) return t(key as 'missionNames.m9.title');
  return missionOf(id).card?.[part] ?? '';
}

/** A mission's name: "Mission 3 - TRAINING, Day 3", or the development mission's. */
export function missionName(id: MissionId): string {
  const mission = missionOf(id);
  if (mission.number === null || !mission.card) return t('board.missionDev');
  return t('lobby.missionOption', { number: mission.number, title: missionTitle(id) });
}

/**
 * The first printed mission after `id` that `players` can play (after 33, a table of 2 goes on to 35: Q129),
 * or `null` when none is written yet.
 */
export function nextMission(id: MissionId, players = MAX_PLAYERS): MissionId | null {
  const number = missionOf(id).number;
  if (number === null) return null;
  const next = MISSION_IDS.map(missionOf)
    .filter((m) => !m.development && m.number !== null && m.number > number)
    .sort((a, b) => a.number! - b.number!)
    .find((m) => players >= minPlayersOf(m.id));
  return next?.id ?? null;
}

type MissionTextKey = `missions.${'training' | 'm8' | 'm19' | 'dev'}.${'success' | 'failure'}`;

/** The mission's success or failure text (the generic training one if the card prints none). */
export function missionText(id: MissionId, won: boolean): string {
  const texts = missionOf(id).texts;
  const key = texts ? (won ? texts.success : texts.failure) : null;
  return t((key ?? `missions.training.${won ? 'success' : 'failure'}`) as MissionTextKey);
}

/** The villain's extra line for a loss by time (mission 19), or `null` when the mission has none. */
export function missionTimeUpText(id: MissionId): string | null {
  const key = missionOf(id).texts?.timeUp;
  return key ? t(key as 'missions.m19.timeUp') : null;
}

/**
 * The line saying which token a wire of the player's own would take, for the missions that
 * replace the Info tokens (even / odd, x1 / x2 / x3); `null` where the token is the plain number.
 */
export function tokenHint(view: TableView, wire: string): string | null {
  const found = slotAt(view, wire as WireId);
  if (!found || typeof valueOf(found.slot) !== 'number') return null;
  const token = infoTokenOf(view, wire as WireId);
  if (token === null) return t('actions.tokenNone');
  if (typeof token === 'number' || token === 'yellow') return null;
  return t('actions.tokenWillBe', { token: valueLabel(token) });
}
