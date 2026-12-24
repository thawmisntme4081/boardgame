// "Rules": a short summary of a turn, a wrong cut, the end of the mission and the numbers.
import { Button } from '@platform/ui/components/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@platform/ui/components/dialog';
import { useTranslation } from 'react-i18next';

const SECTIONS = ['turn', 'wrong', 'end', 'numbers'] as const;

export function RulesDialog() {
  const { t } = useTranslation('bomb-busters');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9" data-testid="rules-button">
          {t('rules.button')}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto sm:max-w-xl"
        aria-describedby={undefined}
      >
        <DialogTitle>{t('rules.title')}</DialogTitle>
        {SECTIONS.map((section) => (
          <section key={section} className="flex flex-col gap-1">
            <h3 className="text-lg leading-tight font-semibold">{t(`rules.${section}.title`)}</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {(t(`rules.${section}.items`, { returnObjects: true }) as string[]).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
