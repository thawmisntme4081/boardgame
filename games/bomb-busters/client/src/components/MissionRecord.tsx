// The Mission record on the account's history page: wins and losses per mission, as the table on
// the back of the box, and the missions played, newest first. Signed in it shows the account's
// record (from the server), else this device's.
import { MISSION_IDS, missionOf } from '@bomb-busters/rules';
import { currentLanguage } from '@platform/ui/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@platform/ui/components/tabs';
import { cn } from '@platform/ui/utils';
import { Check } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { t as text } from '../i18n';
import { missionStats, type MissionRecord, type WinLoss } from '../lib/record';
import { missionName, missionTitle } from '../lib/text';
import { useBombBusters } from '../store';

/** The missions a player may pick: the printed ones, in recommended order. */
const MISSIONS = MISSION_IDS.map(missionOf).filter((m) => !m.development && m.card);

/** A count cell: green with a win, orange with only losses, empty when never played. */
function CountCell({ kind, score }: { kind: keyof WinLoss; score?: WinLoss }) {
  const played = score && score.won + score.lost > 0 ? score : null;
  return (
    <td
      className={cn(
        'px-2 py-1.5 text-center tabular-nums',
        played &&
          (played.won > 0
            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
            : 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200'),
      )}
      data-kind={kind}
    >
      {played ? played[kind] : ''}
    </td>
  );
}

/** One row per printed mission: its number, title, and the player's wins and losses. */
function RecordTable({ records }: { records: readonly MissionRecord[] }) {
  const { t } = useTranslation('bomb-busters');
  const stats = missionStats(records);
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table data-testid="mission-record-table" className="w-full border-collapse text-sm">
        <thead className="bg-card text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-2 py-2 text-left font-medium">
              {t('record.number')}
            </th>
            <th scope="col" className="px-2 py-2 text-left font-medium">
              {t('lobby.mission')}
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              {t('record.wins')}
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              {t('record.losses')}
            </th>
          </tr>
        </thead>
        <tbody>
          {MISSIONS.map((m) => {
            const score = stats[m.id];
            return (
              <tr key={m.id} data-mission={m.id} className="border-t">
                <td className="px-2 py-1.5 font-semibold tabular-nums">{m.number}</td>
                <td className="px-2 py-1.5">
                  <span className="flex items-center gap-1.5">
                    {missionTitle(m.id)}
                    {!!score?.won && (
                      <Check aria-label={t('record.wonMark')} className="size-4 text-emerald-600" />
                    )}
                  </span>
                </td>
                <CountCell kind="won" score={score} />
                <CountCell kind="lost" score={score} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Who played and who was Captain, in words. */
function crewLine(record: MissionRecord): string {
  const parts = [text('record.players', { count: record.players })];
  if (record.others.length > 0) {
    parts.push(text('record.with', { names: record.others.join(', ') }));
  }
  if (record.captain === null) parts.push(text('record.youCaptain'));
  else if (record.captain) parts.push(text('record.captain', { name: record.captain }));
  return parts.join(' · ');
}

/** The missions played, newest first. */
function RecordList({ records }: { records: readonly MissionRecord[] }) {
  const { t } = useTranslation('bomb-busters');
  if (records.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t('record.empty')}</p>;
  }
  const date = new Intl.DateTimeFormat(currentLanguage(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <ol data-testid="mission-record-list" className="divide-y rounded-lg border">
      {records.map((record) => {
        const won = record.result === 'won';
        return (
          <li
            key={`${record.at}-${record.mission}-${record.seat}`}
            className="flex flex-col gap-0.5 px-3 py-2 text-sm"
          >
            <span className="flex items-center gap-2">
              <span className="font-medium">{missionName(record.mission)}</span>
              <span
                className={cn(
                  'ml-auto rounded-full px-2 py-0.5 text-xs font-semibold text-white',
                  won ? 'bg-emerald-600' : 'bg-destructive',
                )}
              >
                {t(won ? 'end.won' : 'end.lost')}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">
              {date.format(record.at)} · {crewLine(record)}
            </span>
            {!won && (
              <span className="text-xs text-destructive">
                {record.detail === 'cut-four'
                  ? t('end.cutFourWrong')
                  : record.detail === 'cut-reds'
                    ? t('end.cutRedsWrong')
                    : t(`end.reason.${record.reason}`)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The Mission record section of `/history`. */
export function MissionRecordHistory() {
  const { t } = useTranslation('bomb-busters');
  const records = useBombBusters((s) => s.records);
  const syncRecords = useBombBusters((s) => s.syncRecords);
  useEffect(() => void syncRecords(), [syncRecords]);
  return (
    <Tabs defaultValue="missions" data-testid="mission-record">
      <TabsList className="w-full">
        <TabsTrigger value="missions" className="h-9">
          {t('record.title')}
        </TabsTrigger>
        <TabsTrigger value="games" className="h-9">
          {t('record.tabGames')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="missions">
        <RecordTable records={records} />
      </TabsContent>
      <TabsContent value="games">
        <RecordList records={records} />
      </TabsContent>
    </Tabs>
  );
}
