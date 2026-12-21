// A tile stand holding one sorted row: the tiles stand on a dark rail, and in front of the rail
// sit the Info tokens (or, on the player's own stand, the cut wires lying faceup, each in the
// column of the slot it left, which shows a dashed outline). A Label token (≠ or =) sits on the
// rail between the 2 wires it is put in front of. The board's feedback marks the wires just cut,
// the target of a failed cut and the Info tokens just placed.
import type { WireView } from '@bomb-busters/rules';
import { useFeedbackOf } from '../lib/feedback';
import { InfoToken } from './InfoToken';
import { INFO_RATIO, LYING_RATIO, TILE_GAP, TILE_RATIO, TILE_WIDTH } from '../lib/tiles';
import { EmptySlot, Wire, type Ring, type WireFx } from './Wire';

/** A ≠ or = token in front of the wires at `first` and `first + 1` (indexes on this stand). */
export interface StandLabel {
  kind: 'not-equal' | 'equal';
  first: number;
  /** Its accessible name. */
  label: string;
}

export interface StandProps {
  wires: WireView[];
  /** The Label tokens on this stand. */
  labels?: readonly StandLabel[];
  /** The player's own stand (every face known, cut wires lie in front). */
  own?: boolean;
  /** Tile width in pixels; 64 for an own stand, 29 for a teammate's by default. */
  width?: number;
  /** The orange or blue ring on a wire, if any. */
  ringOf?: (wire: WireView) => Ring;
  isEnabled?: (wire: WireView) => boolean;
  onPick?: (wire: WireView) => void;
  /** The accessible name of a wire (index counts from 0 on this stand). */
  labelOf: (wire: WireView, index: number) => string;
  /**
   * Keep the row in front of the rail even while it is empty (as tall as a lying wire on an own
   * stand, an Info token on a teammate's), so the stand does not grow at the first cut or token.
   */
  reserveFront?: boolean;
}

export function Stand({
  wires,
  labels = [],
  own = false,
  width = own ? TILE_WIDTH.own : TILE_WIDTH.mate,
  ringOf,
  isEnabled,
  onPick,
  labelOf,
  reserveFront = false,
}: StandProps) {
  const feedback = useFeedbackOf();
  // A failed cut wins over "cut": the red wire that exploded shakes, it does not glow green.
  const fxOf = (wire: WireView): WireFx | null =>
    !feedback
      ? null
      : feedback.failed === wire.id
        ? { id: feedback.id, kind: 'failed' }
        : feedback.cut.has(wire.id)
          ? { id: feedback.id, kind: 'cut' }
          : null;
  const gap = own ? TILE_GAP.own : TILE_GAP.mate;
  const front = (wire: WireView) => own && wire.status !== 'uncut';
  const hasFront = wires.some((w) => front(w) || w.info !== null);
  const reserved = own
    ? Math.round(width * TILE_RATIO * LYING_RATIO)
    : Math.round(Math.round(width * INFO_RATIO.width) * INFO_RATIO.height);
  const cell = (wire: WireView, i: number, kind: 'own' | 'lying' | 'mate') => (
    <Wire
      id={wire.id}
      status={wire.status}
      face={wire.face}
      kind={kind}
      width={width}
      ring={ringOf?.(wire) ?? null}
      enabled={isEnabled?.(wire) ?? false}
      label={labelOf(wire, i)}
      onPick={() => onPick?.(wire)}
      fx={fxOf(wire)}
    />
  );
  return (
    <div
      className="grid w-max justify-start"
      style={{
        gridTemplateColumns: `repeat(${wires.length}, ${width}px)`,
        columnGap: gap,
        rowGap: Math.max(3, gap),
      }}
    >
      {wires.map((wire, i) => (
        <div key={`t${wire.id}`} style={{ gridColumn: i + 1, gridRow: 1 }} className="-m-0.5 p-0.5">
          {front(wire) ? <EmptySlot width={width} /> : cell(wire, i, own ? 'own' : 'mate')}
        </div>
      ))}
      <div
        aria-hidden="true"
        className="h-1.25 rounded-full bg-bb-rail"
        style={{ gridColumn: '1 / -1', gridRow: 2, marginInline: -4 }}
      />
      {labels.map((token) => {
        const size = Math.min(22, Math.max(14, Math.round(width * 0.5)));
        return (
          <div
            key={`l${token.first}`}
            className="relative"
            style={{ gridColumn: `${token.first + 1} / span 2`, gridRow: 2, height: 5 }}
          >
            <span
              role="img"
              data-testid="label-token"
              data-kind={token.kind}
              data-wires={`${wires[token.first]?.id ?? ''} ${wires[token.first + 1]?.id ?? ''}`}
              aria-label={token.label}
              title={token.label}
              className="absolute top-1/2 left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-bb-ink bg-white leading-none font-bold text-bb-ink"
              style={{ width: size, height: size, fontSize: Math.round(size * 0.7) }}
            >
              {token.kind === 'equal' ? '=' : '≠'}
            </span>
          </div>
        );
      })}
      {reserveFront && (
        <div aria-hidden="true" style={{ gridColumn: 1, gridRow: 3, height: reserved }} />
      )}
      {(hasFront || reserveFront) &&
        wires.map((wire, i) => (
          <div
            key={`f${wire.id}`}
            style={{ gridColumn: i + 1, gridRow: 3 }}
            className="flex flex-col items-center gap-1"
          >
            {front(wire) ? cell(wire, i, 'lying') : null}
            {wire.info !== null && (
              <InfoToken value={wire.info} width={width} fresh={!!feedback?.tokens.has(wire.id)} />
            )}
          </div>
        ))}
    </div>
  );
}
