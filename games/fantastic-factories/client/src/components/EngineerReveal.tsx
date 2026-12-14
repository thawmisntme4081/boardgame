// Engineer's reveal, shown to every player: the blueprints in the order revealed (those that
// could not be built dimmed), the one built for free and what the build triggered. It opens
// once per hire; after "Close" (or Escape) it stays closed.
import { kindOf, type EngineerReveal, type TableView, type Triggered } from '@factories/rules';
import { Dialog, DialogContent, DialogTitle } from '@platform/ui/components/dialog';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { useFactories } from '../store';
import { BlueprintCard } from './art/BlueprintCard';

const TAG = 'rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap';

export function EngineerBox({
  view,
  presence,
  engineer,
}: {
  view: TableView;
  presence: SeatPresence | null;
  engineer: EngineerReveal;
}) {
  const { t } = useTranslation('fantastic-factories');
  const closed = useFactories((s) => s.engineerClosed);
  const close = useFactories((s) => s.closeEngineer);
  const { seat, revealed, built, triggers } = engineer;
  const hire = JSON.stringify([view.round, seat, revealed]);
  const mine = seat === view.you;
  const name = seatName(presence, seat);
  const gave = ({ card, made }: Triggered) => {
    const gain = (['metal', 'energy'] as const)
      .flatMap((key) => (made[key] ? [t(`work.gain.${key}`, { count: made[key] })] : []))
      .join(', ');
    const values = { card: t(`cards.${kindOf(card)}`), name, gain };
    return t(mine ? 'engineer.gaveYou' : 'engineer.gave', values);
  };
  const notes = [...(built ? [] : [t('engineer.nothingBuilt')]), ...triggers.map(gave)];
  return (
    <Dialog open={closed !== hire} onOpenChange={(open) => !open && close(hire)}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto font-ff-text text-ff-ink sm:max-w-xl"
        showCloseButton={false}
        aria-describedby={undefined}
        // A click meant for the board must not dismiss the box unread.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle>{mine ? t('engineer.titleYou') : t('engineer.title', { name })}</DialogTitle>
        {revealed.length > 0 && (
          <ul aria-label={t('engineer.revealed')} className="flex flex-wrap gap-3.5 p-1">
            {revealed.map((card) => (
              <li key={card} className="flex w-23 flex-col items-center gap-1.5">
                <BlueprintCard kind={kindOf(card)} state={card === built ? 'picked' : 'off'} />
                <span
                  className={`${TAG} ${card === built ? 'bg-[#f2b705]' : 'bg-[#e4e7ea] text-ff-muted'}`}
                >
                  {t(card === built ? 'engineer.built' : 'engineer.alreadyBuilt')}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2.5 rounded-lg bg-[#eef2f5] py-2 pr-2 pl-3">
          <div className="min-w-0 flex-1 text-[15px] leading-tight">
            {notes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </div>
          <button
            type="button"
            className="h-9.5 cursor-pointer rounded-lg bg-ff-ink px-4.5 text-[15px] font-bold text-white"
            onClick={() => close(hire)}
          >
            {t('engineer.close')}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
