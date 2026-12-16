// The Headquarters as a cutaway factory: Research and Generate above ground, Mine below. A room
// that takes the picked die (`canActInView`) lights up and its next space shows the gain.
import {
  canActInView,
  FLOOR_SLOTS,
  FLOOR_VALUES,
  floorDice,
  floorGain,
  FLOORS,
  floorWorkers,
  type Floor,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import { pickedDie } from '../lib/picks';
import { useFactories } from '../store';
import { Die } from './art/Die';
import { FactoryScene, RoomArt } from './art/FactoryArt';
import { SymbolIcon, type SymbolName } from './art/symbols';

const ROOMS: Record<
  Floor,
  { top: string; dim: string; lit: string; gain: SymbolName; values: boolean }
> = {
  research: {
    top: 'top-[45px]',
    dim: 'bg-[#1c3a60] text-white',
    lit: 'bg-[#2768bb] text-white',
    gain: 'blueprint',
    values: false,
  },
  generate: {
    top: 'top-[124px]',
    dim: 'bg-[#5f4a10] text-white',
    lit: 'bg-[#f2b705] text-ff-ink',
    gain: 'energy',
    values: true,
  },
  mine: {
    top: 'top-[211px]',
    dim: 'bg-[#4a2c1e] text-white',
    lit: 'bg-[#a84f1f] text-white',
    gain: 'metal',
    values: true,
  },
};

const SPACE = 'box-border size-[54px] rounded-[12px]';

function Room({ view, you, floor }: { view: TableView; you: SeatId; floor: Floor }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  const workers = floorDice(player, floor);
  const dice = floorWorkers(player, floor);
  const room = ROOMS[floor];
  const picked = pickedDie(view, you, choices);
  const value = picked === null ? null : (player.dice[picked]?.value ?? null);
  const lit = picked !== null && canActInView(view, you, { type: 'place-hq', die: picked, floor });
  const { total, bonus } = floorGain(floor, workers);
  const next =
    lit && value !== null ? floorGain(floor, [...workers, value]).total - total : undefined;
  return (
    <div
      className={`absolute left-4.5 h-19 w-131 overflow-hidden transition-colors ${room.top} ${lit ? room.lit : room.dim}`}
    >
      <RoomArt floor={floor} lit={lit} busy={workers.length > 0} />
      <div className="absolute top-0 left-3.5 flex h-full flex-col justify-center gap-1.5">
        <h3 className="font-ff-title text-[25px] leading-none font-bold">{t(`places.${floor}`)}</h3>
        {room.values ? (
          <span className="flex gap-1">
            {FLOOR_VALUES[floor].map((face) => (
              <Die key={face} value={face} color="white" size={20} />
            ))}
          </span>
        ) : (
          <span className="text-[15px] leading-none font-semibold">{t('hq.anyDie')}</span>
        )}
      </div>
      <ul className="absolute top-2.75 left-36 flex gap-3">
        {Array.from({ length: FLOOR_SLOTS }, (_, i) => {
          const worker = dice[i];
          return (
            <li key={i} className={SPACE}>
              {worker ? (
                <Die
                  value={worker.value}
                  color={dieColor(you, worker.extra, !!view.machine)}
                  size={54}
                />
              ) : next !== undefined && i === workers.length ? (
                <button
                  type="button"
                  className={`${SPACE} cursor-pointer border-[3px] border-ff-ink bg-white text-[21px] leading-none font-bold text-ff-ink disabled:cursor-default`}
                  disabled={busy}
                  aria-label={`${t(`places.${floor}`)}: ${t('hq.place', { n: (picked as number) + 1, value })}`}
                  onClick={() => void send({ type: 'place-hq', die: picked as number, floor })}
                >
                  +{next}
                </button>
              ) : (
                <div className={`${SPACE} border-2 border-dashed border-white/50 bg-black/25`} />
              )}
            </li>
          );
        })}
      </ul>
      <div className="absolute top-2.75 right-2.5 flex h-13.5 w-21 flex-col items-center justify-center gap-0.5 rounded-lg bg-white text-ff-ink">
        <span className="inline-flex items-center gap-1 text-[23px] leading-none font-bold">
          {total}
          <SymbolIcon name={room.gain} label={t(`art.${room.gain}`)} className="size-5.5" />
        </span>
        {bonus > 0 && (
          <span className="text-[13px] leading-none font-bold text-ff-die-red-edge">
            {t('hq.match', { count: bonus })}
          </span>
        )}
      </div>
    </div>
  );
}

export function Headquarters({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <section
      aria-label={t('hq.title')}
      className="max-[1439px]:zoom-[0.86] relative h-72.5 w-140 flex-none overflow-hidden rounded-[10px] font-ff-text"
    >
      <FactoryScene />
      <h2 className="absolute top-1.75 left-83.5 flex h-8 w-49 items-center justify-center font-ff-title text-[22px] leading-none font-bold text-[#f2b705]">
        {t('hq.banner')}
      </h2>
      {FLOORS.map((floor) => (
        <Room key={floor} view={view} you={you} floor={floor} />
      ))}
    </section>
  );
}
