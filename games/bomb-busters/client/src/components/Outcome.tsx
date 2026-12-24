// The mission's end as it happens (Bomb Busters 03, task 8): "BOOM" over the board when it is
// lost (a red flash, an SVG burst, comic-style text), a green "Mission complete" banner when it
// is won. Shown only when a view ends the mission (`lib/feedback.ts`), never for a mission seen
// already over; it goes away by itself after `OUTCOME_MS` and never takes a click, so the final
// table and the end panel stay usable. With reduced motion it is the same picture, still.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** How long the explosion or the success banner stays. */
export const OUTCOME_MS = 2500;

const W = 400;
const H = 300;

/** A star with `points` spikes around (`W/2`, `H/2`), as a polygon's points. */
function star(points: number, outer: number, inner: number, twist = 0): string {
  return Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner;
    // Uneven spikes look more like a comic burst than a regular star.
    const jag = i % 4 === 0 ? 1 : i % 4 === 2 ? 0.86 : 1;
    const angle = ((i * 180) / points + twist) * (Math.PI / 180);
    const x = W / 2 + radius * jag * Math.sin(angle) * 1.15;
    const y = H / 2 - radius * jag * Math.cos(angle);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

function Boom() {
  const { t } = useTranslation('bomb-busters');
  return (
    <>
      <span className="sr-only">{t('outcome.boomLabel')}</span>
      <div
        aria-hidden="true"
        className="bb-boom-flash absolute inset-0"
        style={{
          opacity: 0.45,
          background:
            'radial-gradient(circle at center, rgb(212 38 58 / 0.7), rgb(212 38 58 / 0.35) 55%, rgb(150 20 30 / 0.25))',
        }}
      />
      <div aria-hidden="true" className="relative aspect-[4/3] w-[min(80vmin,640px)]">
        <svg className="bb-boom-burst absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`}>
          <polygon
            points={star(14, 140, 86)}
            fill="#d4263a"
            stroke="#151b23"
            strokeWidth={5}
            strokeLinejoin="round"
          />
          <polygon points={star(14, 112, 70, 7)} fill="#ff5a1f" strokeLinejoin="round" />
          <polygon points={star(12, 86, 58, 3)} fill="#f5b800" />
          <ellipse cx={W / 2} cy={H / 2} rx={70} ry={46} fill="#fff3c4" />
        </svg>
        <svg className="bb-boom-text absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`}>
          <g transform={`rotate(-8 ${W / 2} ${H / 2})`}>
            {/* A hard drop shadow, then the text with a thick dark outline. */}
            <text
              x={W / 2 + 6}
              y={H / 2 + 7}
              textAnchor="middle"
              dominantBaseline="central"
              className="font-bb-num"
              fontSize={104}
              fontWeight={700}
              fill="#151b23"
            >
              {t('outcome.boom')}
            </text>
            <text
              x={W / 2}
              y={H / 2}
              textAnchor="middle"
              dominantBaseline="central"
              className="font-bb-num"
              fontSize={104}
              fontWeight={700}
              fill="#fff"
              stroke="#151b23"
              strokeWidth={9}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {t('outcome.boom')}
            </text>
          </g>
        </svg>
      </div>
    </>
  );
}

function Success() {
  const { t } = useTranslation('bomb-busters');
  return (
    <div className="absolute inset-x-0 top-[18%] flex justify-center">
      <div className="bb-success flex items-center gap-3 rounded-2xl border-2 border-white/70 bg-bb-good px-7 py-3.5 text-white shadow-[0_12px_32px_rgb(21_27_35/0.3)]">
        <svg aria-hidden="true" width={40} height={40} viewBox="0 0 40 40">
          <circle cx={20} cy={20} r={18} fill="#fff" />
          <path
            d="M11.5 20.5l6 6 11-13"
            fill="none"
            stroke="#1e8e4e"
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="font-bb-num text-4xl leading-none font-bold">{t('outcome.success')}</span>
      </div>
    </div>
  );
}

/**
 * The explosion or the success banner, shown for `OUTCOME_MS` from when it mounts; give it a
 * new `key` for each mission end.
 */
export function Outcome({ kind }: { kind: 'boom' | 'success' }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), OUTCOME_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <div
      role="status"
      data-testid="outcome"
      data-kind={kind}
      className="bb-outcome pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      {kind === 'boom' ? <Boom /> : <Success />}
    </div>
  );
}
