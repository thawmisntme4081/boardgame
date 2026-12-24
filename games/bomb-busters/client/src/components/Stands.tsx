// The drawn stands: the player's own (every face known, cut wires lying in front of the stand)
// and each teammate's (the shared back, cut wires flipped in place, Info tokens in front, the
// Label tokens on the rail). The player picks wires here: one of their blue wires for the setup
// Info token, a teammate's wires to point at (one, or the detector's), their own wire to cut (and
// the X or Y Ray's), their own wires for an Equipment card's flow, and the wire they give back to
// a Walkie-Talkies offer, and the cut wires mission 42's events ask for. Whether a wire may be picked comes from `canActInView`.
import {
  canActInView,
  choosingSeat,
  clockwiseFrom,
  flippedWireOf,
  hasTripwires,
  heldOf,
  infoIsFake,
  linkPairOf,
  pickingSeat,
  parseWireId,
  redValueOf,
  sequencePlacer,
  speedValues,
  valueOf,
  wiresForToken,
  xWireLocked,
  xWiresLocked,
  type SeatId,
  type TableView,
  type WireId,
  type WireView,
} from '@bomb-busters/rules';
import { seatInfo, type SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { actOf, actPicksOf, actWires, circusAwaited, toggleAct } from '../lib/circus';
import { valueRefusal, wireRefusal } from '../lib/constraints';
import { canPickFlowWire, pickFlowWire, picksWires } from '../lib/equipment';
import {
  answerMovesFor,
  canPickOwn,
  canPickRed,
  canPlaceInfoOn,
  canPoint,
  canPointTripwire,
  xWiresOf,
  cutRedsOn,
  detectorOf,
  flippedPick,
  ownPick,
  pingOn,
  pointAt,
  pointedOf,
  putInfoOf,
  redsOf,
  toggleRed,
  tokenRoundOf,
  tripwireOn,
  yellowShotOn,
} from '../lib/picks';
import { BESIDE_WIDTH, besideStand, hasBesideTokens } from '../lib/beside';
import { noWiresLeft } from '../lib/wires';
import { t as tr } from '../i18n';
import { faceLabel, seatName, wireLabel } from '../lib/text';
import {
  fitTile,
  fitTileHeight,
  INFO_RATIO,
  LYING_RATIO,
  TILE_GAP,
  TILE_RATIO,
  TILE_WIDTH,
  useSize,
  useWidth,
} from '../lib/tiles';
import { useBombBusters } from '../store';
import { CharacterMark, PlayerBadge } from './CharacterCard';
import { accusingOn } from '../lib/weakestLink';
import { HeldConstraints } from './ConstraintCard';
import { Stand, type StandLabel } from './Stand';
import { StandTokens } from './StandTokens';

/** Tile widths: the smallest a stand shrinks to, the widest with one or two own stands. */
const OWN_TILE = { min: 28, one: TILE_WIDTH.own, two: 56 } as const;
const MATE_TILE = { min: 16, max: 34, sideBySide: 24 } as const;
/** The space between two stands of one player when they sit side by side, or stacked. */
const STAND_SPACE = { side: 24, stacked: 12 } as const;
/** The width taken by the "Stand 1" label written upward left of each of two stands. */
const STAND_GUTTER = 16;

/**
 * Height of one own stand for a tile `w` wide, as `[per pixel of w, fixed pixels]`: the tile,
 * the rail with its row gaps, and the row in front (a lying cut wire, plus an Info token under
 * it when one of its cut wires carries one), with a few pixels to spare for rounding.
 */
function ownStandHeight(stand: WireView[]): [number, number] {
  const tokenOnCut = stand.some((wire) => wire.status !== 'uncut' && wire.info !== null);
  const lying = TILE_RATIO * LYING_RATIO;
  const token = INFO_RATIO.width * INFO_RATIO.height;
  const perWidth = TILE_RATIO + lying + (tokenOnCut ? token : 0);
  const fixed = 4 + 5 + 4 + (tokenOnCut ? 4 : 0) + 3;
  return [perWidth, fixed];
}

/**
 * The own stands' tile width and arrangement for the measured space: stacked (one under the
 * other) or side by side, whichever gives the wider tile; both bound by width and height.
 */
function ownLayout(
  stands: WireView[][],
  width: number,
  height: number,
): { tile: number; side: boolean } {
  const count = Math.max(1, stands.length);
  const longest = Math.max(1, ...stands.map((stand) => stand.length));
  const heights = stands.map(ownStandHeight);
  const max = count > 1 ? OWN_TILE.two : OWN_TILE.one;
  const gutter = count > 1 ? STAND_GUTTER : 0;
  const byWidth = (space: number) =>
    fitTile(space - gutter, longest, TILE_GAP.own, OWN_TILE.min, max);
  const byHeight = (space: number, [perWidth, fixed]: [number, number]) =>
    height > 0 ? fitTileHeight(space, perWidth, fixed, OWN_TILE.min, max) : max;
  // Stacked, the stands' heights add up; side by side, the tallest one counts.
  const sum = heights.reduce<[number, number]>(
    ([a, b], [perWidth, fixed]) => [a + perWidth, b + fixed],
    [0, 0],
  );
  const stacked = Math.min(
    byWidth(width),
    byHeight(height - STAND_SPACE.stacked * (count - 1), sum),
  );
  if (count === 1) return { tile: stacked, side: false };
  const tallest = heights.reduce<[number, number]>(
    ([a, b], [perWidth, fixed]) => [Math.max(a, perWidth), Math.max(b, fixed)],
    [0, 0],
  );
  const side = Math.min(
    byWidth((width - STAND_SPACE.side * (count - 1)) / count),
    byHeight(height, tallest),
  );
  return side > stacked ? { tile: side, side: true } : { tile: stacked, side: false };
}

const cutCount = (wires: WireView[]): number => wires.filter((w) => w.status !== 'uncut').length;

/** A small label in a stand header ("Playing", "Pointed at wire 8"). */
function Pill({ tone, children }: { tone: 'pointed' | 'turn' | 'off'; children: string }) {
  const color = {
    pointed: 'border-bb-pointed/60 bg-[#fff1eb] text-[#b23a0b]',
    turn: 'border-bb-good/40 bg-bb-good-fill text-bb-good',
    off: 'border-bb-border bg-[#eef1f4] text-bb-muted',
  }[tone];
  return (
    <span
      className={`shrink-0 rounded-full border px-3 py-0.5 text-[13px] font-medium whitespace-nowrap ${color}`}
    >
      {children}
    </span>
  );
}

/** The Label tokens on `seat`'s stand `s` (from 0), as the stand draws them. */
function labelsOn(
  view: TableView,
  presence: SeatPresence | null,
  seat: SeatId,
  s: number,
): StandLabel[] {
  return view.labels.flatMap((label) => {
    const first = parseWireId(label.wires[0]);
    if (label.seat !== seat || first?.stand !== s + 1) return [];
    const names = {
      first: wireLabel(view, presence, label.wires[0]),
      second: wireLabel(view, presence, label.wires[1]),
    };
    return [
      {
        kind: label.kind,
        first: first.position - 1,
        label:
          label.kind === 'equal' ? tr('tiles.labelEqual', names) : tr('tiles.labelNotEqual', names),
      },
    ];
  });
}

/** "Stand 1" written upward in a narrow gutter left of a stand, as tall as its tiles. */
function StandLabel({ n, tile }: { n: number; tile: number }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <span
      aria-hidden="true"
      className="flex w-3 shrink-0 rotate-180 items-center justify-center text-[10px] leading-none font-semibold tracking-wide whitespace-nowrap text-bb-muted uppercase [writing-mode:vertical-rl]"
      style={{ height: Math.round(tile * TILE_RATIO) }}
    >
      {t('board.stand', { n })}
    </span>
  );
}

/** The player's own stands, sorted, with the values they may name picked from their wires. */
export function OwnStands({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const flow = useBombBusters((s) => s.flow);
  const setFlow = useBombBusters((s) => s.setFlow);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const signaled = useBombBusters((s) => s.signal?.wire);
  const [ref, size] = useSize<HTMLDivElement>();
  const stands = view.stands[you] ?? [];
  const wires = stands.flat();
  const reserve = hasBesideTokens(view) ? BESIDE_WIDTH : 0;
  const { tile, side } = ownLayout(
    stands,
    size.width - reserve * (stands.length > 1 ? 2 : 1),
    size.height,
  );
  const mine = view.turn === you && view.phase !== 'over';
  const pending = view.pending;
  // A teammate's detector points at the player's wires: they answer.
  const asked: string[] = pending?.kind === 'detector' && pending.seat === you ? pending.wires : [];
  // The answer is given by tapping one of the pointed wires (the panel says what to tap).
  const answering = pending?.kind === 'detector' && pending.seat === you && !!pending.prompt;
  const answerMoves = (wire: string) =>
    pending?.kind === 'detector' && answering
      ? answerMovesFor(view, you, pending, wire as WireId)
      : [];
  // A teammate's Walkie-Talkies: the player taps the wire they give back.
  const swapAsked = pending?.kind === 'swap' && pending.seat === you && !!pending.prompt;
  // The player's own Walkie-Talkies offer: the wire put in front of the teammate.
  const offered = pending?.kind === 'swap' && pending.by === you ? pending.give : null;
  const flowWires = flow && picksWires(flow.card) ? flow : null;
  // A special action that taps wires on any stand; mission 30's yellow shot needs no button.
  const reds = cutRedsOn(choices) || yellowShotOn(view, you);
  // Missions 22 and 27: the token the player must place now goes on one of the wires that fit.
  const round = tokenRoundOf(view);
  const placing = round?.step === 'place' && round.seat === you ? round.value : null;
  // Mission 39, after its special action: a token of one of their Number cards, on a wire of that value.
  const putting = view.missionData['noble-wires']?.placing === you && view.phase === 'playing';
  const fitting: string[] =
    placing !== null
      ? wiresForToken(view, you, placing)
      : putting
        ? wires.filter((wire) => putInfoOf(view, you, wire.id)).map((wire) => wire.id)
        : [];
  // Mission 41: the player's own tripwire, and whether they are pointing at a teammate's.
  const tripwire = hasTripwires(view) ? (heldOf(view, you, 'yellow')[0]?.id ?? null) : null;
  const tripping = tripwireOn(choices);
  const fakeInfo = infoIsFake(view, you);
  // Mission 30's three Number cards: the player's wires of their values stand out.
  const only = view.phase === 'playing' && !reds ? speedValues(view) : null;
  const allowed = (wire: WireView) =>
    wire.status === 'uncut' && !!only?.includes(valueOf(wire) as number);
  // Mission 13's drawn token: its wires stand out while the player places it.
  const drawn = view.missionData['red-alert']?.tokens[you];

  // The player is picking a Dual Cut: a Constraint card may hold back some of their values.
  const accusing = accusingOn(choices);
  const cutting =
    mine &&
    view.phase === 'playing' &&
    !pending &&
    !flow &&
    !reds &&
    !accusing &&
    !tripping &&
    !putting;
  // Mission 42: the cut wires the player may tap for the event on (the Knife Thrower's go at once).
  const act = actOf(view, you);
  const actable = actWires(view, you, choices);
  // Mission 34: the player's own facedown character card, for their eyes only.
  const pair = linkPairOf(view, you);

  const pick = (wire: WireView) => {
    if (act) {
      if (act !== 'throw') choose('act', toggleAct(choices, wire.id));
      else if (!busy) void send({ type: 'throw', wire: wire.id });
      return;
    }
    if (placing !== null) {
      if (!busy) void send({ type: 'place-token', wire: wire.id });
      return;
    }
    if (putting) {
      const move = putInfoOf(view, you, wire.id);
      if (move && !busy) void send(move);
      return;
    }
    if (answering) {
      const moves = answerMoves(wire.id);
      const [only] = moves;
      // One move without a value: send it at once. With values to name (Rhett), the wire is
      // only selected and the panel's value buttons send.
      if (moves.length === 1 && only && !('value' in only)) void send(only);
      else if (moves.length > 0) choose('answer', choices.answer === wire.id ? null : wire.id);
      return;
    }
    if (reds) {
      choose('reds', toggleRed(choices, wire.id));
      return;
    }
    if (swapAsked) {
      choose('swap', choices.swap === wire.id ? null : wire.id);
      return;
    }
    if (flowWires) {
      setFlow(pickFlowWire(flowWires, wire.id));
      return;
    }
    if (view.phase === 'info') {
      if (choices.info !== wire.id) choose('infoValue', null);
      choose('info', choices.info === wire.id ? null : wire.id);
      return;
    }
    if (wire.id === flippedWireOf(view)) {
      // Mission 38: picked as their own wire, for a value the player names apart.
      for (const [field, picked] of Object.entries(flippedPick(view, you, choices))) {
        choose(field, picked);
      }
      return;
    }
    const value = valueOf(wire);
    if (value === null || value === 'red') return;
    for (const [field, picked] of Object.entries(ownPick(choices, wire.id, value))) {
      choose(field, picked);
    }
  };
  const enabled = (wire: WireView) => {
    if (act) return !busy && actable.has(wire.id);
    if (placing !== null || putting) return !busy && fitting.includes(wire.id);
    if (reds) return mine && canPickRed(view, wire.id, choices);
    if (answering) return !busy && answerMoves(wire.id).length > 0;
    if (pending)
      return swapAsked && canActInView(view, you, { type: 'choose-swap', wire: wire.id });
    if (flowWires) return canPickFlowWire(view, you, flowWires, wire.id);
    if (flow || accusing || tripping) return false;
    return view.phase === 'info'
      ? canPlaceInfoOn(view, you, wire.id, fakeInfo)
      : view.phase === 'playing' && canPickOwn(view, you, wire.id, choices);
  };
  const chosen = new Set(
    [
      choices.swap,
      ...(answering ? [choices.answer] : []),
      ...(flowWires?.wires ?? []),
      ...(reds ? redsOf(choices) : []),
      ...(act ? actPicksOf(choices) : []),
      ...(pending || flow || reds ? [] : [choices.info, choices.own, choices.rayOwn]),
    ].filter((wire): wire is string => !!wire),
  );

  return (
    <section
      aria-labelledby="bb-own"
      className={`flex h-full min-w-0 flex-col gap-3 rounded-[10px] border bg-white p-4 ${
        mine ? 'border-bb-good ring-1 ring-bb-good' : 'border-bb-border'
      }`}
    >
      <h2 id="bb-own" className="sr-only">
        {t('board.yourWires')}
      </h2>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <PlayerBadge
          seat={you}
          name={seatName(presence, you)}
          title={t('board.youName', { name: seatName(presence, you) })}
          captain={you === view.captain}
          wires={wires.length}
          cut={cutCount(wires)}
          stands={stands.length}
          note={t(stands.length > 1 ? 'board.ownNoteStands' : 'board.ownNote')}
          role={view.characters[you]?.role}
        />
        <div className="flex shrink-0 items-center gap-1.5">
          {pair && (
            <span data-testid="own-link" title={t('weakestLink.ownHint')}>
              <Pill tone={pair.weakest ? 'pointed' : 'off'}>
                {t(pair.weakest ? 'weakestLink.you' : 'weakestLink.notYou')}
              </Pill>
            </span>
          )}
          {(asked.length > 0 || swapAsked) && <Pill tone="pointed">{t('mates.answerYou')}</Pill>}
          {drawn?.setAside && (
            <Pill tone="off">{t('mates.tokenAside', { value: drawn.value })}</Pill>
          )}
          {noWiresLeft(wires) && <Pill tone="off">{t('board.youNoWires')}</Pill>}
        </div>
      </div>
      <HeldConstraints view={view} seat={you} />
      {/* The space left under the badge: the tiles are sized to fit it (the stands are drawn
          out of the flow, so their size never feeds back into the space measured). */}
      <div ref={ref} className="relative min-h-0 flex-1">
        <div
          className={`absolute inset-x-0 top-0 flex ${side ? 'flex-row' : 'flex-col'}`}
          style={{ gap: side ? STAND_SPACE.side : STAND_SPACE.stacked }}
        >
          {stands.map((stand, s) => (
            <div
              key={s}
              role="group"
              aria-label={t('tiles.stand', { n: s + 1 })}
              className="flex items-start gap-1"
            >
              {stands.length > 1 && <StandLabel n={s + 1} tile={tile} />}
              <Stand
                wires={stand}
                labels={labelsOn(view, presence, you, s)}
                own
                reserveFront
                redValue={redValueOf(view)}
                xWires={xWiresOf(view)}
                xLocked={xWiresLocked(view)}
                flipped={flippedWireOf(view)}
                tripwire={tripwire}
                width={tile}
                ringOf={(wire) =>
                  signaled === wire.id
                    ? 'pinged'
                    : fitting.includes(wire.id)
                      ? 'pointed'
                      : answering && choices.answer === wire.id
                        ? 'chosen'
                        : asked.includes(wire.id) || offered === wire.id
                          ? 'pointed'
                          : chosen.has(wire.id)
                            ? 'chosen'
                            : view.phase === 'info' && mine && drawn && enabled(wire)
                              ? 'pointed'
                              : allowed(wire)
                                ? 'allowed'
                                : null
                }
                isEnabled={enabled}
                onPick={pick}
                reasonOf={(wire) => {
                  const value = valueOf(wire);
                  if (!cutting || wire.status !== 'uncut') return undefined;
                  if (wire.id === flippedWireOf(view)) {
                    return detectorOf(choices) || choices.ray
                      ? t('errors.flipped-no-equipment')
                      : view.stabilized
                        ? t('errors.flipped-no-stabilizer')
                        : undefined;
                  }
                  if (value === null || value === 'red') return undefined;
                  if (wire.id === tripwire) return t('errors.tripwire-not-cut');
                  return xWireLocked(view, wire.id)
                    ? t('errors.x-wire-locked')
                    : valueRefusal(view, you, value);
                }}
                labelOf={(wire, p) =>
                  t('board.ownWireLabel', {
                    stand: s + 1,
                    position: p + 1,
                    face: wire.face === null ? '?' : faceLabel(wire.face),
                  })
                }
              />
              <StandTokens tokens={besideStand(view, you, s + 1)} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** One teammate's stands, side by side when they fit, else stacked; a wire is pointed at here. */
function TeammateStands({
  view,
  presence,
  seat,
  narrow,
}: {
  view: TableView;
  presence: SeatPresence | null;
  seat: SeatId;
  /** Four or more columns in the row. */
  narrow: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const flow = useBombBusters((s) => s.flow);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const signaled = useBombBusters((s) => s.signal?.wire);
  const [ref, measured] = useWidth<HTMLDivElement>();
  const { you } = view;
  const reserve = hasBesideTokens(view) ? BESIDE_WIDTH : 0;
  const width = measured - reserve * Math.max(1, view.stands[seat]?.length ?? 1);
  const round = tokenRoundOf(view);
  const awaited = round?.seat === seat ? round : null;
  const stands = view.stands[seat] ?? [];
  const wires = stands.flat();
  const longest = Math.max(1, ...stands.map((stand) => stand.length));
  const gutter = stands.length > 1 ? STAND_GUTTER : 0;
  const fit = (space: number) =>
    fitTile(space - gutter, longest, TILE_GAP.mate, MATE_TILE.min, MATE_TILE.max);
  const side =
    stands.length > 1 ? fit((width - STAND_SPACE.side * (stands.length - 1)) / stands.length) : 0;
  const sideBySide = stands.length > 1 && side >= MATE_TILE.sideBySide;
  const tile = sideBySide ? side : fit(width);
  const name = seatName(presence, seat);

  const target = choices.target ? parseWireId(choices.target) : null;
  const pointed = target?.seat === seat && !view.pending ? target : null;
  const pointedCount = pointed ? pointedOf(choices).length : 0;
  // The Super Detector points at the whole stand of the wire picked.
  const whole = pointed && detectorOf(choices) === 'super' ? `${seat}:${pointed.stand}:` : null;
  const picked = new Set(view.pending ? [] : pointedOf(choices));
  const pending = view.pending;
  // A detector waiting for this teammate's answer: its wires stay pointed at.
  const asked: string[] =
    pending?.kind === 'detector' && pending.seat === seat ? pending.wires : [];
  // The Walkie-Talkies: this teammate offered a wire, or is asked for one.
  const offered = pending?.kind === 'swap' && pending.by === seat ? pending.give : null;
  const swapping = pending?.kind === 'swap' && pending.seat === seat;
  const offline = seatInfo(presence, seat)?.online === false;
  const placing = view.turn === seat && view.phase === 'info';
  // Mission 39, after its special action: this expert puts a token for one of their Number cards.
  const putting = view.missionData['noble-wires']?.placing === seat && view.phase === 'playing';
  const picking = pickingSeat(view) === seat;
  const choosing = !pickingSeat(view) && choosingSeat(view) === seat;
  const sequencing = sequencePlacer(view) === seat;
  const playing = view.turn === seat && view.phase === 'playing';
  // A special action that taps wires on any stand; mission 30's yellow shot needs no button.
  const reds = cutRedsOn(choices) || yellowShotOn(view, you);
  // Mission 30's mute expert: a tap on a teammate's tile is a signal, not a pick.
  const pinging = pingOn(view, you, choices);
  // Mission 34's guess names an expert, not a wire.
  const accusing = accusingOn(choices);
  // Mission 41: a tap picks the wire the player takes for a tripwire.
  const tripping = tripwireOn(choices) && !!you && view.turn === you;
  // The player is picking a Dual Cut's wires: a Constraint card may forbid some.
  const cutting =
    !!you &&
    view.phase === 'playing' &&
    view.turn === you &&
    !view.pending &&
    !flow &&
    !reds &&
    !accusing &&
    !tripping &&
    !pinging;
  const redPicks = new Set(reds ? redsOf(choices) : []);
  // Mission 42's Magician: a pair of cut wires on any stands (the other acts need only the player's own).
  const act = actOf(view, you);
  const actable = actWires(view, you, choices);
  const actPicks = new Set<string>(act ? actPicksOf(choices) : []);
  const performing = circusAwaited(view)?.seat === seat;
  const aside = view.missionData['red-alert']?.tokens[seat];

  return (
    <section
      aria-label={name}
      data-testid={`seat-${seat}`}
      className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-bb-border bg-white px-4 py-3"
    >
      {/* With four or five players the columns are narrow: the counts may wrap to two lines
          next to a status pill, so the row keeps room for them and does not grow. */}
      <div
        className={`flex items-center justify-between gap-2 ${narrow ? 'min-h-8.5' : 'min-h-7'}`}
      >
        <PlayerBadge
          seat={seat}
          name={name}
          captain={seat === view.captain}
          wires={wires.length}
          cut={cutCount(wires)}
          stands={stands.length}
          role={view.characters[seat]?.role}
        />
        <div className="flex shrink-0 items-center gap-1.5">
          {aside?.setAside && (
            <Pill tone="off">{t('mates.tokenAside', { value: aside.value })}</Pill>
          )}
          <CharacterMark seat={seat} name={name} character={view.characters[seat]} />
          {offline && <Pill tone="off">{t('board.offline')}</Pill>}
          {noWiresLeft(wires) && <Pill tone="off">{t('mates.noWires')}</Pill>}
          {asked.length > 0 ? (
            <Pill tone="pointed">{t('mates.answering')}</Pill>
          ) : swapping ? (
            <Pill tone="pointed">{t('mates.swapping')}</Pill>
          ) : offered ? (
            <Pill tone="pointed">{t('mates.offering')}</Pill>
          ) : whole ? (
            <Pill tone="pointed">{t('mates.pointedAtWhole')}</Pill>
          ) : pointedCount === 3 ? (
            <Pill tone="pointed">{t('mates.pointedAtThree')}</Pill>
          ) : pointedCount === 2 ? (
            <Pill tone="pointed">{t('mates.pointedAtTwo')}</Pill>
          ) : pointed ? (
            <Pill tone="pointed">
              {stands.length > 1
                ? t('mates.pointedAtStand', { stand: pointed.stand, position: pointed.position })
                : t('mates.pointedAt', { position: pointed.position })}
            </Pill>
          ) : awaited ? (
            <Pill tone="pointed">
              {t(awaited.step === 'place' ? 'mates.tokenPlacing' : 'mates.tokenChoosing')}
            </Pill>
          ) : picking ? (
            <Pill tone="turn">{t('mates.pickingCharacter')}</Pill>
          ) : choosing ? (
            <Pill tone="turn">{t('mates.pickingConstraint')}</Pill>
          ) : sequencing ? (
            <Pill tone="turn">{t('mates.placingSequence')}</Pill>
          ) : performing ? (
            <Pill tone="turn">{t('mates.performing')}</Pill>
          ) : placing || putting ? (
            <Pill tone="turn">{t('mates.placing')}</Pill>
          ) : playing ? (
            <Pill tone="turn">{t('mates.playing')}</Pill>
          ) : null}
        </div>
      </div>
      <HeldConstraints view={view} seat={seat} />
      <div ref={ref} className={sideBySide ? 'flex gap-6' : 'flex flex-col gap-3'}>
        {stands.map((stand, s) => (
          <div
            key={s}
            role="group"
            aria-label={t('tiles.stand', { n: s + 1 })}
            className="flex items-start gap-1"
          >
            {stands.length > 1 && <StandLabel n={s + 1} tile={tile} />}
            <Stand
              wires={stand}
              labels={labelsOn(view, presence, seat, s)}
              xWires={xWiresOf(view)}
              xLocked={xWiresLocked(view)}
              flipped={flippedWireOf(view)}
              reserveFront
              width={tile}
              ringOf={(wire) =>
                signaled === wire.id
                  ? 'pinged'
                  : redPicks.has(wire.id) ||
                      actPicks.has(wire.id) ||
                      asked.includes(wire.id) ||
                      offered === wire.id ||
                      picked.has(wire.id) ||
                      (tripping && choices.tripwireAt === wire.id) ||
                      (!!whole && wire.status === 'uncut' && wire.id.startsWith(whole))
                    ? 'pointed'
                    : null
              }
              isEnabled={(wire) =>
                act
                  ? !busy && actable.has(wire.id)
                  : pinging
                    ? !busy && !!you && canActInView(view, you, { type: 'ping', wire: wire.id })
                    : reds
                      ? !!you && view.turn === you && canPickRed(view, wire.id, choices)
                      : tripping
                        ? !flow && canPointTripwire(view, you, wire.id)
                        : !!you &&
                          view.phase === 'playing' &&
                          !view.pending &&
                          !flow &&
                          !accusing &&
                          view.turn === you &&
                          canPoint(view, you, wire.id, choices)
              }
              reasonOf={(wire) =>
                cutting && wire.status === 'uncut'
                  ? wireRefusal(view, you, wire.id, choices)
                  : undefined
              }
              onPick={(wire) => {
                if (act) {
                  choose('act', toggleAct(choices, wire.id));
                  return;
                }
                if (pinging) {
                  void send({ type: 'ping', wire: wire.id });
                  return;
                }
                if (reds) {
                  choose('reds', toggleRed(choices, wire.id));
                  return;
                }
                if (tripping) {
                  choose('tripwireAt', choices.tripwireAt === wire.id ? null : wire.id);
                  return;
                }
                for (const [field, value] of Object.entries(pointAt(choices, wire.id))) {
                  choose(field, value ?? null);
                }
              }}
              labelOf={(wire) =>
                t('board.slotLabel', {
                  wire: wireLabel(view, presence, wire.id),
                  content: wire.face === null ? t('board.hidden') : faceLabel(wire.face),
                })
              }
            />
            <StandTokens tokens={besideStand(view, seat, s + 1)} />
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Every other seat, clockwise from the player (all seats for someone watching), in a row; a
 * player with two stands gets a column twice as wide, so both stands fit side by side.
 */
export function Teammates({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const { you } = view;
  const order = you ? clockwiseFrom(view.seats, you).filter((seat) => seat !== you) : view.seats;
  return (
    <section aria-labelledby="bb-mates">
      <h2 id="bb-mates" className="sr-only">
        {you ? t('board.teammates') : t('board.players')}
      </h2>
      <div
        className="grid gap-2.5"
        style={{
          gridTemplateColumns: order
            .map((seat) => `minmax(0, ${Math.max(1, view.stands[seat]?.length ?? 1)}fr)`)
            .join(' '),
        }}
      >
        {order.map((seat) => (
          <TeammateStands
            key={seat}
            view={view}
            presence={presence}
            seat={seat}
            narrow={order.length >= 4}
          />
        ))}
      </div>
    </section>
  );
}
