import * as React from 'react';
import { NavLink, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Folder, FileQuestion, Gamepad2, Activity as ActivityIcon, Settings as SettingsIcon, Menu, Sun, Moon, User, BarChart3, LifeBuoy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Libraries } from '../pages/Libraries';
import { Unmatched } from '../pages/Unmatched';
import { Games } from '../pages/Games';
import { GameAdd } from '../pages/GameAdd';
import { GameDetails } from '../pages/GameDetails';
import { GamesDuplicates } from '../pages/GamesDuplicates';
import { Activity } from '../pages/Activity';
import { Missing } from '../pages/Missing';
import { SystemActivity } from '../pages/SystemActivity';
import { Settings } from '../pages/Settings';
import { SettingsExporters } from '../pages/SettingsExporters';
import { SettingsProviders } from '../pages/SettingsProviders';
import { SettingsPlatforms } from '../pages/SettingsPlatforms';
import { SettingsPlatform } from '../pages/SettingsPlatform';
import { SettingsIndexers } from '../pages/SettingsIndexers';
import { Insights } from '../pages/Insights';
import { Support } from '../pages/Support';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '../components/ui/dropdown-menu';
import { useTheme } from 'next-themes';
import { cn } from '../lib/utils';
import { CommandPalette, CommandProvider } from '../components/command-palette';
import { HelpModal } from '../components/help-modal';
import { LanguageSwitcher } from '../components/language-switcher';
import { OfflineBanner } from '../components/offline-banner';

export function Layout() {
  const { theme, setTheme } = useTheme();
  const { t } = useTranslation(['common', 'nav']);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const navigate = useNavigate();

  React.useEffect(() => {
    let gPressed = false;
    let timeout: number | undefined;
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (e.key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (gPressed) {
          navigate('/games');
          gPressed = false;
        } else {
          gPressed = true;
          timeout = window.setTimeout(() => (gPressed = false), 1000);
        }
        return;
      }
      if (gPressed) {
        if (e.key === 'l') navigate('/libraries');
        else if (e.key === 'u') navigate('/unmatched');
        gPressed = false;
        if (timeout) window.clearTimeout(timeout);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [navigate]);

  const staticCommands = React.useMemo(
    () => [
      { id: 'nav-libraries', label: t('goTo', { ns: 'common', place: t('libraries', { ns: 'nav' }) }), action: () => navigate('/libraries') },
      { id: 'nav-unmatched', label: t('goTo', { ns: 'common', place: t('unmatched', { ns: 'nav' }) }), action: () => navigate('/unmatched') },
      { id: 'nav-games', label: t('goTo', { ns: 'common', place: t('games', { ns: 'nav' }) }), action: () => navigate('/games') },
    ],
    [navigate, t],
  );

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  const navItems = [
    { to: '/libraries', label: t('libraries', { ns: 'nav' }), icon: Folder },
    { to: '/unmatched', label: t('unmatched', { ns: 'nav' }), icon: FileQuestion },
    { to: '/games', label: t('games', { ns: 'nav' }), icon: Gamepad2 },
    { to: '/insights', label: t('insights', { ns: 'nav' }), icon: BarChart3 },
    { to: '/activity', label: t('activity', { ns: 'nav' }), icon: ActivityIcon },
    { to: '/wanted', label: t('wanted', { ns: 'nav' }), icon: FileQuestion },
    { to: '/settings', label: t('settings', { ns: 'nav' }), icon: SettingsIcon },
    { to: '/support', label: t('support', { ns: 'nav' }), icon: LifeBuoy },
  ];

  return (
    <CommandProvider>
      <div className="flex h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 w-64 transform bg-gray-100 p-4 transition-transform dark:bg-gray-800 md:relative md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <nav className="space-y-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <React.Fragment key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-200 focus:bg-gray-200 dark:hover:bg-gray-700 dark:focus:bg-gray-700',
                  isActive && 'bg-gray-200 font-medium dark:bg-gray-700',
                )
              }
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
            {to === '/games' && <NavLink to="/games/add" onClick={() => setSidebarOpen(false)} className={({ isActive }) => cn('ml-8 block rounded px-2 py-1 text-sm hover:bg-gray-200 dark:hover:bg-gray-700', isActive && 'bg-gray-200 font-medium dark:bg-gray-700')}>{t('addNew', { ns: 'nav' })}</NavLink>}
            {to === '/wanted' && <NavLink to="/wanted/missing" onClick={() => setSidebarOpen(false)} className="ml-8 block rounded px-2 py-1 text-sm hover:bg-gray-200 dark:hover:bg-gray-700">{t('missing', { ns: 'nav' })}</NavLink>}
            </React.Fragment>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b px-4 bg-gray-100 dark:bg-gray-900">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label={t('openNav')}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Input type="search" placeholder={t('search')} aria-label={t('search')} className="w-40 md:w-64" />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={t('toggleTheme')}>
              {theme === 'dark' ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </Button>
            <LanguageSwitcher />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t('userMenu')}>
                  <User className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>{t('profile')}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem>{t('logout')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <OfflineBanner />
        <main className="flex-1 overflow-y-auto p-4">
          <Routes>
            <Route path="/libraries" element={<Libraries />} />
          <Route path="/unmatched" element={<Unmatched />} />
          <Route path="/games" element={<Games />} />
          <Route path="/games/add" element={<GameAdd />} />
          <Route path="/games/:id" element={<GameDetails />} />
          <Route path="/games/duplicates" element={<GamesDuplicates />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/wanted" element={<Navigate to="/wanted/missing" replace />} />
          <Route path="/wanted/missing" element={<Missing />} />
          <Route path="/settings" element={<Settings />} />
            <Route path="/settings/system-activity" element={<SystemActivity />} />
            <Route path="/settings/exporters" element={<SettingsExporters />} />
            <Route path="/settings/providers" element={<SettingsProviders />} />
            <Route path="/settings/indexers" element={<SettingsIndexers />} />
            <Route path="/settings/platforms" element={<SettingsPlatforms />} />
            <Route path="/settings/platforms/:id" element={<SettingsPlatform />} />
          <Route path="/support" element={<Support />} />
            <Route path="*" element={<Navigate to="/libraries" replace />} />
          </Routes>
        </main>
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        staticCommands={staticCommands}
      />
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
    </CommandProvider>
  );
}
