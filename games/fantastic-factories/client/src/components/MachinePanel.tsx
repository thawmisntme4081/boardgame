// The Machine's box in the opponents column (solo games): its difficulty, goods and live score,
// its compound grouped by type (the same chips as an opponent's, with the full card on hover)
// and, beside each type, the die of its color with what it did in its last turn; the green die
// below says what The Machine took from the marketplace. Everything is public: its dice are shown
// as they were rolled.
import {
  blueprintOf,
  CARD_TYPES,
  END_GOODS,
  kindOf,
  MACHINE_DIE_TYPES,
  machineScoreOf,
  type BlueprintId,
  type CardType,
  type MachineColor,
  type MachineState,
} from '@factories/rules';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cardLine, cardName } from '../lib/text';
import { TYPE_BANNERS } from '../lib/typeColor';
import { BlueprintCard } from './art/BlueprintCard';
import { Die } from './art/Die';
import { SymbolIcon } from './art/symbols';

const TYPE_COLORS = Object.fromEntries(
  Object.entries(MACHINE_DIE_TYPES).map(([color, type]) => [type, color as MachineColor]),
) as Partial<Record<CardType, MachineColor>>;

const DIE_SIZE = 26;

export function MachinePanel({ machine }: { machine: MachineState }) {
  const { t } = useTranslation('fantastic-factories');
  const [shown, setShown] = useState<BlueprintId | null>(null);
  const { last } = machine;
  const dieOf = (color: MachineColor) => machine.dice.find((die) => die.color === color);
  const cardsOf = (type: CardType) =>
    machine.compound.filter((card) => blueprintOf(card).type === type);
  const tooltip = 'ff-card-machine';
  const green = dieOf('green');
  return (
    <li
      aria-label={t('machine.name')}
      className="relative flex flex-col gap-1.5 rounded-[10px] bg-white p-2"
    >
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="size-3.5 flex-none rounded-[3px] bg-ff-ink ring-2 ring-[#aab4bf]"
        />
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{t('machine.name')}</span>
        <span className="rounded-full bg-[#eef2f5] px-2 py-0.5 text-xs font-semibold">
          {t(`machine.difficulty.${machine.difficulty}`)}
        </span>
      </div>
      <p className="flex items-center justify-between gap-1 text-[13px] font-semibold whitespace-nowrap">
        <span className="inline-flex items-center gap-0.5">
          <SymbolIcon name="goods" label={t('art.goods')} />
          {machine.goods}/{END_GOODS}
        </span>
        <span>{t('machine.cards', { count: machine.compound.length })}</span>
        <span className="rounded-md bg-ff-utility px-2 py-0.5 text-ff-ink">
          {t('machine.points', { count: machineScoreOf(machine) })}
        </span>
      </p>
      <ul aria-label={t('machine.compound')} className="flex flex-col gap-1.5">
        {CARD_TYPES.map((type) => {
          const color = TYPE_COLORS[type];
          if (!color && cardsOf(type).length === 0) return null;
          const die = color ? dieOf(color) : undefined;
          const made = !!color && !!last?.made.includes(color);
          return (
            <li key={type} className="flex items-start gap-1.5" aria-label={t(`types.${type}`)}>
              <div className="flex w-9 flex-none flex-col items-center gap-0.5">
                {die ? (
                  <Die value={die.value} color={die.color} size={DIE_SIZE} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="box-border size-6.5 rounded-[6px] border border-dashed border-[#aab4bf]"
                  />
                )}
                {color && (
                  <span className="inline-flex h-3.5 items-center text-[11px] leading-none font-bold">
                    {made ? (
                      <>
                        <SymbolIcon name="goods" label={t('machine.made')} className="size-3" />
                        +1
                      </>
                    ) : (
                      die && (
                        <span className="text-ff-muted">
                          -<span className="sr-only">{t('machine.noGood')}</span>
                        </span>
                      )
                    )}
                  </span>
                )}
              </div>
              <ul className="grid min-w-0 flex-1 grid-cols-3 gap-1">
                {cardsOf(type).map((card) => (
                  <li key={card} className="h-7.5 min-w-0">
                    <button
                      type="button"
                      className={`flex h-full w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg font-ff-title text-[11px] leading-[1.05] font-semibold max-[1439px]:text-[10px] ${TYPE_BANNERS[type]}`}
                      aria-label={cardLine(card)}
                      {...(shown === card && { 'aria-describedby': tooltip })}
                      onMouseEnter={() => setShown(card)}
                      onMouseLeave={() => setShown(null)}
                      onFocus={() => setShown(card)}
                      onBlur={() => setShown(null)}
                      onClick={() => setShown(card)}
                      onKeyDown={(event) => event.key === 'Escape' && setShown(null)}
                    >
                      <span className="line-clamp-2">{cardName(card)}</span>
                    </button>
                  </li>
                ))}
                {cardsOf(type).length === 0 && (
                  <li className="col-span-3 flex h-7.5 items-center text-xs text-ff-muted">
                    {t('machine.noCards', { type: t(`types.${type}`) })}
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-1.5 rounded-lg bg-[#eef2f5] p-1.5">
        {green ? (
          <Die value={green.value} color="green" size={DIE_SIZE} />
        ) : (
          <span
            aria-hidden="true"
            className="box-border size-6.5 flex-none rounded-[6px] border border-dashed border-[#aab4bf]"
          />
        )}
        <p role="status" className="min-w-0 flex-1 text-xs leading-tight font-semibold">
          {last ? (
            <>
              {last.took
                ? t('machine.took', { name: cardName(last.took) })
                : t('machine.tookNothing')}
              {last.discarded && (
                <span className="block font-normal">
                  {t(`machine.discarded.${last.discarded}`)}
                </span>
              )}
              <span className="block font-normal text-ff-muted">
                {t('machine.lastTurn', { round: last.round })}
              </span>
            </>
          ) : (
            t('machine.notYet')
          )}
        </p>
      </div>
      {shown && machine.compound.includes(shown) && (
        <div
          id={tooltip}
          role="tooltip"
          className="pointer-events-none absolute top-0 right-full z-20 mr-3 w-46.75 rounded-[14px] bg-ff-ink p-1.5 shadow-xl"
        >
          <BlueprintCard kind={kindOf(shown)} />
          <p className="mt-1 rounded-[6px] bg-[#cdd5dd] px-2 py-1 text-center text-sm font-semibold">
            {t('machine.cardPoints', { count: blueprintOf(shown).type === 'monument' ? 2 : 1 })}
          </p>
        </div>
      )}
    </li>
  );
}
