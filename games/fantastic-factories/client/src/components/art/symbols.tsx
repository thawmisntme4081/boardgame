// The game's symbols in SVG: resources, prestige, blueprint, contractor, the four tools, the
// empty die space with its condition and the recipe arrow. Die faces are in `Die.tsx`. An icon
// with a `label` is announced by screen readers; without one it is decorative.
import type { Tool } from '@factories/rules';

export type SymbolName = 'metal' | 'energy' | 'goods' | 'blueprint' | 'prestige' | 'contractor';

const SYMBOLS: Record<SymbolName, { d: string; fill: string }> = {
  metal: {
    d: 'M12 2l8.7 5v10L12 22l-8.7-5V7z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    fill: 'var(--color-ff-metal)',
  },
  energy: { d: 'M13.5 2L4.5 13.5h6L9 22l10.5-12.5h-6.8z', fill: 'var(--color-ff-energy)' },
  goods: {
    d: 'M12 2.5L21 7 12 11.5 3 7z M2.8 8.6l8.4 4.2v9L2.8 17.5z M21.2 8.6l-8.4 4.2v9l8.4-4.3z',
    fill: 'var(--color-ff-goods)',
  },
  blueprint: {
    d: 'M5 2h14v20H5z M8 6v2h8V6z M8 11v2h8v-2z M8 16v2h5v-2z',
    fill: 'var(--color-ff-blueprint)',
  },
  prestige: {
    d: 'M12 2l3 6.6 7 .8-5.2 4.8 1.4 7L12 17.7 5.8 21.2l1.4-7L2 9.4l7-.8z',
    fill: 'var(--color-ff-prestige)',
  },
  // A head under a hard hat.
  contractor: {
    d: 'M4 13a8 8 0 0 1 6-7.7V3h4v2.3A8 8 0 0 1 20 13h2v2.5H2V13z M7 17h10a5 5 0 0 1-10 0z',
    fill: 'var(--color-ff-ink)',
  },
};

const a11y = (label: string | undefined) =>
  label ? ({ role: 'img', 'aria-label': label } as const) : ({ 'aria-hidden': true } as const);

export function SymbolIcon({
  name,
  label,
  className = 'size-[1.4em]',
  fill,
}: {
  name: SymbolName;
  label?: string;
  className?: string;
  /** Overrides the symbol's color (`currentColor` on a colored banner). */
  fill?: string;
}) {
  const symbol = SYMBOLS[name];
  return (
    <svg viewBox="0 0 24 24" className={`flex-none ${className}`} {...a11y(label)}>
      <path d={symbol.d} fill={fill ?? symbol.fill} fillRule="evenodd" />
    </svg>
  );
}

const TOOL_PATHS: Record<Tool, string> = {
  // Hammer, wrench, gear, shovel.
  blue: 'M4 5h11l4 3.5-4 2.5H4z M8.5 11h3v10h-3z',
  green:
    'M20.5 6.5a5 5 0 0 1-6.7 5.6L7 19a2.4 2.4 0 0 1-3.4-3.4l6.9-6.8A5 5 0 0 1 17 3.2L14 6.2l.6 2.9 2.9.6z',
  orange:
    'M10.5 2h3l.5 2.6 1.9.8 2.2-1.5 2.1 2.1-1.5 2.2.8 1.9 2.5.4v3l-2.5.5-.8 1.9 1.5 2.2-2.1 2.1-2.2-1.5-1.9.8-.5 2.5h-3l-.5-2.5-1.9-.8-2.2 1.5-2.1-2.1 1.5-2.2-.8-1.9L2 13.5v-3l2.6-.4.8-1.9-1.5-2.2L6 3.9l2.2 1.5 1.9-.8z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  pink: 'M8 2h8v2.5h-2.7V12H17v4.5c0 3-2.5 4.8-5 5.5-2.5-.7-5-2.5-5-5.5V12h3.7V4.5H8z',
};

const TOOL_FILL: Record<Tool, string> = {
  blue: 'var(--color-ff-tool-blue)',
  green: 'var(--color-ff-tool-green)',
  orange: 'var(--color-ff-tool-orange)',
  pink: 'var(--color-ff-tool-pink)',
};

/** A tool: its white icon on a hexagon of its color. */
export function ToolBadge({
  tool,
  label,
  className = 'size-8',
}: {
  tool: Tool;
  label?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" className={`flex-none ${className}`} {...a11y(label)}>
      <path
        d="M16 1l13.5 7.7v14.6L16 31 2.5 23.3V8.7z"
        fill={TOOL_FILL[tool]}
        stroke="#fff"
        strokeWidth="1.6"
      />
      <path
        d={TOOL_PATHS[tool]}
        fill="#fff"
        fillRule="evenodd"
        transform="translate(7.6 7.6) scale(.7)"
      />
    </svg>
  );
}

/** An empty die space: a dashed square with its condition ("X", "X+1", "4", "1-3", "?"). */
export function DieSpace({ condition, label }: { condition: string; label?: string }) {
  return (
    <span
      className="box-border inline-flex size-[2.1em] flex-none items-center justify-center rounded-[0.45em] border-[0.14em] border-dashed border-ff-line bg-white text-ff-ink"
      {...(label && { role: 'img', 'aria-label': label })}
    >
      <span className={`font-bold ${condition.length > 1 ? 'text-[1em]' : 'text-[1.4em]'}`}>
        {condition}
      </span>
    </span>
  );
}

/** The arrow between a recipe's inputs and its outputs. */
export function Arrow({ label }: { label?: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.5em] flex-none" {...a11y(label)}>
      <path d="M3 10h10V5l8 7-8 7v-5H3z" fill="var(--color-ff-ink)" />
    </svg>
  );
}
