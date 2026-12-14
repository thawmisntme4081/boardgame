// The marketplace. In the market phase: both rows with their deck and discard counts and "New
// row for 1", then the action strip to take a blueprint or hire a contractor (the hand pays,
// see `Hand`). In the work phase: the same eight cards, read only; and the four blueprints to pick
// from when Replicator is used.
import {
  canActInView,
  contractorKindOf,
  contractorOf,
  kindOf,
  MARKET_SPACES,
  type BlueprintId,
  type ContractorId,
  type MarketMove,
  REPLICATOR_ENERGY,
  type SeatId,
  type TableView,
  type Tool,
} from '@factories/rules';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@platform/ui/components/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@platform/ui/components/popover';
import type { SeatPresence } from '@platform/ui/game';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ACT_FIELDS,
  activateMoves,
  copyOf,
  marketMoves,
  marketPick,
  type MarketPick,
} from '../lib/picks';
import { cardLine, cardName, contractorLabel, contractorName, seatName } from '../lib/text';
import { useFactories } from '../store';
import { BlueprintCard } from './art/BlueprintCard';
import { ContractorCard } from './art/ContractorCard';
import { SymbolIcon, ToolBadge } from './art/symbols';

type Row = 'blueprints' | 'contractors';

const PAYS = ['metal', 'energy'] as const;
const SPACES = Array.from({ length: MARKET_SPACES }, (_, i) => i);
const CARD_WIDTH = 'w-26 min-[1440px]:w-[116px]';
const SMALL_BUTTON =
  'h-7.5 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-50';

/** An empty space: its deck and discard pile ran out. */
function EmptySpace() {
  const { t } = useTranslation('fantastic-factories');
  return (
    <div className="flex aspect-[10.4/14.6] w-full items-center justify-center rounded-md border-2 border-dashed border-ff-line text-sm">
      {t('market.empty')}
    </div>
  );
}

/** The tool a contractor space asks for, on the left of its card under the banner. */
function ToolToken({ tool }: { tool: Tool }) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <span className="pointer-events-none absolute top-[24%] left-[5%] w-[28%]">
      <ToolBadge
        tool={tool}
        label={t('art.tool', { tool: t(`tools.${tool}`) })}
        className="aspect-square w-full"
      />
    </span>
  );
}

/** A discard pile's count; it opens to show every card. */
function DiscardPile({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <Dialog>
      <DialogTrigger
        className="cursor-pointer underline underline-offset-2 disabled:cursor-default disabled:no-underline"
        disabled={count === 0}
      >
        {t('market.discardCount', { count })}
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl" aria-describedby={undefined}>
        <DialogTitle>{title}</DialogTitle>
        <ul className="flex max-h-[70vh] flex-wrap gap-2 overflow-y-auto p-1">{children}</ul>
      </DialogContent>
    </Dialog>
  );
}

/** "New row for 1": pay 1 metal or 1 energy to replace a row. */
function NewRow({ view, row }: { view: TableView; row: Row }) {
  const { t } = useTranslation('fantastic-factories');
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const [open, setOpen] = useState(false);
  const { you } = view;
  const move = (pay: (typeof PAYS)[number]): MarketMove => ({ type: 'refresh-row', row, pay });
  const can = (pay: (typeof PAYS)[number]) => !!you && canActInView(view, you, move(pay));
  const possible = PAYS.some(can);
  return (
    <Popover open={open && possible} onOpenChange={setOpen}>
      <PopoverTrigger className={`ml-auto ${SMALL_BUTTON}`} disabled={!possible}>
        {t('market.newRow')}
      </PopoverTrigger>
      <PopoverContent className="w-64 font-ff-text text-ff-ink" align="end">
        <p>{t('market.newRowHint')}</p>
        <div className="flex flex-wrap gap-2">
          {PAYS.map((pay) => (
            <button
              key={pay}
              type="button"
              className={`inline-flex items-center gap-1 whitespace-nowrap ${SMALL_BUTTON}`}
              disabled={busy || !can(pay)}
              aria-label={t(`market.refresh.${row}-${pay}`)}
              onClick={() => {
                setOpen(false);
                void send(move(pay));
              }}
            >
              <SymbolIcon name={pay} />
              {t(pay === 'metal' ? 'market.payMetal' : 'market.payEnergy')}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function BlueprintSpace({ card, picked }: { card: BlueprintId | null; picked: boolean }) {
  return card ? (
    <BlueprintCard kind={kindOf(card)} state={picked ? 'picked' : 'idle'} />
  ) : (
    <EmptySpace />
  );
}

/** A row's heading: its name, deck and discard counts, "New row for 1". */
function RowHead({ view, row }: { view: TableView; row: Row }) {
  const { t } = useTranslation('fantastic-factories');
  const deck = row === 'blueprints' ? view.blueprintDeckSize : view.contractorDeckSize;
  const pile = row === 'blueprints' ? view.blueprintDiscard : view.contractorDiscard;
  return (
    <div className="flex h-8.5 items-center gap-2.5 pb-2">
      <h2 className="font-ff-title text-lg leading-none font-semibold">{t(`market.${row}`)}</h2>
      <span className="flex gap-1 text-sm">
        <span>{t('market.deck', { count: deck })}</span>
        <DiscardPile
          count={pile.length}
          title={t(
            row === 'blueprints' ? 'market.discardedBlueprints' : 'market.discardedContractors',
            { count: pile.length },
          )}
        >
          {row === 'blueprints'
            ? [...view.blueprintDiscard].reverse().map((card) => (
                <li key={card} className="w-26">
                  <BlueprintCard kind={kindOf(card)} />
                </li>
              ))
            : [...view.contractorDiscard].reverse().map((card) => (
                <li key={card} className="w-26">
                  <ContractorCard kind={contractorKindOf(card)} />
                </li>
              ))}
        </DiscardPile>
      </span>
      <NewRow view={view} row={row} />
    </div>
  );
}

/** What the action strip says. */
function useMessage(
  view: TableView,
  presence: SeatPresence | null,
  moves: MarketMove[],
  pick: MarketPick | null,
): string {
  const { t } = useTranslation('fantastic-factories');
  if (view.market && view.market.seat !== view.you) {
    return t('market.choosing', { name: seatName(presence, view.market.seat) });
  }
  if (!pick) {
    return moves.some((m) => m.type === 'pass') ? t('market.mustPass') : t('market.pickSomething');
  }
  if (pick.row === 'blueprints') {
    const card = view.marketplace.blueprints[pick.position] as BlueprintId;
    return t('market.takeCard', { name: cardName(card) });
  }
  const contractor = view.marketplace.contractors[pick.position] as ContractorId;
  const tool = view.tools[pick.position] as Tool;
  const name = contractorName(contractor);
  const { energy } = contractorOf(contractor);
  const extra = energy > 0 ? ` ${t('market.alsoPay', { count: energy })}` : '';
  if (!pick.pay) return t('market.pickPayment', { name, tool: t(`tools.${tool}`) }) + extra;
  const card = cardName(pick.pay);
  if (!pick.move) return t('market.pickOpponent', { card }) + extra;
  return t('market.ready', { card, name }) + extra;
}

function ActionStrip({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const { you } = view;
  const moves = marketMoves(view, you);
  const pick = marketPick(moves, choices);
  const message = useMessage(view, presence, moves, pick);
  const hiring = pick?.row === 'contractors';
  const move = pick?.move ?? null;
  const picked =
    pick &&
    (hiring
      ? view.marketplace.contractors[pick.position]
      : view.marketplace.blueprints[pick.position]);
  const verb = t(hiring ? 'market.hire' : 'market.take');
  const label = picked
    ? `${verb} ${hiring ? contractorName(picked as ContractorId) : cardName(picked as BlueprintId)}`
    : verb;
  return (
    <div className="flex min-h-12 items-center gap-2 rounded-lg bg-white py-1.5 pr-2 pl-3.5">
      <p aria-live="polite" className="min-w-0 flex-1 text-[15px] leading-tight">
        {message}
      </p>
      {pick && pick.opponents.length > 0 && (
        <div role="group" aria-label={t('market.opponent')} className="flex gap-1.5">
          {pick.opponents.map((seat) => (
            <button
              key={seat}
              type="button"
              className={`h-8.5 max-w-40 cursor-pointer truncate rounded-[7px] border px-3 text-sm font-semibold max-[1439px]:max-w-32.5 ${pick.opponent === seat ? 'border-ff-ink bg-ff-ink text-white' : 'border-[#aab4bf] bg-white'}`}
              aria-pressed={pick.opponent === seat}
              title={seatName(presence, seat)}
              onClick={() => choose('market:to', seat)}
            >
              {seatName(presence, seat)}
            </button>
          ))}
        </div>
      )}
      {moves.some((m) => m.type === 'pass') && (
        <button
          type="button"
          className={`${SMALL_BUTTON} h-9!`}
          disabled={busy}
          onClick={() => void send({ type: 'pass' })}
        >
          {t('market.pass')}
        </button>
      )}
      <button
        type="button"
        className="h-9 cursor-pointer rounded-lg bg-ff-ink px-4.5 text-[15px] font-bold text-white disabled:cursor-default disabled:bg-[#d9dfe6] disabled:text-ff-muted"
        aria-label={label}
        disabled={busy || !you || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
      >
        {verb}
      </button>
    </div>
  );
}

/** The market phase's panel. */
export function Marketplace({
  view,
  presence,
}: {
  view: TableView;
  presence: SeatPresence | null;
}) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const moves = marketMoves(view, view.you);
  const pick = marketPick(moves, choices);
  const yourTurn = !!view.you && view.market?.seat === view.you;
  const isPicked = (row: Row, position: number) => pick?.row === row && pick.position === position;
  const select = (row: Row, position: number) => {
    choose('market:pick', `${row}:${position}`);
    choose('market:pay', '');
    choose('market:to', '');
  };
  return (
    <section
      aria-label={t('market.title')}
      className="flex flex-col gap-2.5 rounded-[10px] bg-[#eef2f5] px-3.5 py-3 font-ff-text text-ff-ink"
    >
      <div className="flex justify-between gap-5">
        <div>
          <RowHead view={view} row="blueprints" />
          <ul className="flex gap-1.5 min-[1440px]:gap-2">
            {SPACES.map((position) => {
              const card = view.marketplace.blueprints[position] ?? null;
              const picked = isPicked('blueprints', position);
              return (
                <li key={position} className={CARD_WIDTH}>
                  {card ? (
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-md disabled:cursor-default"
                      aria-label={cardLine(card)}
                      aria-pressed={picked}
                      disabled={
                        !moves.some((m) => m.type === 'take-blueprint' && m.position === position)
                      }
                      onClick={() => select('blueprints', position)}
                    >
                      <BlueprintCard kind={kindOf(card)} state={picked ? 'picked' : 'idle'} />
                    </button>
                  ) : (
                    <EmptySpace />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <RowHead view={view} row="contractors" />
          <ul className="flex gap-1.5 min-[1440px]:gap-2">
            {SPACES.map((position) => {
              const card = view.marketplace.contractors[position] ?? null;
              const tool = view.tools[position] as Tool;
              const picked = isPicked('contractors', position);
              const hireable = moves.some((m) => m.type === 'hire' && m.position === position);
              return (
                <li key={position} className={CARD_WIDTH}>
                  {card ? (
                    <button
                      type="button"
                      className="relative block w-full cursor-pointer rounded-md disabled:cursor-default"
                      aria-label={contractorLabel(card, tool)}
                      aria-pressed={picked}
                      disabled={!hireable}
                      onClick={() => select('contractors', position)}
                    >
                      <ContractorCard
                        kind={contractorKindOf(card)}
                        state={picked ? 'picked' : yourTurn && !hireable ? 'off' : 'idle'}
                      />
                      <ToolToken tool={tool} />
                    </button>
                  ) : (
                    <EmptySpace />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <ActionStrip view={view} presence={presence} />
    </section>
  );
}

/**
 * Replicator's pick: the marketplace blueprints, those it cannot copy (or cannot use now) dimmed.
 * The die taken along is kept when the picked card can use it.
 */
export function CopyRow({ view, you, card }: { view: TableView; you: SeatId; card: BlueprintId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const moves = activateMoves(view, you).filter((m) => m.card === card);
  const pick = (position: number) => {
    const die = choices['act:dice'] ? Number(choices['act:dice']) : null;
    const fits = die !== null && moves.some((m) => m.copy === position && m.dice.includes(die));
    choose('act:dice', fits ? String(die) : '');
    choose('act:copy', String(position));
  };
  return (
    <section
      aria-label={t('market.copyTitle')}
      className="flex items-center gap-3 rounded-[10px] bg-[#eef2f5] p-3 font-ff-text text-ff-ink"
    >
      <ul className="flex gap-1.5 min-[1440px]:gap-2">
        {SPACES.map((position) => {
          const source = view.marketplace.blueprints[position] ?? null;
          const can = moves.some((m) => m.copy === position);
          return (
            <li key={position} className={CARD_WIDTH}>
              {source ? (
                <button
                  type="button"
                  className="block w-full cursor-pointer rounded-md disabled:cursor-default"
                  aria-label={cardLine(source)}
                  disabled={!can}
                  onClick={() => pick(position)}
                >
                  <BlueprintCard kind={kindOf(source)} state={can ? 'legal' : 'off'} />
                </button>
              ) : (
                <EmptySpace />
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 rounded-lg bg-white py-2 pr-2 pl-3.5">
        <p aria-live="polite" className="min-w-0 flex-1 text-[15px] leading-tight">
          {t('market.copy', { energy: REPLICATOR_ENERGY })}
        </p>
        <button
          type="button"
          className={`${SMALL_BUTTON} h-9!`}
          onClick={() => ACT_FIELDS.forEach((field) => choose(field, ''))}
        >
          {t('compound.cancel')}
        </button>
      </div>
    </section>
  );
}

/** The work phase's read-only row of the eight cards. */
export function MarketplaceRow({ view }: { view: TableView }) {
  const { t } = useTranslation('fantastic-factories');
  // The card Replicator is copying.
  const copy = useFactories((s) => copyOf(s.choices));
  return (
    <section
      aria-label={t('market.title')}
      className="rounded-[10px] bg-[#eef2f5] p-3 font-ff-text text-ff-ink"
    >
      <ul className="flex gap-1.5 min-[1440px]:gap-2">
        {SPACES.map((position) => (
          <li key={`blueprint-${position}`} className={`relative ${CARD_WIDTH}`}>
            <BlueprintSpace
              card={view.marketplace.blueprints[position] ?? null}
              picked={copy === position}
            />
            {copy === position && (
              <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-lg bg-ff-ink px-2 text-xs leading-4 font-bold whitespace-nowrap text-white">
                {t('market.itsRecipe')}
              </span>
            )}
          </li>
        ))}
        {SPACES.map((position) => {
          const card = view.marketplace.contractors[position] ?? null;
          const tool = view.tools[position] as Tool;
          return (
            <li key={`contractor-${position}`} className={`relative ${CARD_WIDTH}`}>
              {card ? (
                <>
                  <ContractorCard kind={contractorKindOf(card)} />
                  <ToolToken tool={tool} />
                </>
              ) : (
                <EmptySpace />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
