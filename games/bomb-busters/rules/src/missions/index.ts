// The missions: every box's file put together (`training.ts`, `box-1.ts`, ...), with the helpers
// the setup reads. The setup types are in `types.ts`, the mission rule hooks in `modules.ts`.
import { BLUE_VALUES, RED_FACES, YELLOW_FACES, tileOf, type Face } from '../wires';
import { BOX_1_IDS, BOX_1_MISSIONS } from './box-1';
import { BOX_2_IDS, BOX_2_MISSIONS } from './box-2';
import { TRAINING_IDS, TRAINING_MISSIONS } from './training';
import type { Mission, MissionSetup, WireCount } from './types';

export * from './types';

/** Every mission id, box after box (the training missions first). */
export const MISSION_IDS = [...TRAINING_IDS, ...BOX_1_IDS, ...BOX_2_IDS] as const;
export type MissionId = (typeof MISSION_IDS)[number];

export const MISSIONS: Record<MissionId, Mission> = {
  ...TRAINING_MISSIONS,
  ...BOX_1_MISSIONS,
  ...BOX_2_MISSIONS,
};

/** The mission played when none is chosen (the lobby's mission choice comes in phase 06). */
export const DEFAULT_MISSION: MissionId = 'dev';

export const isMissionId = (id: unknown): id is MissionId =>
  typeof id === 'string' && (MISSION_IDS as readonly string[]).includes(id);

export const missionOf = (id: MissionId): Mission => MISSIONS[id];

/** The setup of `mission` for `players` players: its "2 players:" line applied with 2. */
export function setupFor(mission: Mission, players: number): MissionSetup {
  const base: MissionSetup = {
    blueValues: mission.blueValues,
    red: mission.red,
    yellow: mission.yellow,
    equipment: mission.equipment,
    ...(mission.sequence && { sequence: mission.sequence }),
    ...(mission.timerMs !== undefined && { timerMs: mission.timerMs }),
    ...(mission.timerPopups && { timerPopups: mission.timerPopups }),
  };
  return players === 2 && mission.twoPlayers ? { ...base, ...mission.twoPlayers } : base;
}

/** How many tiles a count draws from the box, and how many of them are dealt. */
export function drawnAndDealt(count: WireCount | null): { drawn: number; dealt: number } {
  if (!count) return { drawn: 0, dealt: 0 };
  return count.kind === 'exact'
    ? { drawn: count.count, dealt: count.count }
    : { drawn: count.of, dealt: count.keep };
}

/** The faces a count draws from: `faces` (one color, sorted), cut to its pool if it has one. */
export function poolOf(faces: readonly Face[], count: WireCount | null): Face[] {
  const pool = count?.pool;
  if (!pool) return [...faces];
  const lowest = tileOf(pool.lowest).sortKey;
  const highest = tileOf(pool.highest).sortKey;
  return faces.filter((face) => {
    const key = tileOf(face).sortKey;
    return key >= lowest && key <= highest;
  });
}

/** Throws when a setup asks for tiles the box (or its pool) does not have. */
export function checkSetup(id: string, setup: MissionSetup) {
  const fits = (count: WireCount | null, faces: readonly Face[]) => {
    const pool = count?.pool;
    if (pool && !(faces.includes(pool.lowest) && faces.includes(pool.highest))) return false;
    const { drawn, dealt } = drawnAndDealt(count);
    return drawn <= poolOf(faces, count).length && dealt <= drawn && dealt >= 0;
  };
  const bluesOk =
    setup.blueValues.every((value) => BLUE_VALUES.includes(value)) &&
    new Set(setup.blueValues).size === setup.blueValues.length;
  if (!bluesOk || !fits(setup.red, RED_FACES) || !fits(setup.yellow, YELLOW_FACES)) {
    throw new Error(`mission ${id}: setup does not fit the box`);
  }
}

for (const [id, mission] of Object.entries(MISSIONS)) {
  if (mission.id !== id) throw new Error(`mission ${id}: wrong id`);
  checkSetup(mission.id, setupFor(mission, 3));
  checkSetup(mission.id, setupFor(mission, 2));
}
