// The mark in front of mission 38's flipped wire (its shape is ours: the game has no token for it): the
// wire stands out of order at the far right, its owner sees its back, and no Equipment card can use it.
import { RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

/** `width` is the width of the tile it sits before; `own`: the viewer is the wire's owner. */
export function FlippedToken({ width, own }: { width: number; own: boolean }) {
  const { t } = useTranslation('bomb-busters');
  const h = Math.round(Math.round(width * INFO_RATIO.width) * INFO_RATIO.height);
  const label = t(own ? 'tiles.flippedOwn' : 'tiles.flipped');
  return (
    <div
      role="img"
      data-testid="flipped-token"
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-full border-2 border-white bg-bb-pointed text-white shadow"
      style={{ width: h, height: h }}
    >
      <RotateCw aria-hidden="true" size={Math.round(h * 0.65)} strokeWidth={3} />
    </div>
  );
}
