// A blueprint card drawn from its data: the full card (marketplace and hand) and the built form
// (the compound). One picture per card type, never one per card.
import { BLUEPRINTS, type BlueprintKind, type CardType } from '@factories/rules';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { recipeSymbols } from '../../lib/recipeSymbols';
import { TYPE_BANNERS } from '../../lib/typeColor';
import { RecipeTokens, type PlacedDie } from './RecipeTokens';
import { Arrow, SymbolIcon, ToolBadge } from './symbols';

const TYPE_STYLES: Record<CardType, { banner: string; tint: string; fill: string; art: string }> = {
  production: {
    banner: TYPE_BANNERS.production,
    tint: 'bg-ff-production-tint',
    fill: 'var(--color-ff-production)',
    art: 'M10 44V24l14-8v8l14-8v8l14-8v8l14-8v8l14-8v28z M74 44V6h8v38z',
  },
  utility: {
    banner: TYPE_BANNERS.utility,
    tint: 'bg-ff-utility-tint',
    fill: 'var(--color-ff-utility)',
    art: 'M14 44V20a12 5 0 0 1 24 0v24z M44 44V28a10 4 0 0 1 20 0v16z M72 44l6-36h6l6 36z',
  },
  training: {
    banner: TYPE_BANNERS.training,
    tint: 'bg-ff-training-tint',
    fill: 'var(--color-ff-training)',
    art: 'M12 44V26h8v-8h60v8h8v18z M30 8h40v7H30z',
  },
  special: {
    banner: TYPE_BANNERS.special,
    tint: 'bg-ff-special-tint',
    fill: 'var(--color-ff-special)',
    art: 'M20 44V30a30 22 0 0 1 60 0v14z M48 7V1h4v6z',
  },
  monument: {
    banner: TYPE_BANNERS.monument,
    tint: 'bg-ff-monument-tint',
    fill: 'var(--color-ff-monument)',
    art: 'M44 44V14l6-10 6 10v30z M32 44v-5h36v5z',
  },
};

/** At rest; can be used (ink ring); picked; dimmed; used this round (built form). */
export type CardState = 'idle' | 'legal' | 'picked' | 'off' | 'used';

const SHADOW = 'shadow-[0_1px_2px_rgba(23,33,46,0.28)]';
const STATE_STYLES: Record<CardState, string> = {
  idle: SHADOW,
  legal: 'shadow-[0_0_0_3px_var(--color-ff-ink),0_6px_14px_rgba(23,33,46,0.3)]',
  picked: 'shadow-[0_0_0_3px_var(--color-ff-ink),0_10px_20px_rgba(23,33,46,0.38)]',
  off: `${SHADOW} opacity-50`,
  used: 'shadow-[inset_0_0_0_1px_#c3cbd4]',
};

export interface BlueprintCardProps {
  kind: BlueprintKind;
  state?: CardState;
  /** The prestige to show instead of the printed one (a built Beacon's). */
  prestige?: number;
}

/** Beacon's prestige depends on the build order: "2+" until the card is built. */
function prestigeText(kind: BlueprintKind, prestige: number | undefined): string {
  const data = BLUEPRINTS[kind];
  return prestige !== undefined ? `${prestige}` : `${data.prestige}${kind === 'beacon' ? '+' : ''}`;
}

/** The full card (10.4 x 14.6). It takes the width of its parent, which must set one. */
export function BlueprintCard({ kind, state = 'idle', prestige }: BlueprintCardProps) {
  const { t } = useTranslation('fantastic-factories');
  const data = BLUEPRINTS[kind];
  const style = TYPE_STYLES[data.type];
  const { inputs, outputs, notes } = recipeSymbols(kind);
  const cost = (['metal', 'energy'] as const).filter((key) => data[key] > 0);
  return (
    <div className="@container w-full font-ff-text text-ff-ink">
      <div
        className={`flex h-[14.6em] w-[10.4em] flex-col overflow-hidden rounded-[0.6em] bg-white text-center text-[length:calc(100cqw/10.4)] ${STATE_STYLES[state]}`}
      >
        <div
          className={`flex h-[3em] flex-none items-center gap-[0.35em] px-[0.35em] ${style.banner}`}
        >
          <ToolBadge
            tool={data.tool}
            label={t('art.tool', { tool: t(`tools.${data.tool}`) })}
            className="size-[2em]"
          />
          <span className="min-w-0 flex-1 text-left font-ff-title">
            <span className="block text-[1.4em] leading-[0.98] font-semibold">
              {t(`cards.${kind}`)}
            </span>
          </span>
        </div>
        <div className={`relative h-[4.4em] flex-none ${style.tint}`}>
          <svg
            viewBox="0 0 100 44"
            preserveAspectRatio="xMidYMax meet"
            className="absolute bottom-0 left-0 h-[3.9em] w-full"
            aria-hidden="true"
          >
            <path d={style.art} fill={style.fill} opacity="0.5" />
          </svg>
          <span className="absolute top-[0.4em] right-[0.4em] inline-flex items-center gap-[0.2em] rounded-[0.4em] bg-ff-ink px-[0.4em] py-[0.2em] text-white">
            <span className="text-[1.3em] leading-none font-bold">
              {prestigeText(kind, prestige)}
            </span>
            <SymbolIcon name="prestige" label={t('art.prestige')} className="size-[1.15em]" />
          </span>
          <span className="absolute bottom-[0.4em] left-[0.4em] flex gap-[0.45em] rounded-[0.4em] bg-white px-[0.45em] py-[0.2em]">
            <span className="sr-only">{t('art.buildCost')}</span>
            {cost.map((key) => (
              <span key={key} className="inline-flex items-center gap-[0.1em]">
                <span className="text-[1.3em] leading-none font-bold">{data[key]}</span>
                <SymbolIcon name={key} label={t(`art.${key}`)} />
              </span>
            ))}
          </span>
        </div>
        {/* Tight: a translated note may take two lines under two rows of symbols. */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[0.25em] px-[0.4em] py-[0.15em]">
          {outputs.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-center gap-[0.3em]">
                <RecipeTokens tokens={inputs} />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-[0.3em]">
                <Arrow label={t('art.gives')} />
                <RecipeTokens tokens={outputs} />
              </div>
            </>
          )}
          {notes.length > 0 && (
            <div className="text-[1.05em] leading-[1.1] font-medium text-ff-muted">
              {notes.map((note, i) => (
                <p key={i}>{t(`art.notes.${note.key}`, note.values ?? {})}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** The built form: the column's width, 9.2em high (92px at the default font size). */
export function BuiltBlueprintCard({
  kind,
  state = 'idle',
  prestige,
  dice,
  made,
  action,
  recipeKind,
  fontSize = 10,
}: BlueprintCardProps & {
  /** The card whose recipe is drawn instead of its own (the one Replicator copies). */
  recipeKind?: BlueprintKind;
  /** The dice lying on the card, in the order of its spaces. */
  dice?: PlacedDie[];
  /** Once used: what it made (the footer). */
  made?: ReactNode;
  /** The footer of a legal card ("Place die" by default). */
  action?: string;
  /** In px; everything on the card scales with it. */
  fontSize?: number;
}) {
  const { t } = useTranslation('fantastic-factories');
  const data = BLUEPRINTS[kind];
  const style = TYPE_STYLES[data.type];
  const { inputs, outputs } = recipeSymbols(recipeKind ?? kind);
  const used = state === 'used';
  const footer = used
    ? (made ?? t('art.used'))
    : state === 'legal'
      ? (action ?? t('art.placeDie'))
      : null;
  return (
    <div
      className={`flex h-[9.2em] w-full flex-col overflow-hidden rounded-[0.6em] font-ff-text text-ff-ink ${used ? 'bg-[#e3e8ed]' : 'bg-white'} ${STATE_STYLES[state]}`}
      style={{ fontSize }}
    >
      <div
        className={`flex h-[2.3em] flex-none items-center justify-between gap-[0.3em] px-[0.6em] font-ff-title font-semibold whitespace-nowrap ${style.banner}`}
      >
        <span className="min-w-0 truncate text-[1.45em]">{t(`cards.${kind}`)}</span>
        <span className="inline-flex flex-none items-center gap-[0.1em] text-[1.35em] font-bold">
          {prestigeText(kind, prestige)}
          <SymbolIcon
            name="prestige"
            label={t('art.prestige')}
            className="size-[0.8em]"
            fill="currentColor"
          />
        </span>
      </div>
      <div className="flex flex-1 flex-wrap content-center items-center justify-center gap-x-[0.3em] gap-y-[0.35em] px-[0.4em] py-[0.2em] text-center">
        {outputs.length > 0 && (
          <>
            <RecipeTokens tokens={inputs} dice={dice} />
            <Arrow label={t('art.gives')} />
            <RecipeTokens tokens={outputs} />
          </>
        )}
        {data.type === 'monument' && (
          <svg viewBox="30 0 40 44" className="h-[4.6em]" aria-hidden="true">
            <path d={style.art} fill={style.fill} opacity="0.6" />
          </svg>
        )}
      </div>
      {footer && (
        <div
          className={`flex h-[1.75em] flex-none items-center justify-center ${used ? 'bg-[#cdd5dd]' : 'bg-ff-ink text-white'}`}
        >
          <span className="inline-flex min-w-0 items-center gap-[0.3em] truncate px-[0.3em] text-[1.1em] font-semibold">
            {footer}
          </span>
        </div>
      )}
    </div>
  );
}
