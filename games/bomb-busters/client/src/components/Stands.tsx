// The stands: the player's own as rows of values (cut ones struck through), each teammate's as
// numbered slots ("?", a cut value, or an Info token). The player picks wires here: one of their
// blue wires for the setup Info token, a teammate's wire to point at, their own wire to cut.
import {
  canActInView,
  clockwiseFrom,
  valueOf,
  type SeatId,
  type TableView,
  type WireView,
} from '@bomb-busters/rules';
import { seatInfo, type SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { canPickOwn, canPoint } from '../lib/picks';
import { faceLabel, seatName, valueLabel, wireLabel } from '../lib/text';
import { useBombBusters } from '../store';

function WireButton({
  wire,
  text,
  label,
  enabled,
  selected,
  onPick,
}: {
  wire: WireView;
  text: string;
  label: string;
  enabled: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('bomb-busters');
  const gone = wire.status !== 'uncut';
  return (
    <button
      type="button"
      data-testid={`wire-${wire.id}`}
      data-status={wire.status}
      aria-label={label}
      aria-pressed={selected}
      disabled={!enabled}
      onClick={onPick}
      className={`flex min-w-12 flex-col items-center rounded border px-2 py-1 text-sm disabled:cursor-default ${
        selected ? 'border-2 border-bb-blue bg-bb-blue/15' : 'border-input'
      } ${enabled ? 'cursor-pointer hover:bg-muted' : ''} ${gone ? 'opacity-60' : ''}`}
    >
      <span className={`font-semibold ${wire.status === 'cut' ? 'line-through' : ''}`}>{text}</span>
      {wire.status === 'revealed' && (
        <span className="text-xs text-bb-red">{t('board.revealed')}</span>
      )}
      {wire.info !== null && (
        <span className="text-xs text-muted-foreground">
          {t('board.info', { value: valueLabel(wire.info) })}
        </span>
      )}
    </button>
  );
}

/** The player's own stands: every face known, cut ones struck through. */
export function OwnStands({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const stands = view.stands[you] ?? [];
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
    <section aria-labelledby="bb-own" className="flex flex-col gap-2 rounded border p-3">
      <h2 id="bb-own" className="text-sm font-semibold">
        {t('board.yourWires')}
      </h2>
      {stands.map((stand, s) => (
        <div key={s} className="flex flex-wrap items-center gap-1">
          {stands.length > 1 && (
            <span className="w-16 text-xs text-muted-foreground">
              {t('board.stand', { n: s + 1 })}
            </span>
          )}
          {stand.map((wire, p) => {
            const face = wire.face === null ? '?' : faceLabel(wire.face);
            return (
              <WireButton
                key={wire.id}
                wire={wire}
                text={face}
                label={t('board.ownWireLabel', { stand: s + 1, position: p + 1, face })}
                enabled={enabled(wire)}
                selected={choices.info === wire.id || choices.own === wire.id}
                onPick={() => pick(wire)}
              />
            );
          })}
        </div>
      ))}
    </section>
  );
}

/** A teammate's stands as numbered slots: "?" until a wire is cut or revealed (all at the end). */
function TeammateStands({
  view,
  presence,
  seat,
}: {
  view: TableView;
  presence: SeatPresence | null;
  seat: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const { you } = view;
  const stands = view.stands[seat] ?? [];
  const info = seatInfo(presence, seat);
  const tags = [
    seat === view.captain && t('board.captainTag'),
    seat === view.turn && view.phase !== 'over' && t('board.turnTag'),
    info && !info.online && t('board.offline'),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-1" data-testid={`seat-${seat}`}>
      <h3 className="text-sm font-semibold">
        {seatName(presence, seat)}
        {tags.length > 0 && (
          <span className="font-normal text-muted-foreground"> ({tags.join(', ')})</span>
        )}
      </h3>
      {stands.map((stand, s) => (
        <div key={s} className="flex flex-wrap items-center gap-1">
          {stands.length > 1 && (
            <span className="w-16 text-xs text-muted-foreground">
              {t('board.stand', { n: s + 1 })}
            </span>
          )}
          {stand.map((wire, p) => {
            const content = wire.face === null ? '?' : faceLabel(wire.face);
            const enabled =
              !!you && view.phase === 'playing' && canPoint(view, you, wire.id, choices);
            return (
              <div key={wire.id} className="flex flex-col items-center">
                <span className="text-[10px] text-muted-foreground">{p + 1}</span>
                <WireButton
                  wire={wire}
                  text={content}
                  label={t('board.slotLabel', {
                    wire: wireLabel(view, presence, wire.id),
                    content: wire.face === null ? t('board.hidden') : content,
                  })}
                  enabled={enabled}
                  selected={choices.target === wire.id}
                  onPick={() => choose('target', choices.target === wire.id ? null : wire.id)}
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Every other seat, clockwise from the player (all seats for someone watching). */
export function Teammates({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const { you } = view;
  const order = you ? clockwiseFrom(view.seats, you).filter((seat) => seat !== you) : view.seats;
  return (
    <section aria-labelledby="bb-mates" className="flex flex-col gap-3 rounded border p-3">
      <h2 id="bb-mates" className="text-sm font-semibold">
        {you ? t('board.teammates') : t('board.players')}
      </h2>
      {order.map((seat) => (
        <TeammateStands key={seat} view={view} presence={presence} seat={seat} />
      ))}
    </section>
  );
}
