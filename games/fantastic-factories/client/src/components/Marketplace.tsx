// The marketplace as lists: take a blueprint, hire a contractor (the blueprint to discard and,
// with three or more players, the opponent who gets the share), refresh a row, or pass.
import {
  canActInView,
  contractorOf,
  blueprintOf,
  MARKET_SPACES,
  type BlueprintId,
  type MarketMove,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { cardLine, cardName, contractorName, seatName } from '../lib/text';
import { useFactories } from '../store';
import { Pick, Section } from './Field';

const ROWS = ['blueprints', 'contractors'] as const;
const PAYS = ['metal', 'energy'] as const;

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
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const { you } = view;
  const can = (move: MarketMove) => !busy && !!you && canActInView(view, you, move);
  const hand = you ? (view.hands[you] ?? []) : [];
  const others = view.seats.filter((seat) => seat !== you);
  return (
    <Section title={t('market.title')}>
      <h3 className="text-xs font-medium">{t('market.blueprints')}</h3>
      <ul className="flex flex-col gap-1 text-sm">
        {view.marketplace.blueprints.map((card, position) => (
          <li key={position} className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!card || !can({ type: 'take-blueprint', position })}
              onClick={() => void send({ type: 'take-blueprint', position })}
              aria-label={card ? `${t('market.take')} ${cardName(card)}` : t('market.take')}
            >
              {t('market.take')}
            </Button>
            <span>{card ? cardLine(card) : t('market.empty')}</span>
          </li>
        ))}
      </ul>
      <h3 className="text-xs font-medium">{t('market.contractors')}</h3>
      <ul className="flex flex-col gap-2 text-sm">
        {Array.from({ length: MARKET_SPACES }, (_, position) => {
          const contractor = view.marketplace.contractors[position] ?? null;
          const tool = view.tools[position];
          const data = contractor && contractorOf(contractor);
          const discard = choices[`hire:${position}:discard`] ?? '';
          const opponent = choices[`hire:${position}:opponent`] ?? '';
          const needsOpponent = !!data?.opponent && others.length > 1;
          const move: MarketMove | null =
            contractor && discard
              ? {
                  type: 'hire',
                  position,
                  discard: discard as BlueprintId,
                  ...(needsOpponent && opponent && { opponent: opponent as SeatId }),
                }
              : null;
          return (
            <li key={position} className="flex flex-wrap items-end gap-2">
              <span className="min-w-48">
                {contractor ? contractorName(contractor) : t('market.empty')}
                {data && data.energy > 0 && ` (${t('market.extraCost', { count: data.energy })})`}
                <br />
                <span className="text-xs text-muted-foreground">
                  {tool && t('market.needs', { tool: t(`tools.${tool}`) })}
                </span>
              </span>
              {contractor && (
                <>
                  <Pick
                    label={t('market.discard')}
                    value={discard}
                    options={hand
                      .filter((card) => blueprintOf(card).tool === tool)
                      .map((card) => ({ value: card, text: cardName(card) }))}
                    onChange={(value) => choose(`hire:${position}:discard`, value)}
                  />
                  {needsOpponent && (
                    <Pick
                      label={t('market.opponent')}
                      value={opponent}
                      options={others.map((seat) => ({
                        value: seat,
                        text: seatName(presence, seat),
                      }))}
                      onChange={(value) => choose(`hire:${position}:opponent`, value)}
                    />
                  )}
                  <Button
                    size="sm"
                    disabled={!move || !can(move)}
                    onClick={() => move && void send(move)}
                    aria-label={`${t('market.hire')} ${contractorName(contractor)}`}
                  >
                    {t('market.hire')}
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        {ROWS.flatMap((row) =>
          PAYS.map((pay) => (
            <Button
              key={`${row}-${pay}`}
              size="sm"
              variant="outline"
              disabled={!can({ type: 'refresh-row', row, pay })}
              onClick={() => void send({ type: 'refresh-row', row, pay })}
            >
              {t(`market.refresh.${row}-${pay}`)}
            </Button>
          )),
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={!can({ type: 'pass' })}
          onClick={() => void send({ type: 'pass' })}
        >
          {t('market.pass')}
        </Button>
      </div>
    </Section>
  );
}
