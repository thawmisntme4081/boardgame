// The symbols of one side of a recipe.
import { useTranslation } from 'react-i18next';
import type { DieColor } from '../../lib/dieColor';
import type { Token } from '../../lib/recipeSymbols';
import { Die } from './Die';
import { DieSpace, SymbolIcon } from './symbols';

export interface PlacedDie {
  value: number;
  color: DieColor;
}

/** `dice` fill the die spaces in order (inputs only). */
export function RecipeTokens({ tokens, dice = [] }: { tokens: Token[]; dice?: PlacedDie[] }) {
  const { t } = useTranslation('fantastic-factories');
  let space = 0;
  return tokens.map((token, i) => {
    switch (token.type) {
      case 'die': {
        const placed = dice[space++];
        return placed ? (
          <Die key={i} value={placed.value} color={placed.color} size="2.1em" />
        ) : (
          <DieSpace
            key={i}
            condition={token.condition}
            label={t('art.dieSpace', { condition: token.condition })}
          />
        );
      }
      case 'resource':
        return (
          <span key={i} className="inline-flex items-center gap-[0.15em]">
            {token.discard && <span className="sr-only">{t('art.discard')}</span>}
            {token.amount && (
              <span className="text-[1.45em] leading-none font-bold">
                {token.discard ? `-${token.amount}` : token.amount}
              </span>
            )}
            <SymbolIcon
              name={token.resource}
              label={t(`art.${token.resource}`)}
              className="size-[1.7em]"
            />
          </span>
        );
      case 'word':
        return (
          <span key={i} className="text-[1.15em] leading-[1.1] font-semibold">
            {t(`art.words.${token.word}`)}
          </span>
        );
      case 'joint':
        return (
          <span key={i} className="text-[1.15em] leading-none font-semibold">
            {token.text}
          </span>
        );
    }
  });
}
