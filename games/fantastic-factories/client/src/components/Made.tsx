// What a used card gave this round, for its gray footer: in the player's compound and on an
// opponent's full card.
import { blueprintOf, type BlueprintId, type Made } from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { SymbolIcon, type SymbolName } from './art/symbols';

const MADE: readonly (readonly [keyof Made, SymbolName])[] = [
  ['goods', 'goods'],
  ['metal', 'metal'],
  ['energy', 'energy'],
  ['draw', 'blueprint'],
];

/** "+2 goods +1 metal" in symbols; "Drew a card" for a card that draws on its own. */
export function MadeLine({ card, made }: { card: BlueprintId; made: Made | undefined }) {
  const { t } = useTranslation('fantastic-factories');
  if (made?.draw && blueprintOf(card).trigger) return <>{t('compound.drewCard')}</>;
  const parts = MADE.filter(([key]) => (made?.[key] ?? 0) > 0);
  if (parts.length === 0) return <>{t('art.used')}</>;
  return (
    <>
      <span className="sr-only">{t('compound.made')}</span>
      {parts.map(([key, symbol]) => (
        <span key={key} className="inline-flex items-center gap-[0.1em]">
          +{made?.[key]}
          <SymbolIcon name={symbol} label={t(`art.${symbol}`)} className="size-[1.2em]" />
        </span>
      ))}
    </>
  );
}
