// The mark in front of the player's own tripwire (mission 41; its shape is ours: the game has no token for
// it): nobody names this yellow wire, a teammate must point at it. Only its owner sees the mark.
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

/** `width` is the width of the tile it sits before. */
export function TripwireToken({ width }: { width: number }) {
  const { t } = useTranslation('bomb-busters');
  const h = Math.round(Math.round(width * INFO_RATIO.width) * INFO_RATIO.height);
  const label = t('tiles.tripwireOwn');
  return (
    <div
      role="img"
      data-testid="tripwire-token"
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-full border-2 border-white bg-bb-wire-yellow text-bb-ink shadow"
      style={{ width: h, height: h }}
    >
      <TriangleAlert aria-hidden="true" size={Math.round(h * 0.65)} strokeWidth={2.5} />
    </div>
  );
}
