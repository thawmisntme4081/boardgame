// The layout of the site's pages (the picker, a game's lobby, History, a room before its board):
// the header, then the page. A seated player's board fills the window and draws its own header
// (`GameHeader`). The page stays in the same place in both cases, so moving between them never
// starts it over.
import { Outlet } from '@tanstack/react-router';
import { useBoardGame } from '../boardShown';
import { SiteHeader } from './Shell';

export function SiteLayout() {
  const onSitePage = useBoardGame() === null;
  return (
    <div className={onSitePage ? 'flex min-h-dvh flex-col bg-muted/40' : 'contents'}>
      {onSitePage && <SiteHeader account />}
      <Outlet />
    </div>
  );
}
