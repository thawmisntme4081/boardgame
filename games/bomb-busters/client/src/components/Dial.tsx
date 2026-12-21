// The detonator dial, drawn from the view's `dial` index: a ring of six sections clockwise from
// the top (5, 4, 3, 2, an empty section, the skull), pale yellow to orange-red, the skull dark.
// The needle's section is outlined; the needle is its own rotating group (not baked into the
// paths): when it `moves`, it turns forward to the new section (a CSS transition, only without
// reduced motion) and that section flashes once; otherwise (first draw, a new mission) it sets.
import { DIAL_SECTIONS, SKULL, type DialSection } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';

const INK = '#151b23';
const FILL: Record<DialSection, string> = {
  '5': '#fdf0c8',
  '4': '#fbd889',
  '3': '#f7bc57',
  '2': '#ef8e43',
  empty: '#e3542f',
  skull: '#212a36',
};

const SIZE = 140;
const C = SIZE / 2;
const OUTER = 58;
const INNER = 30;
const STEP = 360 / DIAL_SECTIONS.length;

/** A point at `radius` from the center, `angle` degrees clockwise from the top. */
function at(radius: number, angle: number): [number, number] {
  const rad = (angle * Math.PI) / 180;
  return [C + radius * Math.sin(rad), C - radius * Math.cos(rad)];
}

/** A ring section between two radii and two angles (clockwise). */
function sectionPath(outer: number, inner: number, from: number, to: number): string {
  const [x1, y1] = at(outer, from);
  const [x2, y2] = at(outer, to);
  const [x3, y3] = at(inner, to);
  const [x4, y4] = at(inner, from);
  return `M${x1} ${y1}A${outer} ${outer} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${inner} ${inner} 0 0 0 ${x4} ${y4}Z`;
}

function Skull({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden>
      <circle cy={-1.5} r={6.5} fill="#fff" />
      <rect x={-4} y={2.5} width={8} height={5} rx={1.2} fill="#fff" />
      <circle cx={-2.5} cy={-1.2} r={1.8} fill={FILL.skull} />
      <circle cx={2.5} cy={-1.2} r={1.8} fill={FILL.skull} />
      <path d="M-1.4 5.2v2.3M1.4 5.2v2.3" stroke={FILL.skull} strokeWidth={0.9} />
    </g>
  );
}

function Label({ section, x, y }: { section: DialSection; x: number; y: number }) {
  if (section === 'skull') return <Skull x={x} y={y} />;
  if (section === 'empty') {
    return <circle cx={x} cy={y} r={4} fill="none" stroke="#fff" strokeWidth={2} aria-hidden />;
  }
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={INK}
      fontSize={16}
      fontWeight={700}
      className="font-bb-num"
      aria-hidden
    >
      {section}
    </text>
  );
}

export function Dial({
  dial,
  size = SIZE,
  caption = true,
  moved = false,
  flash = null,
}: {
  /** The needle's section, an index into `DIAL_SECTIONS` (`view.dial`). */
  dial: number;
  /** The drawing's width and height in pixels. */
  size?: number;
  /** Show the line under the dial ("Needle on 3. 3 more mistakes and it reaches the skull."). */
  caption?: boolean;
  /** The needle just moved forward: it turns to its section instead of jumping there. */
  moved?: boolean;
  /** Restarts the flash of the needle's section on each new value (`null`: no flash). */
  flash?: number | null;
}) {
  const { t } = useTranslation('bomb-busters');
  const current = Math.min(Math.max(dial, 0), SKULL);
  const section = DIAL_SECTIONS[current] as DialSection;
  const left = SKULL - current;
  const where = t(`dial.section.${section}`);
  const label = left > 0 ? t('dial.label', { section: where, count: left }) : t('dial.labelSkull');
  const sections = DIAL_SECTIONS.map((name, i) => ({
    name,
    i,
    from: i * STEP,
    to: (i + 1) * STEP,
  }));
  const needle = current * STEP + STEP / 2;
  return (
    <figure
      className="flex flex-col items-center gap-2"
      data-testid="dial-drawing"
      data-section={section}
    >
      <svg
        role="img"
        aria-label={label}
        width={size}
        height={size}
        viewBox={`-6 -6 ${SIZE + 12} ${SIZE + 12}`}
      >
        {sections.map(({ name, i, from, to }) =>
          i === current ? null : (
            <path
              key={name}
              d={sectionPath(OUTER, INNER, from, to)}
              fill={FILL[name]}
              stroke="#fff"
              strokeWidth={2}
            />
          ),
        )}
        {/* The needle's section, a little larger with a dark outline, drawn over the others. */}
        <path
          d={sectionPath(OUTER + 4, INNER - 1, current * STEP, (current + 1) * STEP)}
          fill={FILL[section]}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {flash !== null && (
          <path
            key={flash}
            aria-hidden
            className="bb-dial-flash"
            d={sectionPath(OUTER + 4, INNER - 1, current * STEP, (current + 1) * STEP)}
            fill="#fff"
            pointerEvents="none"
          />
        )}
        {sections.map(({ name, from }) => {
          const [x, y] = at((OUTER + INNER) / 2, from + STEP / 2);
          return <Label key={name} section={name} x={x} y={y} />;
        })}
        <g
          data-testid="dial-needle"
          className="bb-needle"
          data-moving={moved || undefined}
          style={{ transform: `rotate(${needle}deg)`, transformOrigin: `${C}px ${C}px` }}
        >
          <line
            x1={C}
            y1={C}
            x2={C}
            y2={C - (OUTER + INNER) / 2 + 4}
            stroke={INK}
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
        <circle cx={C} cy={C} r={5} fill="#fff" stroke={INK} strokeWidth={3} />
      </svg>
      {caption && (
        <figcaption className="max-w-[16rem] text-center text-xs text-bb-muted">
          {left > 0 ? t('dial.caption', { section: where, count: left }) : t('dial.captionSkull')}
        </figcaption>
      )}
    </figure>
  );
}
