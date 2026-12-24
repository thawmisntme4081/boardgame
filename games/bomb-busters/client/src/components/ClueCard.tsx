// Mission 25's clue cards: a fact as text, a hand holding up fingers, or dice whose pips add up to
// the value. The drawing is the clue; its label never gives the number.
import { clueById } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { fingersFor } from '../lib/fingers';
import { clueText } from '../lib/text';

/** Where each pip sits on a die face, in a 3 x 3 grid (0-2). */
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};

/** The faces of the dice that add up to `value`: one die up to 6, two above. */
const diceFor = (value: number): number[] =>
  value <= 6 ? [value] : [Math.ceil(value / 2), Math.floor(value / 2)];

function Die({ face, x }: { face: number; x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="5"
        fill="#fff"
        stroke="#35404c"
        strokeWidth="2"
      />
      {PIPS[face]!.map(([col, row]) => (
        <circle
          key={`${col}${row}`}
          cx={7.5 + col * 6.5}
          cy={7.5 + row * 6.5}
          r="2.6"
          fill="#35404c"
        />
      ))}
    </g>
  );
}

function Dice({ value }: { value: number }) {
  const faces = diceFor(value);
  return (
    <svg viewBox={`0 0 ${faces.length * 30} 28`} className="h-7" aria-hidden="true">
      {faces.map((face, i) => (
        <Die key={i} face={face} x={i * 30} />
      ))}
    </svg>
  );
}

function Fingers({ value }: { value: number }) {
  return (
    <span aria-hidden="true" className="text-[22px] leading-7 whitespace-nowrap">
      {fingersFor(value)}
    </span>
  );
}

/** One clue card: its drawing or its sentence, labeled without the number. */
export function ClueCard({ id }: { id: string }) {
  const { t } = useTranslation('bomb-busters');
  const clue = clueById(id);
  if (!clue) return null;
  const label = clueText(id);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid="clue-card"
      className="inline-flex min-h-7 items-center justify-center rounded-md border-[1.5px] border-bb-ink/25 bg-white px-1.5 py-0.5 text-[12px] leading-tight font-medium text-bb-ink"
    >
      {clue.kind === 'fingers' ? (
        <Fingers value={clue.value} />
      ) : clue.kind === 'dice' ? (
        <Dice value={clue.value} />
      ) : (
        t(`clues.${id}` as 'clues.fingers')
      )}
    </span>
  );
}

/** A clue card as a button: the silent way to name its value. */
export function ClueButton({
  id,
  picked,
  enabled,
  onPick,
  testId = `clue-${id}`,
}: {
  id: string;
  picked: boolean;
  enabled: boolean;
  onPick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={clueText(id)}
      aria-pressed={picked}
      disabled={!enabled}
      onClick={onPick}
      className={`rounded-md border-2 disabled:cursor-default disabled:opacity-35 ${
        picked ? 'border-bb-pointed bg-[#fff1eb]' : 'border-transparent'
      } ${enabled ? 'cursor-pointer hover:brightness-95' : ''}`}
    >
      <ClueCard id={id} />
    </button>
  );
}
