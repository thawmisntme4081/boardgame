// A wire tile drawn from data (no pictures): the owner's front (blue shows its number, red and
// yellow only the printed decimal), the shared back every teammate sees, a teammate's cut wire
// (flips over to a muted front), the owner's cut wire lying in front of the stand, and the empty
// dashed slot it leaves. `data-testid` and `data-status` match the plain board. Feedback on a
// change (`fx`): a ring on a wire just cut, a shake and a red ring on the target of a failed cut.
import { tileOf, type Face, type WireStatus } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { LYING_RATIO, TILE_RATIO } from '../lib/tiles';

/**
 * The ring around a tile: `pointed` and `chosen` are picks; `allowed` marks an own wire that may be
 * cut now (mission 30's three cards); `pinged` is the tile the mute expert points at.
 */
export type Ring = 'pointed' | 'chosen' | 'allowed' | 'pinged' | null;

/** A short effect on the tile after a change; `id` restarts it on the next change. */
export interface WireFx {
  id: number;
  kind: 'cut' | 'failed';
}

const FILL = {
  blue: { solid: 'bg-bb-wire-blue', band: 'bg-[#1c4fb0]', text: 'text-white' },
  red: { solid: 'bg-bb-wire-red', band: 'bg-[#a31a2c]', text: 'text-white' },
  yellow: { solid: 'bg-bb-wire-yellow', band: 'bg-[#c49300]', text: 'text-bb-ink' },
} as const;
const MUTED = {
  blue: { solid: 'bg-[#8fa8de]', band: 'bg-[#7c93c6]', text: 'text-white' },
  red: { solid: 'bg-[#e58a95]', band: 'bg-[#cc7681]', text: 'text-white' },
  yellow: { solid: 'bg-[#f6d77a]', band: 'bg-[#dcc067]', text: 'text-bb-ink' },
} as const;

/** The tile's number as printed: "7", "3.5", "8.1". */
function Front({
  face,
  width,
  muted,
  short,
}: {
  face: Face;
  width: number;
  muted?: boolean;
  short?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const color = tileOf(face).color;
  const fill = (muted ? MUTED : FILL)[color];
  const decimal = face.includes('.');
  const small = width < 40;
  const fontSize = Math.round(width * (decimal ? (small ? 0.4 : 0.38) : small ? 0.5 : 0.5));
  return (
    <div className={`flex h-full w-full flex-col overflow-hidden rounded-[3px] ${fill.solid}`}>
      {!short && (
        <div className={`${fill.band} flex h-[12%] items-center justify-center`}>
          <span className="h-px w-[32%] bg-white/50" />
        </div>
      )}
      <div
        className={`flex flex-1 items-center justify-center font-bb-num leading-none font-bold ${fill.text}`}
        style={{ fontSize }}
      >
        {/* The tile's text reads "Red 3.5" (the button's name comes from its label). */}
        {color !== 'blue' && <span className="sr-only">{t(`values.${color}`)} </span>}
        {face}
      </div>
    </div>
  );
}

/** The shared back; its text is "?" while the face is hidden. */
function Back({ hidden = false }: { hidden?: boolean }) {
  return (
    <div className="bb-back flex h-full w-full flex-col overflow-hidden rounded-[3px]">
      <div className="flex h-[12%] items-center justify-center bg-black/35">
        <span className="h-px w-[32%] bg-white/40" />
      </div>
      {hidden && <span className="sr-only">?</span>}
    </div>
  );
}

/** The dashed empty place of an own wire that was cut. */
export function EmptySlot({ width }: { width: number }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-[3px] border border-dashed border-bb-muted/50"
      style={{ width, height: Math.round(width * TILE_RATIO) }}
    />
  );
}

/**
 * The gap a wire thrown off its stand leaves (mission 42): it still counts as cut, and everyone saw its
 * face, so its name says it.
 */
export function ThrownGap({ id, width, label }: { id: string; width: number; label: string }) {
  const { t } = useTranslation('bomb-busters');
  const text = t('tiles.thrown', { wire: label });
  return (
    <div
      role="img"
      data-testid={`wire-${id}`}
      data-status="cut"
      data-thrown="true"
      aria-label={text}
      title={text}
      className="flex items-end justify-center rounded-[3px] bg-bb-ground"
      style={{ width, height: Math.round(width * TILE_RATIO) }}
    >
      <span aria-hidden="true" className="mb-1 h-0.5 w-1/2 rounded-full bg-bb-muted/40" />
    </div>
  );
}

export interface WireProps {
  id: string;
  status: WireStatus;
  /** The face when the viewer may see it, `null` for a hidden tile. */
  face: Face | null;
  /** `own`: the owner's tile (front); `lying`: the owner's cut wire in front of the stand;
   * otherwise a teammate's tile (back until cut). */
  kind: 'own' | 'lying' | 'mate';
  width: number;
  ring?: Ring;
  enabled?: boolean;
  label: string;
  /** Why the wire may not be picked, shown on hover (a Constraint card's reason). */
  reason?: string;
  onPick?: () => void;
  fx?: WireFx | null;
  /** A blue wire a mission treats as red (mission 11): marked with a red outline and an "R". */
  actsRed?: boolean;
}

export function Wire({
  id,
  status,
  face,
  kind,
  width,
  ring = null,
  enabled = false,
  label,
  reason,
  onPick,
  fx = null,
  actsRed = false,
}: WireProps) {
  const { t } = useTranslation('bomb-busters');
  const lying = kind === 'lying';
  const height = Math.round(width * TILE_RATIO * (lying ? LYING_RATIO : 1));
  const ringClass =
    ring === 'pointed'
      ? 'ring-[3px] ring-bb-pointed ring-offset-1'
      : ring === 'chosen'
        ? 'ring-[3px] ring-bb-wire-blue ring-offset-1'
        : ring === 'allowed'
          ? 'ring-2 ring-bb-good ring-offset-1'
          : ring === 'pinged'
            ? 'ring-4 ring-bb-ping ring-offset-2 motion-safe:animate-pulse'
            : '';
  let body;
  if (lying) {
    body = face && <Front face={face} width={width} muted short />;
  } else if (kind === 'own') {
    // Mission 38: the owner sees the back of their flipped wire.
    body = face ? <Front face={face} width={width} muted={status !== 'uncut'} /> : <Back hidden />;
  } else {
    // Always both sides, so the tile turns over in place once its face is known: when it is cut
    // or revealed, or for every tile once the mission is over (uncut ones then in full color).
    body = (
      <div className="bb-flip h-full w-full">
        <div className="bb-flip-inner" data-flipped={face !== null}>
          <div className="bb-flip-face" data-side="back">
            <Back hidden={face === null} />
          </div>
          <div className="bb-flip-face" data-side="front">
            {face && <Front face={face} width={width} muted={status !== 'uncut'} />}
          </div>
        </div>
      </div>
    );
  }
  return (
    <button
      type="button"
      data-testid={`wire-${id}`}
      data-status={status}
      data-fx={fx?.kind === 'failed' ? fx.id % 2 : undefined}
      aria-label={label}
      title={enabled ? undefined : reason}
      data-ring={ring ?? undefined}
      aria-pressed={ring === 'pointed' || ring === 'chosen'}
      disabled={!enabled}
      onClick={onPick}
      className={`relative block shrink-0 rounded-[3px] p-0 disabled:cursor-default ${ringClass} ${
        enabled ? 'cursor-pointer hover:brightness-110' : ''
      } ${fx?.kind === 'failed' ? 'bb-shake' : ''}`}
      style={{ width, height }}
    >
      {body}
      {actsRed && (
        <span
          data-testid={`acts-red-${id}`}
          title={t('wire.actsRed')}
          className="pointer-events-none absolute inset-0 rounded-[3px] border-[3px] border-bb-wire-red"
        >
          <span className="absolute -top-2 -right-2 flex size-4 items-center justify-center rounded-full bg-bb-wire-red font-bb-num text-[10px] leading-none font-bold text-white">
            R
          </span>
          <span className="sr-only">{t('wire.actsRed')}</span>
        </span>
      )}
      {fx && (
        <span
          key={fx.id}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[3px] ${
            fx.kind === 'cut' ? 'bb-fx-glow' : 'bb-fx-alert'
          }`}
        />
      )}
    </button>
  );
}
