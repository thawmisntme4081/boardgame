// The drawn stands: the player's own (every face known, cut wires lying in front of the stand)
// and each teammate's (the shared back, cut wires flipped in place, Info tokens in front). The
// player picks wires here: one of their blue wires for the setup Info token, a teammate's wire to
// point at, their own wire to cut. Whether a wire may be picked comes from `canActInView`.
import {
  canActInView,
  clockwiseFrom,
  parseWireId,
  valueOf,
  type SeatId,
  type TableView,
  type WireView,
} from '@bomb-busters/rules';
import { seatInfo, type SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { canPickOwn, canPoint, pointAt } from '../lib/picks';
import { noWiresLeft } from '../lib/wires';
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
import { DetectorMark, PlayerBadge } from './CharacterCard';
import { Stand } from './Stand';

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
  const [ref, size] = useSize<HTMLDivElement>();
  const stands = view.stands[you] ?? [];
  const wires = stands.flat();
  const { tile, side } = ownLayout(stands, size.width, size.height);
  const mine = view.turn === you && view.phase !== 'over';
  // A teammate's Double Detector points at two of the player's wires: they answer.
  const asked: string[] = view.pending?.seat === you ? view.pending.wires : [];

  const pick = (wire: WireView) => {
    if (view.phase === 'info') {
      choose('info', choices.info === wire.id ? null : wire.id);
      return;
    }
    const value = valueOf(wire);
    if (value === null || value === 'red') return;
    choose('value', String(value));
    choose('own', wire.id);
  };
  const enabled = (wire: WireView) =>
    view.phase === 'info'
      ? canActInView(view, you, { type: 'place-info', wire: wire.id })
      : view.phase === 'playing' && canPickOwn(view, you, wire.id, choices);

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
        />
        <div className="flex shrink-0 items-center gap-1.5">
          {asked.length > 0 && <Pill tone="pointed">{t('mates.answerYou')}</Pill>}
          {noWiresLeft(wires) && <Pill tone="off">{t('board.youNoWires')}</Pill>}
        </div>
      </div>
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
                own
                reserveFront
                width={tile}
                ringOf={(wire) =>
                  asked.includes(wire.id)
                    ? 'pointed'
                    : choices.info === wire.id || choices.own === wire.id
                      ? 'chosen'
                      : null
                }
                isEnabled={enabled}
                onPick={pick}
                labelOf={(wire, p) =>
                  t('board.ownWireLabel', {
                    stand: s + 1,
                    position: p + 1,
                    face: wire.face === null ? '?' : faceLabel(wire.face),
                  })
                }
              />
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
  const [ref, width] = useWidth<HTMLDivElement>();
  const { you } = view;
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
  const pointed = target?.seat === seat ? target : null;
  const two = !!pointed && !!choices.second;
  // A Double Detector waiting for this teammate's answer: both wires stay pointed at.
  const asked: string[] = view.pending?.seat === seat ? view.pending.wires : [];
  const used = view.characters[seat]?.used === true;
  const offline = seatInfo(presence, seat)?.online === false;
  const placing = view.turn === seat && view.phase === 'info';
  const playing = view.turn === seat && view.phase === 'playing';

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
        />
        <div className="flex shrink-0 items-center gap-1.5">
          {used && <DetectorMark seat={seat} name={name} />}
          {offline && <Pill tone="off">{t('board.offline')}</Pill>}
          {noWiresLeft(wires) && <Pill tone="off">{t('mates.noWires')}</Pill>}
          {asked.length > 0 ? (
            <Pill tone="pointed">{t('mates.answering')}</Pill>
          ) : two ? (
            <Pill tone="pointed">{t('mates.pointedAtTwo')}</Pill>
          ) : pointed ? (
            <Pill tone="pointed">
              {stands.length > 1
                ? t('mates.pointedAtStand', { stand: pointed.stand, position: pointed.position })
                : t('mates.pointedAt', { position: pointed.position })}
            </Pill>
          ) : placing ? (
            <Pill tone="turn">{t('mates.placing')}</Pill>
          ) : playing ? (
            <Pill tone="turn">{t('mates.playing')}</Pill>
          ) : null}
        </div>
      </div>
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
              reserveFront
              width={tile}
              ringOf={(wire) =>
                asked.includes(wire.id) ||
                (!view.pending && (choices.target === wire.id || choices.second === wire.id))
                  ? 'pointed'
                  : null
              }
              isEnabled={(wire) =>
                !!you &&
                view.phase === 'playing' &&
                !view.pending &&
                canPoint(view, you, wire.id, choices)
              }
              onPick={(wire) => {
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
