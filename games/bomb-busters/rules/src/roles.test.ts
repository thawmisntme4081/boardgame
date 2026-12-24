// Missions 14 and 17, the character roles (Bomb Busters 07; Q47, Q48, Q51-Q54, Q65-Q67): the
// rookie, whose failed Dual Cut explodes the bomb and who cannot use the Stabilizer, and Rhett
// Herrings, whose Info tokens are fake, who chooses the token's value after the X or Y Ray and who
// uses no Equipment card.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment, EquipmentId } from './equipment';
import { infoIsFake } from './hand';
import { legalMoves } from './legal';
import type { MissionId } from './missions';
import type { BombBustersMove } from './moves';
import { built, deal, play, seatsFor, settle, why } from './test-utils';
import type { Hands } from './test-utils';
import type { CharacterRole, GameState } from './types';
import { gameViewFor } from './views';

const card = (id: EquipmentId): BoardEquipment => ({
  id,
  unlocked: true,
  used: false,
  usedBy: null,
});
const cut = (target: string, value: number, own: string, extra: object = {}): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own, ...extra }) as never;
const use = (id: EquipmentId, params: object = {}): BombBustersMove =>
  ({ type: 'use-equipment', card: id, params }) as never;

/** `mission` with p1 (the Captain) playing `role`. */
function withRole(
  mission: MissionId,
  role: CharacterRole,
  hands: Hands,
  patch: Partial<GameState> = {},
): GameState {
  const state = built(mission, hands, patch);
  state.characters.p1!.role = role;
  return state;
}

describe('the roles are dealt to the Captain`s seat', () => {
  it.each([
    ['m14', 'rookie'],
    ['m17', 'rhett'],
  ] as const)(
    'mission %s: the Captain card holder is %s, no other card has a role',
    (mission, role) => {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 8; seed++) {
          const game = deal(mission, players, seed);
          for (const seat of game.seats) {
            expect(game.characters[seat]!.role).toBe(seat === game.captain ? role : undefined);
          }
          // Public: every seat's view carries it.
          for (const seat of game.seats) {
            expect(gameViewFor(game, seat).characters[game.captain]!.role).toBe(role);
          }
        }
      }
    },
  );

  it('leaves the other missions without roles', () => {
    expect(Object.values(deal('m9', 3, 1).characters).every((c) => c.role === undefined)).toBe(
      true,
    );
  });
});

describe('mission 14: the rookie', () => {
  const hands: Hands = { p1: [['1', '2', '5']], p2: [['3', '4', '3.5']] };
  const rookie = (patch: Partial<GameState> = {}) => withRole('m14', 'rookie', hands, patch);
  const teammate = (patch: Partial<GameState> = {}) =>
    withRole('m14', 'rookie', hands, { turn: 'p2', ...patch });

  it('explodes the bomb when the rookie`s Dual Cut fails: reason `rookie`, no token, no dial move', () => {
    const state = play(rookie(), 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(state.ended).toEqual({ won: false, reason: 'rookie' });
    expect(state.lastAction).toMatchObject({ type: 'dual-cut', result: 'rookie' });
    expect(state.stands.p2![0]!.every((slot) => slot.info === null)).toBe(true);
    expect(state.dial).toBe(rookie().dial);
    expect(state.pending).toBeNull();
  });

  it('lets a Dual Cut that succeeds go on', () => {
    const ok = withRole('m14', 'rookie', { p1: [['3', '5']], p2: [['3', '4']] });
    const state = play(ok, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(state.phase).toBe('playing');
    expect(state.stands.p2![0]![0]!.status).toBe('cut');
  });

  it('explodes for a failed Double Detector cut, before any prompt', () => {
    const state = play(
      rookie(),
      'p1',
      cut('p2:1:1', 1, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(state.ended).toEqual({ won: false, reason: 'rookie' });
    expect(state.pending).toBeNull();
    expect(state.characters.p1!.used).toBe(true);
  });

  it('does not explode a detector cut that succeeds, or asks the teammate to choose', () => {
    const two = withRole('m14', 'rookie', { p1: [['3', '5']], p2: [['3', '3']] });
    const pointed = play(
      two,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(pointed.phase).toBe('playing');
    expect(pointed.pending).toMatchObject({ seat: 'p2', prompt: 'choose-cut' });
  });

  it('explodes for a failed Triple Detector, Super Detector and X or Y Ray cut', () => {
    const wide: Hands = { p1: [['1', '2', '5']], p2: [['3', '4', '6', '8']] };
    const cards = [card('triple-detector'), card('super-detector'), card('x-or-y-ray')];
    const cuts: BombBustersMove[] = [
      cut('p2:1:1', 1, 'p1:1:1', { detector: 'triple', second: 'p2:1:2', third: 'p2:1:3' }),
      cut('p2:1:1', 1, 'p1:1:1', { detector: 'super' }),
      cut('p2:1:1', 1, 'p1:1:1', { ray: { value: 2, own: 'p1:1:2' } }),
    ];
    for (const move of cuts) {
      const state = play(withRole('m14', 'rookie', wide, { equipment: cards }), 'p1', move);
      expect(state.ended, JSON.stringify(move)).toEqual({ won: false, reason: 'rookie' });
    }
  });

  it('keeps a pointed red wire a `red-wire` explosion', () => {
    const state = play(rookie(), 'p1', cut('p2:1:3', 1, 'p1:1:1'));
    expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('refuses the rookie the Stabilizer, and lets a teammate use it', () => {
    const state = rookie({ equipment: [card('stabilizer')] });
    expect(why(state, 'p1', use('stabilizer'))).toBe('rookie-no-stabilizer');
    expect(why(state, 'p2', use('stabilizer'))).toBe('not-your-turn');
    const mate = teammate({ equipment: [card('stabilizer')] });
    expect(why(mate, 'p2', use('stabilizer'))).toBe('ok');
    // Not on the rookie's legal moves.
    const listed = legalMoves(state, 'p1').filter((m) => m.type === 'use-equipment');
    expect(listed.some((m) => m.card === 'stabilizer')).toBe(false);
  });

  it('lets the rookie use the other cards, a Solo Cut and the Double Detector', () => {
    const state = rookie({ equipment: [card('rewinder'), card('post-it')], dial: 4 });
    expect(why(state, 'p1', use('rewinder'))).toBe('ok');
    expect(why(state, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('ok');
    const solo = withRole('m14', 'rookie', { p1: [['3', '3', '3', '3']], p2: [['5']] });
    expect(play(solo, 'p1', { type: 'solo-cut', value: 3 }).phase).toBe('playing');
  });

  it('does not explode a teammate`s failed cut: the usual token and dial move', () => {
    const state = play(teammate(), 'p2', cut('p1:1:1', 3, 'p2:1:1'));
    expect(state.phase).toBe('playing');
    expect(state.stands.p1![0]![0]!.info).toBe(1);
    expect(state.dial).toBe(teammate().dial + 1);
  });
});

describe('mission 17: Rhett`s fake setup tokens (Q67)', () => {
  const rhett = (hands: Hands) => {
    const state = withRole('m17', 'rhett', hands, { phase: 'info' });
    return state;
  };
  const token = (wire: string, value?: number): BombBustersMove =>
    ({ type: 'place-info', wire, ...(value !== undefined && { value }) }) as never;
  const hands: Hands = { p1: [['3', '5', '8', '3.5']], p2: [['1', '2']] };

  it('asks 2 fake tokens of Rhett on 2 different wires, a value that is not the wire`s', () => {
    let state = rhett(hands);
    expect(why(state, 'p1', token('p1:1:1', 3))).toBe('not-fake');
    expect(why(state, 'p1', token('p1:1:1'))).toBe('not-fake');
    expect(why(state, 'p1', token('p1:1:1', 13))).toBe('bad-value');
    expect(why(state, 'p1', token('p1:1:1', 0))).toBe('bad-value');
    expect(why(state, 'p1', token('p1:1:4', 7))).toBe('info-on-red');
    expect(why(state, 'p1', token('p2:1:1', 7))).toBe('not-your-wire');
    expect(why(state, 'p1', token('p1:1:1', 9))).toBe('ok');
    state = play(state, 'p1', token('p1:1:1', 9));
    expect(state.stands.p1![0]![0]!.info).toBe(9);
    // Rhett keeps the turn for the second one, which may not repeat the wire.
    expect(state.turn).toBe('p1');
    expect(state.phase).toBe('info');
    expect(why(state, 'p1', token('p1:1:1', 4))).toBe('has-info');
    state = play(state, 'p1', token('p1:1:2', 3));
    expect(state.stands.p1![0]![1]!.info).toBe(3);
    expect(state.turn).toBe('p2');
  });

  it('lets several tokens carry the same value, on either stand', () => {
    const two = rhett({
      p1: [
        ['3', '5'],
        ['8', '9'],
      ],
      p2: [['1', '2']],
    });
    let state = play(two, 'p1', token('p1:1:1', 7));
    state = play(state, 'p1', token('p1:2:1', 7));
    expect([state.stands.p1![0]![0]!.info, state.stands.p1![1]![0]!.info]).toEqual([7, 7]);
  });

  it('refuses a `value` from anyone but Rhett, and wants a blue wire from them', () => {
    let state = play(play(rhett(hands), 'p1', token('p1:1:1', 9)), 'p1', token('p1:1:2', 3));
    expect(why(state, 'p2', token('p2:1:1', 5))).toBe('no-fake-info');
    expect(why(state, 'p2', token('p2:1:1'))).toBe('ok');
    state = play(state, 'p2', token('p2:1:1'));
    expect(state.stands.p2![0]![0]!.info).toBe(1);
    expect(state.phase).toBe('playing');
  });

  it('lists Rhett`s tokens in the legal moves: every wire with every other value', () => {
    const moves = legalMoves(gameViewFor(rhett(hands), 'p1'), 'p1');
    expect(moves.every((m) => m.type === 'place-info' && m.value !== undefined)).toBe(true);
    // 3 blue wires x 11 other values; the red wire never.
    expect(moves).toHaveLength(33);
    expect(moves.some((m) => m.type === 'place-info' && m.wire === 'p1:1:4')).toBe(false);
  });

  it('plays the dealt setup through for 2 to 5 players', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 10; seed++) {
        const dealt = deal('m17', players, seed);
        const state = settle(dealt);
        expect(state.phase).toBe('playing');
        const tokens = state.stands[dealt.captain]!.flat().filter((s) => s.info !== null);
        expect(tokens).toHaveLength(2);
        for (const slot of tokens) expect(String(slot.info)).not.toBe(slot.face);
        // Every other seat placed one true token.
        for (const seat of seatsFor(players).filter((s) => s !== dealt.captain)) {
          const own = state.stands[seat]!.flat().filter((s) => s.info !== null);
          expect(own.length).toBeLessThanOrEqual(1);
          for (const slot of own) expect(String(slot.info)).toBe(slot.face);
        }
      }
    }
  });
});

describe('mission 17: Rhett in play', () => {
  const hands: Hands = { p1: [['3', '5', '8', '8']], p2: [['1', '2', '9']], p3: [['4', '6']] };
  const rhett = (patch: Partial<GameState> = {}) => withRole('m17', 'rhett', hands, patch);

  it('marks every token on Rhett`s stand as fake, and no other', () => {
    const state = rhett();
    expect(infoIsFake(state, 'p1')).toBe(true);
    expect(infoIsFake(state, 'p2')).toBe(false);
    expect(infoIsFake(gameViewFor(state, 'p2'), 'p1')).toBe(true);
    expect(infoIsFake(built('m9', hands), 'p1')).toBe(false);
  });

  it('puts the value stated on Rhett`s wire after a teammate`s failed cut (Q51)', () => {
    const state = play(rhett({ turn: 'p2' }), 'p2', cut('p1:1:2', 1, 'p2:1:1'));
    expect(state.stands.p1![0]![1]!.info).toBe(1);
    expect(state.dial).toBe(rhett().dial + 1);
    expect(state.lastAction).toMatchObject({ result: 'info' });
  });

  it('gives Rhett`s own failed cut the true token on the teammate`s wire', () => {
    const state = play(rhett(), 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(state.stands.p2![0]![0]!.info).toBe(1);
  });

  it('with a detector, Rhett chooses the wire and the token carries the value stated (Q53)', () => {
    const pointed = play(
      rhett({ turn: 'p2' }),
      'p2',
      cut('p1:1:2', 1, 'p2:1:1', { detector: 'double', second: 'p1:1:3' }),
    );
    expect(pointed.pending).toMatchObject({ seat: 'p1', prompt: 'choose-info' });
    const state = play(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:3' });
    expect(state.stands.p1![0]![2]!.info).toBe(1);
    expect(state.stands.p1![0]![1]!.info).toBeNull();
  });

  it('with the X or Y Ray alone, asks Rhett which value the token shows, even for 1 wire (Q66)', () => {
    const start = rhett({ turn: 'p2', equipment: [card('x-or-y-ray')] });
    const pointed = play(
      start,
      'p2',
      cut('p1:1:2', 1, 'p2:1:1', { ray: { value: 2, own: 'p2:1:2' } }),
    );
    // Nothing is placed yet: Rhett answers.
    expect(pointed.pending).toMatchObject({
      kind: 'detector',
      seat: 'p1',
      by: 'p2',
      wires: ['p1:1:2'],
      value: 1,
      ray: 2,
      prompt: 'choose-info',
    });
    expect(pointed.pending).not.toHaveProperty('detector');
    expect(pointed.stands.p1![0]![1]!.info).toBeNull();
    expect(pointed.dial).toBe(start.dial);
    // The others see the pending answer without the prompt; only Rhett has moves.
    expect(gameViewFor(pointed, 'p3').pending).not.toHaveProperty('prompt');
    expect(legalMoves(gameViewFor(pointed, 'p2'), 'p2')).toEqual([]);
    expect(legalMoves(gameViewFor(pointed, 'p1'), 'p1')).toEqual([
      { type: 'choose-info', wire: 'p1:1:2', value: 1 },
      { type: 'choose-info', wire: 'p1:1:2', value: 2 },
    ]);
    // A value is needed, and only one of the two named.
    expect(why(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:2' })).toBe('choose-info-value');
    expect(why(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:2', value: 7 })).toBe(
      'choose-info-value',
    );
    for (const value of [1, 2]) {
      const state = play(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:2', value });
      expect(state.stands.p1![0]![1]!.info).toBe(value);
      expect(state.dial).toBe(start.dial + 1);
      expect(state.pending).toBeNull();
      expect(state.turn).toBe('p3');
      expect(state.lastAction).toMatchObject({
        type: 'dual-cut',
        result: 'info',
        value: 1,
        ray: 2,
      });
    }
  });

  it('with the X or Y Ray and a detector, Rhett chooses the wire and the value (Q53, Q66)', () => {
    const pointed = play(
      rhett({ turn: 'p2', equipment: [card('x-or-y-ray')] }),
      'p2',
      cut('p1:1:2', 1, 'p2:1:1', {
        detector: 'double',
        second: 'p1:1:3',
        ray: { value: 2, own: 'p2:1:2' },
      }),
    );
    expect(pointed.pending).toMatchObject({
      seat: 'p1',
      prompt: 'choose-info',
      detector: 'double',
    });
    expect(legalMoves(pointed, 'p1')).toHaveLength(4);
    const state = play(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:3', value: 2 });
    expect(state.stands.p1![0]![2]!.info).toBe(2);
    expect(state.stands.p1![0]![1]!.info).toBeNull();
  });

  it('refuses a value in the answer when the token`s value is not Rhett`s to choose', () => {
    // A detector with a single value on Rhett's wires: the value stated, no choice.
    const pointed = play(
      rhett({ turn: 'p2' }),
      'p2',
      cut('p1:1:2', 1, 'p2:1:1', { detector: 'double', second: 'p1:1:3' }),
    );
    expect(why(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:3', value: 1 })).toBe(
      'no-info-value',
    );
    // Outside mission 17, never.
    const other = play(
      built('m1', hands, { turn: 'p2' }),
      'p2',
      cut('p1:1:2', 1, 'p2:1:1', { detector: 'double', second: 'p1:1:3' }),
    );
    expect(why(other, 'p1', { type: 'choose-info', wire: 'p1:1:3', value: 1 })).toBe(
      'no-info-value',
    );
  });

  it('gives another teammate`s wire the true token after the X or Y Ray, with no prompt', () => {
    const state = play(
      rhett({ turn: 'p2', equipment: [card('x-or-y-ray')] }),
      'p2',
      cut('p3:1:1', 1, 'p2:1:1', { ray: { value: 2, own: 'p2:1:2' } }),
    );
    expect(state.pending).toBeNull();
    expect(state.stands.p3![0]![0]!.info).toBe(4);
  });

  it('refuses Rhett every Equipment card, and the Dual Cut cards', () => {
    const cards = [
      card('rewinder'),
      card('stabilizer'),
      card('post-it'),
      card('triple-detector'),
      card('super-detector'),
      card('x-or-y-ray'),
      card('general-radar'),
    ];
    const state = rhett({ equipment: cards, dial: 4 });
    expect(why(state, 'p1', use('rewinder'))).toBe('rhett-no-equipment');
    expect(why(state, 'p1', use('stabilizer'))).toBe('rhett-no-equipment');
    expect(why(state, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('rhett-no-equipment');
    expect(why(state, 'p1', use('general-radar', { value: 3 }))).toBe('rhett-no-equipment');
    expect(
      why(
        state,
        'p1',
        cut('p2:1:1', 3, 'p1:1:1', { detector: 'triple', second: 'p2:1:2', third: 'p2:1:3' }),
      ),
    ).toBe('rhett-no-equipment');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { detector: 'super' }))).toBe(
      'rhett-no-equipment',
    );
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } }))).toBe(
      'rhett-no-equipment',
    );
    // None of it among the legal moves of Rhett.
    const listed = legalMoves(state, 'p1');
    expect(listed.some((m) => m.type === 'use-equipment')).toBe(false);
    expect(
      listed.some(
        (m) =>
          m.type === 'dual-cut' &&
          (m.ray !== undefined || m.detector === 'triple' || m.detector === 'super'),
      ),
    ).toBe(false);
  });

  it('lets Rhett use the Double Detector of the character card (Q65)', () => {
    const state = play(
      rhett(),
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(state.characters.p1!.used).toBe(true);
    expect(state.pending).toMatchObject({ seat: 'p2' });
  });

  it('lets the others use every card, Rhett`s wires included in a teammate`s detector cut', () => {
    const state = rhett({
      turn: 'p2',
      equipment: [card('triple-detector'), card('rewinder'), card('general-radar')],
      dial: 3,
    });
    expect(why(state, 'p2', use('rewinder'))).toBe('ok');
    expect(why(state, 'p3', use('general-radar', { value: 3 }))).toBe('ok');
    const triple = cut('p1:1:1', 1, 'p2:1:1', {
      detector: 'triple',
      second: 'p1:1:2',
      third: 'p1:1:3',
    });
    expect(why(state, 'p2', triple)).toBe('ok');
    const pointed = play(state, 'p2', triple);
    // None matches: Rhett chooses the token's wire, and it carries the value stated.
    const done = play(pointed, 'p1', { type: 'choose-info', wire: 'p1:1:2' });
    expect(done.stands.p1![0]![1]!.info).toBe(1);
  });

  it('keeps Rhett in the Walkie-Talkies and General Radar answers truthful (Q54)', () => {
    const swap = rhett({ equipment: [card('walkie-talkies'), card('general-radar')], turn: 'p2' });
    const offered = play(swap, 'p2', use('walkie-talkies', { give: 'p2:1:1', with: 'p1' }));
    expect(offered.pending).toMatchObject({ kind: 'swap', seat: 'p1', prompt: 'choose-swap' });
    const swapped = play(offered, 'p1', { type: 'choose-swap', wire: 'p1:1:1' });
    expect(swapped.stands.p2![0]!.map((slot) => slot.face)).toContain('3');
    const radar = play(swap, 'p2', use('general-radar', { value: 8 }));
    expect(radar.equipmentLog.at(-1)).toMatchObject({
      card: 'general-radar',
      answers: { p1: [true], p2: [false], p3: [false] },
    });
  });
});
