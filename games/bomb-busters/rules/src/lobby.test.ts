// Bomb Busters 06: the lobby's choices (players 2-5, a mission) and the config built from them.
import { describe, expect, it } from 'vitest';
import { bombBusters, bombBustersConfigSchema, bombBustersLobbySchema } from './definition';
import { MISSION_IDS } from './missions';

describe('the lobby schema', () => {
  it.each([2, 3, 4, 5])('accepts %i players', (players) => {
    expect(bombBustersLobbySchema.parse({ players })).toEqual({ players });
    expect(bombBustersConfigSchema.parse({ players }).players).toBe(players);
  });

  it.each([-1, 0, 1, 6, 10, 2.5, NaN, '3', null, true])('refuses players = %s', (players) => {
    expect(bombBustersLobbySchema.safeParse({ players }).success).toBe(false);
    expect(bombBustersConfigSchema.safeParse({ players }).success).toBe(false);
  });

  it('accepts every mission id, the development data (`dev`) as is', () => {
    expect(MISSION_IDS).toHaveLength(43);
    expect(MISSION_IDS).toContain('m19');
    expect(MISSION_IDS).toContain('m29');
    expect(MISSION_IDS).toContain('m30');
    expect(MISSION_IDS).toContain('m42');
    for (const mission of MISSION_IDS) {
      expect(bombBustersLobbySchema.parse({ mission })).toEqual({ mission });
      expect(bombBustersConfigSchema.parse({ players: 3, mission })).toEqual({
        players: 3,
        mission,
      });
    }
  });

  it.each(['', 'm0', 'm43', 'M1', 'mission-1', 'dev ', 1, null, {}])(
    'refuses the mission %j',
    (mission) => {
      expect(bombBustersLobbySchema.safeParse({ mission }).success).toBe(false);
      expect(bombBustersConfigSchema.safeParse({ mission }).success).toBe(false);
    },
  );

  it('refuses a request that is not an object', () => {
    for (const bad of [null, 5, 'm1', [2]]) {
      expect(bombBustersLobbySchema.safeParse(bad).success).toBe(false);
    }
  });

  it('leaves out what a player may not choose, and fills the defaults of the config', () => {
    expect(bombBustersLobbySchema.parse({ players: 4, mission: 'm2', seed: 7, timer: 1 })).toEqual({
      players: 4,
      mission: 'm2',
    });
    expect(bombBusters.configSchema.parse({})).toEqual({ players: 2, mission: 'dev' });
    expect(bombBusters.configSchema.parse({ mission: 'm8' })).toEqual({
      players: 2,
      mission: 'm8',
    });
  });
});
