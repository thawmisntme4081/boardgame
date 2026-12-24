// The X token of missions 20 and 35: a dark round token in front of a wire that is not in order and that
// no Equipment card can use; ringed in yellow while the wire waits for the yellow wires (mission 35).
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

/** `width` is the width of the tile it sits before; `locked`: the wire may not be cut yet. */
export function XToken({ width, locked = false }: { width: number; locked?: boolean }) {
  const { t } = useTranslation('bomb-busters');
  const h = Math.round(Math.round(width * INFO_RATIO.width) * INFO_RATIO.height);
  const label = t(locked ? 'tiles.xTokenLocked' : 'tiles.xToken');
  return (
    <div
      role="img"
      data-testid="x-token"
      aria-label={label}
      title={label}
      data-locked={locked || undefined}
      className={`flex items-center justify-center rounded-full border-2 ${
        locked ? 'border-bb-wire-yellow' : 'border-white'
      } bg-bb-ink font-bb-num leading-none font-black text-white shadow`}
      style={{ width: h, height: h, fontSize: Math.round(h * 0.7) }}
    >
      X
    </div>
  );
}
