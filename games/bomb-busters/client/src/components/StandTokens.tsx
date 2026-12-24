// The Info tokens that lie beside a tile stand, not in front of a wire (missions 22, 27, 39 and 41): a
// setup token reads "none of these in hand" (dashed, the number struck out), a token received
// during play reads "received" (solid, with a dot). Public.
import type { StandToken } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { BESIDE_WIDTH } from '../lib/beside';
import { valueLabel } from '../lib/text';

/** One column of tokens beside a stand. */
export function StandTokens({ tokens }: { tokens: readonly StandToken[] }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <div
      data-testid="stand-tokens"
      className="flex shrink-0 flex-col items-center gap-1 self-start"
      style={{ width: BESIDE_WIDTH - 6 }}
    >
      {tokens.map((token, i) => {
        const yellow = token.value === 'yellow';
        const missing = token.kind === 'missing';
        const label = t(missing ? 'tiles.besideMissing' : 'tiles.besideReceived', {
          value: valueLabel(token.value),
        });
        return (
          <div
            key={i}
            role="img"
            aria-label={label}
            title={label}
            data-kind={token.kind}
            className={`relative flex h-5.5 w-7 items-center justify-center rounded-[3px] font-bb-num text-[13px] leading-none font-bold ${
              missing ? 'border-[1.5px] border-dashed' : 'border-2'
            } ${
              yellow
                ? 'border-[#c49300] bg-bb-wire-yellow'
                : missing
                  ? 'border-[#98a3ae] bg-white text-bb-muted'
                  : 'border-bb-wire-blue bg-bb-info-gray text-bb-ink'
            }`}
          >
            <span className={missing ? 'line-through decoration-2' : ''}>
              {yellow ? '' : token.value}
            </span>
            {yellow && missing && (
              <span aria-hidden="true" className="absolute h-0.5 w-5 -rotate-12 bg-bb-ink/70" />
            )}
            {!missing && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 size-2 rounded-full bg-bb-wire-blue"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
