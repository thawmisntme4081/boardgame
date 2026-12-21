// The opponents column: one box per opponent with their state, dice, resources, goods, hand
// size and the 10 compound spaces, live as each view arrives (a solo game has The Machine's box
// instead, `MachinePanel`). Hovering, focusing or clicking a
// building shows its full card to the left of the column, with what it gave this round.
import {
  blueprintOf,
  END_COMPOUND,
  END_GOODS,
  kindOf,
  prestigeOf,
  type BlueprintId,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import { cardLine, cardName, seatName } from '../lib/text';
import { TYPE_BANNERS } from '../lib/typeColor';
import { BlueprintCard } from './art/BlueprintCard';
import { Die } from './art/Die';
import { SymbolIcon } from './art/symbols';
import { MachinePanel } from './MachinePanel';
import { MadeLine } from './Made';
import { WaitingLabel } from './WaitingLabel';

function Opponent({
  view,
  seat,
  presence,
  below,
}: {
  view: TableView;
  seat: SeatId;
  presence: SeatPresence | null;
  /** The full card hangs down from the box's top (else it rises from its bottom). */
  below: boolean;
}) {
  const { t } = useTranslation('fantastic-factories');
  const [shown, setShown] = useState<BlueprintId | null>(null);
  const player = view.players[seat] as PlayerState;
  const name = seatName(presence, seat);
  const prestige = prestigeOf(player.compound);
  const at = player.compound.findIndex((built) => built.card === shown);
  const state =
    view.phase === 'market'
      ? t(`players.${player.drafted ?? 'waiting'}`)
      : view.phase === 'work'
        ? t(player.done ? 'players.done' : 'players.working')
        : '';
  const tooltip = `ff-card-${seat}`;
  const spaces = Array.from(
    { length: Math.max(END_COMPOUND, player.compound.length) },
    (_, i) => player.compound[i],
  );
  return (
    <li aria-label={name} className="relative flex flex-col gap-1.5 rounded-[10px] bg-white p-2">
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="size-3.5 flex-none rounded-[3px]"
          style={{ background: `var(--color-ff-die-${dieColor(seat)})` }}
        />
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{name}</span>
        {state && (
          <span className="rounded-full bg-[#eef2f5] px-2 py-0.5 text-xs font-semibold">
            {state}
          </span>
        )}
      </div>
      {/* One row for both: a player with Foreman has the label where their dice will be. */}
      {(player.dice.length > 0 || player.waiting) && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          {player.dice.length > 0 && (
            <ul aria-label={t('players.dice')} className="flex flex-wrap gap-1">
              {player.dice.map((die, i) => (
                <li key={i}>
                  <Die
                    value={die.value}
                    color={dieColor(seat, die.extra)}
                    placed={!!die.place}
                    size={18}
                  />
                </li>
              ))}
            </ul>
          )}
          <WaitingLabel view={view} seat={seat} />
        </div>
      )}
      <p className="flex items-center justify-between gap-1 text-[13px] font-semibold whitespace-nowrap">
        <span className="inline-flex items-center gap-0.5">
          <SymbolIcon name="metal" label={t('art.metal')} />
          {player.metal}
        </span>
        <span className="inline-flex items-center gap-0.5">
          <SymbolIcon name="energy" label={t('art.energy')} />
          {player.energy}
        </span>
        <span className="inline-flex items-center gap-0.5">
          <SymbolIcon name="blueprint" label={t('players.hand')} />
          {view.handCounts[seat] ?? 0}
        </span>
        <span className="inline-flex items-center gap-0.5">
          <SymbolIcon name="goods" label={t('art.goods')} />
          {player.goods}/{END_GOODS}
        </span>
        <span>{t('compound.built', { count: player.compound.length, limit: END_COMPOUND })}</span>
      </p>
      <ul aria-label={t('players.compound')} className="grid grid-cols-5 gap-1">
        {spaces.map((built, i) => (
          <li key={built?.card ?? i} className="h-7.5 min-w-0">
            {built ? (
              <button
                type="button"
                className={`flex h-full w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg font-ff-title text-[11px] leading-[1.05] font-semibold max-[1439px]:text-[10px] ${TYPE_BANNERS[blueprintOf(built.card).type]}`}
                aria-label={cardLine(built.card)}
                {...(shown === built.card && { 'aria-describedby': tooltip })}
                onMouseEnter={() => setShown(built.card)}
                onMouseLeave={() => setShown(null)}
                onFocus={() => setShown(built.card)}
                onBlur={() => setShown(null)}
                onClick={() => setShown(built.card)}
                onKeyDown={(event) => event.key === 'Escape' && setShown(null)}
              >
                <span className="line-clamp-2">{cardName(built.card)}</span>
              </button>
            ) : (
              <div className="h-full rounded-lg border border-dashed border-[#aab4bf]" />
            )}
          </li>
        ))}
      </ul>
      {shown && at >= 0 && (
        <div
          id={tooltip}
          role="tooltip"
          className={`pointer-events-none absolute right-full z-20 mr-3 w-46.75 rounded-[14px] bg-ff-ink p-1.5 shadow-xl ${below ? 'top-0' : 'bottom-0'}`}
        >
          <BlueprintCard
            kind={kindOf(shown)}
            {...(kindOf(shown) === 'beacon' && { prestige: prestige[at] })}
          />
          {player.compound[at]?.activated && (
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 rounded-[6px] bg-[#cdd5dd] px-2 py-1 text-center text-sm font-semibold">
              {player.compound[at].copied && (
                <span>{t('compound.copied', { name: cardName(player.compound[at].copied) })}</span>
              )}
              <MadeLine card={shown} made={player.compound[at].made} />
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export function Players({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <section aria-label={t('players.title')} className="font-ff-text text-ff-ink">
      <ul className="flex flex-col gap-2">
        {view.machine && <MachinePanel machine={view.machine} />}
        {view.seats
          .filter((seat) => seat !== view.you)
          .map((seat, i) => (
            <Opponent key={seat} view={view} seat={seat} presence={presence} below={i < 2} />
          ))}
      </ul>
    </section>
  );
}
