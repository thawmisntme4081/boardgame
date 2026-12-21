// An Info token in front of a wire: a rectangle, gray with the number for a blue wire, yellow
// with no number for a yellow wire. A token just placed (`fresh`) pops in.
import type { InfoValue } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

/** `width` is the width of the tile it sits before; the token is a little narrower. */
export function InfoToken({
  value,
  width,
  fresh = false,
}: {
  value: InfoValue;
  width: number;
  /** Placed by the change just shown: pops in (outlined for a moment with reduced motion). */
  fresh?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const w = Math.round(width * INFO_RATIO.width);
  const h = Math.round(w * INFO_RATIO.height);
  const yellow = value === 'yellow';
  return (
    <div
      role="img"
      aria-label={yellow ? t('tiles.infoYellow') : t('tiles.infoNumber', { value })}
      className={`flex items-center justify-center rounded-[3px] border font-bb-num leading-none font-bold ${
        yellow
          ? 'border-[#c49300] bg-bb-wire-yellow'
          : 'border-[#98a3ae] bg-bb-info-gray text-bb-ink'
      } ${fresh ? 'bb-token-new' : ''}`}
      style={{ width: w, height: h, fontSize: Math.round(h * 0.62) }}
    >
      {yellow ? null : value}
    </div>
  );
}
