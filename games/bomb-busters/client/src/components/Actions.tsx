// The player's actions: the setup Info token, then Dual Cut (the three picks and the button),
// Solo Cut per value and Reveal Your Red Wires. Every button is enabled by `canActInView`.
import {
  canActInView,
  type PlaceInfoMove,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { canName, dualCutOf, firstOwnOf, parseValue, valuesToName } from '../lib/picks';
import { valueLabel, wireLabel } from '../lib/text';
import { useBombBusters } from '../store';

export function Actions({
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
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  if (view.phase === 'over') return null;
  const mine = view.turn === you;

  if (view.phase === 'info') {
    const move: PlaceInfoMove | null = choices.info
      ? { type: 'place-info', wire: choices.info as WireId }
      : null;
    return (
      <section
        aria-labelledby="bb-actions"
        className="flex flex-col gap-2 rounded border p-3 text-sm"
      >
        <h2 id="bb-actions" className="font-semibold">
          {t('actions.heading')}
        </h2>
        {mine ? (
          <>
            <p>{t('actions.infoHint')}</p>
            <p data-testid="info-pick">
              {choices.info
                ? t('actions.infoPicked', { wire: wireLabel(view, presence, choices.info) })
                : t('actions.infoNone')}
            </p>
            <div>
              <Button
                data-testid="place-info"
                disabled={busy || !move || !canActInView(view, you, move)}
                onClick={() => move && void send(move)}
              >
                {t('actions.placeInfo')}
              </Button>
            </div>
          </>
        ) : (
          <p>{t('actions.waiting')}</p>
        )}
      </section>
    );
  }

  const values = valuesToName(view, you);
  const picked = parseValue(choices.value);
  const dual = dualCutOf(choices);
  const reveal = { type: 'reveal-red' } as const;
  return (
    <section
      aria-labelledby="bb-actions"
      className="flex flex-col gap-2 rounded border p-3 text-sm"
    >
      <h2 id="bb-actions" className="font-semibold">
        {t('actions.heading')}
      </h2>
      {!mine && <p>{t('actions.waiting')}</p>}

      <p>{t('actions.dualCutHint')}</p>
      <p data-testid="dual-cut-target">
        {choices.target
          ? t('actions.target', { wire: wireLabel(view, presence, choices.target) })
          : t('actions.targetNone')}
      </p>
      <div
        className="flex flex-wrap items-center gap-1"
        role="group"
        aria-label={t('actions.valueLabel')}
      >
        <span>{t('actions.valueLabel')}</span>
        {values.map((value) => (
          <Button
            key={value}
            size="sm"
            variant={picked === value ? 'default' : 'outline'}
            data-testid={`value-${value}`}
            aria-label={t('actions.nameValue', { value: valueLabel(value) })}
            aria-pressed={picked === value}
            disabled={!canName(view, you, value, choices)}
            onClick={() => {
              choose('value', String(value));
              // The first wire of the value is cut unless the player picks another of theirs.
              const own = choices.own && parseValue(choices.value) === value ? choices.own : null;
              choose('own', own ?? firstOwnOf(view, you, value));
            }}
          >
            {valueLabel(value)}
          </Button>
        ))}
      </div>
      <p data-testid="dual-cut-own">
        {choices.own
          ? t('actions.own', { wire: wireLabel(view, presence, choices.own) })
          : t('actions.ownNone')}
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="dual-cut"
          disabled={busy || !dual || !canActInView(view, you, dual)}
          onClick={() => dual && void send(dual)}
        >
          {t('actions.dualCut')}
        </Button>
        <Button
          variant="outline"
          data-testid="clear-picks"
          disabled={Object.keys(choices).length === 0}
          onClick={() => {
            for (const field of Object.keys(choices)) choose(field, null);
          }}
        >
          {t('actions.clear')}
        </Button>
      </div>

      <div
        className="flex flex-wrap items-center gap-1"
        role="group"
        aria-label={t('actions.soloCutLabel')}
      >
        <span>{t('actions.soloCutLabel')}</span>
        {values.map((value) => {
          const move = { type: 'solo-cut', value } as const;
          return (
            <Button
              key={value}
              size="sm"
              variant="outline"
              data-testid={`solo-cut-${value}`}
              disabled={busy || !canActInView(view, you, move)}
              onClick={() => void send(move)}
            >
              {t('actions.soloCut', { value: valueLabel(value) })}
            </Button>
          );
        })}
      </div>

      <div>
        <Button
          variant="outline"
          data-testid="reveal-red"
          disabled={busy || !canActInView(view, you, reveal)}
          onClick={() => void send(reveal)}
        >
          {t('actions.revealRed')}
        </Button>
      </div>
    </section>
  );
}
