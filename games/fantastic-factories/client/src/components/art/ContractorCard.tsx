// A contractor card drawn from its data: one worker-in-a-hard-hat picture for all. The tool
// token needed to hire it belongs to the marketplace space, not to the card.
import { CONTRACTORS, type ContractorKind } from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { SymbolIcon } from './symbols';

const SHADOW = 'shadow-[0_1px_2px_rgba(23,33,46,0.28)]';
const STATE_STYLES = {
  idle: SHADOW,
  picked: 'shadow-[0_0_0_3px_var(--color-ff-ink),0_10px_20px_rgba(23,33,46,0.38)]',
  off: `${SHADOW} opacity-50`,
};

/** The full card (10.4 x 14.6). It takes the width of its parent, which must set one. */
export function ContractorCard({
  kind,
  state = 'idle',
}: {
  kind: ContractorKind;
  state?: keyof typeof STATE_STYLES;
}) {
  const { t } = useTranslation('fantastic-factories');
  const { energy } = CONTRACTORS[kind];
  return (
    <div className="@container w-full font-ff-text text-ff-ink">
      <div
        className={`flex h-[14.6em] w-[10.4em] flex-col overflow-hidden rounded-[0.6em] bg-white text-center text-[length:calc(100cqw/10.4)] ${STATE_STYLES[state]}`}
      >
        <div className="flex h-[3em] flex-none items-center justify-between gap-[0.3em] bg-ff-ink px-[0.55em] text-white">
          <span className="font-ff-title">
            <span className="block text-[1.5em] leading-none font-semibold">
              {t(`contractors.${kind}`)}
            </span>
          </span>
          {energy > 0 && (
            <span className="inline-flex items-center rounded-[0.4em] bg-white px-[0.35em] py-[0.15em] text-ff-ink">
              <span className="text-[1.25em] leading-none font-bold">{energy}</span>
              <SymbolIcon name="energy" label={t('art.energyToPay')} className="size-[1.35em]" />
            </span>
          )}
        </div>
        <div className="h-[4.8em] flex-none bg-[#dbe1e8]">
          <svg viewBox="0 0 100 48" className="size-full" aria-hidden="true">
            <path d="M30 48c0-9 8-13 20-13s20 4 20 13z" fill="#566273" />
            <circle cx="50" cy="25" r="11" fill="#8a96a3" />
            <path d="M36 22a14 14 0 0 1 28 0h3v4H33v-4z" fill="#f2b705" />
            <path d="M48 7h4v12h-4z" fill="#c99600" />
          </svg>
        </div>
        <div className="flex flex-1 items-center justify-center px-[0.6em] py-[0.3em]">
          <span className="text-[1.12em] leading-[1.22] font-medium">
            {t(`contractorText.${kind}`)}
          </span>
        </div>
      </div>
    </div>
  );
}
