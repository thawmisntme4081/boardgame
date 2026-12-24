// Mission 20's X token: a dark round token in front of a wire that is not in order and that no
// Equipment card can use.
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

/** `width` is the width of the tile it sits before. */
export function XToken({ width }: { width: number }) {
  const { t } = useTranslation('bomb-busters');
  const h = Math.round(Math.round(width * INFO_RATIO.width) * INFO_RATIO.height);
  return (
    <div
      role="img"
      data-testid="x-token"
      aria-label={t('tiles.xToken')}
      title={t('tiles.xToken')}
      className="flex items-center justify-center rounded-full border-2 border-white bg-bb-ink font-bb-num leading-none font-black text-white shadow"
      style={{ width: h, height: h, fontSize: Math.round(h * 0.7) }}
    >
      X
    </div>
  );
}
