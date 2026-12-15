// The one bar above every game's board: what the game says about the match, then the language
// and leaving the table. Each game passes its own texts and pieces; the look is shared.
import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './components/dialog';
import { LanguageSwitch } from './LanguageSwitch';
import { cn } from './utils';

/** The leave button and its confirmation, in the game's own words. */
export interface LeaveTexts {
  /** The icon button's name. */
  button: string;
  title: string;
  body: string;
  stay: string;
  /** The dialog's confirm button; `button` when left out. */
  confirm?: string;
  onLeave(): void;
}

function LeaveButton({ button, title, body, stay, confirm, onLeave }: LeaveTexts) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 hover:bg-danger hover:text-white"
          aria-label={button}
        >
          <LogOut />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <DialogClose asChild>
            <Button variant="outline" className="h-11">
              {stay}
            </Button>
          </DialogClose>
          <Button variant="destructive" className="h-11" onClick={onLeave}>
            {confirm ?? button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GameHeader({
  info,
  status,
  actions,
  leave,
  banner,
  contentClassName,
}: {
  /** Left: the match (game, round...). */
  info: ReactNode;
  /** Whose turn it is and the like; on a phone it takes a row of its own. */
  status?: ReactNode;
  /** The game's own buttons (its rules), left of the language. */
  actions?: ReactNode;
  leave: LeaveTexts;
  /** A warning over the bar (the connection). */
  banner?: ReactNode;
  /** To widen the content where the board is wider than 72rem. */
  contentClassName?: string;
}) {
  return (
    <header className="shrink-0 border-b bg-background px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 text-foreground">
      <div className={cn('mx-auto flex w-full max-w-6xl flex-col gap-1', contentClassName)}>
        {banner}
        <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex min-w-0 items-center gap-3">{info}</div>
          <div className="order-last flex w-full min-w-0 flex-wrap items-center justify-end gap-2 tablet:order-none tablet:w-auto tablet:flex-1">
            {status}
          </div>
          <div className="ml-auto flex items-center gap-1">
            {actions}
            <LanguageSwitch />
            <LeaveButton {...leave} />
          </div>
        </div>
      </div>
    </header>
  );
}
