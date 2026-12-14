// A player's own metal, energy and goods. The names are hidden on the narrower desktop (icons
// and numbers only), and stay for screen readers.
import { END_GOODS, RESOURCE_LIMIT, resourcesOf, type PlayerState } from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { SymbolIcon } from './art/symbols';

export function Resources({ player }: { player: PlayerState }) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <ul aria-label={t('resources.title')} className="flex items-center gap-4">
        {(['metal', 'energy', 'goods'] as const).map((key) => (
          <li key={key} className="inline-flex items-center gap-1">
            <SymbolIcon name={key} className="size-5" />
            <span className="text-xl leading-none font-bold">{player[key]}</span>
            <span className="text-sm max-[1439px]:sr-only">{t(`art.${key}`)}</span>
          </li>
        ))}
      </ul>
      <span className="text-sm text-ff-muted">
        {t('resources.kept', { count: resourcesOf(player), limit: RESOURCE_LIMIT })}
        {player.goods >= END_GOODS && ` · ${t('resources.endReached')}`}
      </span>
    </div>
  );
}
