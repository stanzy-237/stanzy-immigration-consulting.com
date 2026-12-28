'use client';

import { ArrowRight, ChevronDown, Coins, FileText, Flag, FolderOpen, LayoutDashboard, LogOut, Menu, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type ReactNode,
} from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useCurrentAccount } from '@/features/auth/hooks/use-current-account';
import { NotificationBell } from '@/features/shared/components/notification-bell';
import { ReportProblemDialog } from '@/features/shared/components/report-problem';
import { withNext } from '@/features/auth/lib/safe-next-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { MapleLeafIcon } from '@/features/landing/components/brand-icons';
import { LocaleToggle } from '@/features/landing/components/locale-toggle';
import { ContactButton } from '@/features/landing/components/contact-button';
import { isOwnBarPath, isTaskPath, SiteTabBar } from '@/features/landing/components/site-tab-bar';
import {
  PROGRAMME_ENTRIES,
  SERVICE_ENTRIES,
  TOOL_ENTRIES,
  type NavMenuEntry,
} from '@/features/landing/data/nav';
// Pure host helper only: the dashboard's components stay in their feature (folder rule 3).
import { dashboardOrigin } from '@/features/dashboard/lib/dashboard-host';

type MenuKey = 'programmes' | 'tools' | 'services';

// Hover-intent delay from the MagicPath design (issue #12 Further Notes).
const HOVER_CLOSE_DELAY_MS = 130;

export function SiteNav(): ReactNode {
  const t = useTranslations('Home.Nav');
  const tTools = useTranslations('Home.Nav.Tools');
  const tServices = useTranslations('Home.Nav.Services');
  const tProgrammes = useTranslations('Home.Nav.Programmes');

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname: string = usePathname() ?? '/';
  const router = useRouter();
  // Read client-side (not passed down as a prop) so every page that renders
  // the nav stays statically rendered; see #26.
  const { account, signOut: endSession } = useCurrentAccount();
  const accountName: string | null = account?.name ?? null;
  // The Tableau de bord lives on admin.<this site>; the session only exists in the browser.
  const dashboardUrl: string | null =
    account?.isConsultant && typeof window !== 'undefined' ? `${dashboardOrigin(window.location.origin)}/` : null;

  // Stay on the page: refreshing re-renders it signed out, and a protected
  // page's own guard sends the visitor to Connexion with `next`.
  const signOut = useCallback(async (): Promise<void> => {
    await endSession();
    router.refresh();
  }, [endSession, router]);
  // Sign-in and sign-up bring the visitor back to the page they are on.
  const loginHref: string = withNext('/connexion', pathname);
  const signUpHref: string = withNext('/inscription', pathname);

  const isActive = (href: string): boolean =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);
  const isGroupActive = (prefix: string): boolean => pathname.startsWith(prefix);

  const clearCloseTimer = useCallback((): void => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const openOnHover = useCallback(
    (key: MenuKey): void => {
      clearCloseTimer();
      setOpenMenu(key);
    },
    [clearCloseTimer],
  );

  const scheduleClose = useCallback((): void => {
    clearCloseTimer();
    closeTimer.current = setTimeout((): void => {
      setOpenMenu(null);
    }, HOVER_CLOSE_DELAY_MS);
  }, [clearCloseTimer]);

  useEffect((): (() => void) => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener('keydown', onKey);
    return (): void => {
      document.removeEventListener('keydown', onKey);
      clearCloseTimer();
    };
  }, [clearCloseTimer]);

  const programmesId: string = useId();
  const toolsId: string = useId();
  const servicesId: string = useId();

  const closeDropdown = useCallback((): void => setOpenMenu(null), []);
  const closeMobile = useCallback((): void => setMobileOpen(false), []);
  // « Signaler un problème » (#160), from the account menu.
  const [reporting, setReporting] = useState<boolean>(false);

  // Phones (`PWA · Navigation mobile · Règles`): no header and no ≡ menu, the tab bar
  // instead, except on a task screen.
  // Signed-in Clients get theirs (Mon espace · Consultations · Documents · Outils · Profil); the consultant has the Tableau de bord.
  const tabsFor: 'visitor' | 'client' | null = account?.isConsultant ? null : account ? 'client' : 'visitor';
  const visitorTabs: boolean = tabsFor !== null && !isTaskPath(pathname);
  // The home page stays as designed, its header included; the tab bar still sits at the bottom.
  const hideHeader: boolean = (visitorTabs || (tabsFor === 'client' && isOwnBarPath(pathname))) && pathname !== '/';

  return (
    <>
    <nav
      aria-label={t('ariaLabel')}
      className={cn('bg-surface/95 border-fog sticky top-0 z-40 w-full border-b backdrop-blur supports-backdrop-filter:bg-surface/80', hideHeader && 'max-md:hidden')}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-2 md:px-6">
        <Link
          href="/"
          aria-label={t('brand')}
          className="inline-flex items-center"
        >
          <Image
            src="/logo2.png"
            alt={t('brand')}
            width={502}
            height={468}
            priority
            className="h-14 w-auto md:h-16"
          />
        </Link>

        <ul className="hidden items-center gap-1 lg:flex">
          <NavItem href="/" active={pathname === '/'}>
            {t('home')}
          </NavItem>
          <HoverDropdown
            id={programmesId}
            label={t('programmes')}
            ariaLabel={t('programmesAriaLabel')}
            active={isGroupActive('/programmes') || isGroupActive('/entree-express')}
            open={openMenu === 'programmes'}
            onOpen={(): void => openOnHover('programmes')}
            onClose={scheduleClose}
            onToggle={(): void =>
              setOpenMenu((v: MenuKey | null): MenuKey | null =>
                v === 'programmes' ? null : 'programmes',
              )
            }
            panel={
              <DropdownPanel
                id={programmesId}
                open={openMenu === 'programmes'}
                entries={PROGRAMME_ENTRIES}
                getName={(e: NavMenuEntry): string => tProgrammes(e.labelKey)}
                getDesc={(e: NavMenuEntry): string => tProgrammes(e.descKey)}
                seeAll={{ label: t('allProgrammes'), href: '/programmes' }}
                onNavigate={closeDropdown}
              />
            }
          />
          <HoverDropdown
            id={toolsId}
            label={t('tools')}
            ariaLabel={t('toolsAriaLabel')}
            active={isGroupActive('/outils')}
            open={openMenu === 'tools'}
            onOpen={(): void => openOnHover('tools')}
            onClose={scheduleClose}
            onToggle={(): void =>
              setOpenMenu((v: MenuKey | null): MenuKey | null =>
                v === 'tools' ? null : 'tools',
              )
            }
            panel={
              <ToolsPanel
                id={toolsId}
                open={openMenu === 'tools'}
                entries={TOOL_ENTRIES}
                getName={(e: NavMenuEntry): string => tTools(e.labelKey)}
                getDesc={(e: NavMenuEntry): string => tTools(e.descKey)}
                isCurrent={isActive}
                mapleLabel={t('liveMarker')}
                comingSoonLabel={t('comingSoon')}
                aiLabel={t('aiTag')}
                seeAll={{ label: t('allTools'), href: '/outils' }}
                onNavigate={closeDropdown}
              />
            }
          />
          <NavItem href="/blog" active={isActive('/blog')}>
            {t('blog')}
          </NavItem>
          <HoverDropdown
            id={servicesId}
            label={t('services')}
            ariaLabel={t('servicesAriaLabel')}
            active={isGroupActive('/services')}
            open={openMenu === 'services'}
            onOpen={(): void => openOnHover('services')}
            onClose={scheduleClose}
            onToggle={(): void =>
              setOpenMenu((v: MenuKey | null): MenuKey | null =>
                v === 'services' ? null : 'services',
              )
            }
            panel={
              <DropdownPanel
                id={servicesId}
                open={openMenu === 'services'}
                entries={SERVICE_ENTRIES}
                getName={(e: NavMenuEntry): string => tServices(e.labelKey)}
                getDesc={(e: NavMenuEntry): string => tServices(e.descKey)}
                onNavigate={closeDropdown}
              />
            }
          />
        </ul>

        <div className="hidden items-center gap-3 lg:flex">
          <LocaleToggle ariaLabel={t('localeToggle')} />
          {account && !account.isConsultant ? <NotificationBell audience="client" /> : null}
          {accountName ? (
            <AccountMenu
              name={accountName}
              triggerLabel={t('account', { name: accountName })}
              dashboard={dashboardUrl ? { href: dashboardUrl, label: t('dashboard') } : null}
              mySpaceLabel={account?.isConsultant ? null : t('mySpace')}
              myAccountLabel={account?.isConsultant ? null : t('myAccount')}
              myCreditsLabel={account?.isConsultant ? null : t('myCredits')}
              myDocumentsLabel={account?.isConsultant ? null : t('myDocuments')}
              reportLabel={t('report')}
              onReport={(): void => setReporting(true)}
              signOutLabel={t('signOut')}
              onSignOut={signOut}
            />
          ) : (
            <Link
              href={loginHref}
              className="text-navy-deep hover:bg-fog/40 rounded-md px-3 py-2 text-sm font-medium transition-colors"
            >
              {t('login')}
            </Link>
          )}
          {accountName ? null : (
            <Link
              href={signUpHref}
              className="bg-rouge rounded-md px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rouge/90"
            >
              {t('start')}
            </Link>
          )}
        </div>

        {account && !account.isConsultant ? (
          <div className="lg:hidden">
            <NotificationBell audience="client" />
          </div>
        ) : null}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                aria-label={t('openMenu')}
                className="text-navy-deep hover:bg-fog/40 inline-flex h-9 w-9 items-center justify-center rounded-md lg:hidden"
              >
                <Menu aria-hidden={true} className="h-5 w-5" />
              </button>
            }
          />
          <SheetContent side="right" className="bg-surface w-80 p-0">
            <SheetHeader>
              <SheetTitle className="flex items-center">
                <Image
                  src="/logo2.png"
                  alt={t('brand')}
                  width={502}
                  height={468}
                  className="h-10 w-auto"
                />
              </SheetTitle>
            </SheetHeader>
            <nav aria-label={t('ariaLabel')} className="flex flex-col pb-4">
              <MobileSection
                label={t('home')}
                href="/"
                onNavigate={closeMobile}
              />
              <MobileGroup
                label={t('programmes')}
                entries={PROGRAMME_ENTRIES}
                getName={(e: NavMenuEntry): string => tProgrammes(e.labelKey)}
                seeAll={{ label: t('allProgrammes'), href: '/programmes' }}
                onNavigate={closeMobile}
              />
              <MobileGroup
                label={t('tools')}
                entries={TOOL_ENTRIES}
                getName={(e: NavMenuEntry): string => tTools(e.labelKey)}
                comingSoonLabel={t('comingSoon')}
                seeAll={{ label: t('allTools'), href: '/outils' }}
                withIcons={{
                  isCurrent: isActive,
                  count: t('toolsCount', {
                    count: TOOL_ENTRIES.filter((e: NavMenuEntry): boolean => !e.comingSoon && !e.ai).length,
                  }),
                  aiLabel: t('aiTag'),
                }}
                onNavigate={closeMobile}
              />
              <MobileSection
                label={t('blog')}
                href="/blog"
                onNavigate={closeMobile}
              />
              <MobileGroup
                label={t('services')}
                entries={SERVICE_ENTRIES}
                getName={(e: NavMenuEntry): string => tServices(e.labelKey)}
                onNavigate={closeMobile}
              />
              <div className="mt-4 flex flex-col gap-3 px-4">
                <LocaleToggle
                  ariaLabel={t('localeToggle')}
                  className="self-start"
                />
                {accountName ? (
                  <p className="text-navy-deep truncate text-sm font-semibold">
                    {accountName}
                  </p>
                ) : null}
                {dashboardUrl ? (
                  <a
                    href={dashboardUrl}
                    className="text-navy-deep inline-flex items-center justify-center gap-2 rounded-md border border-fog px-3 py-2 text-sm font-semibold"
                    onClick={closeMobile}
                  >
                    <LayoutDashboard aria-hidden={true} className="size-4" />
                    {t('dashboard')}
                  </a>
                ) : null}
                {accountName && !account?.isConsultant ? (
                  <Link
                    href="/mon-espace"
                    className="text-navy-deep inline-flex items-center justify-center gap-2 rounded-md border border-fog px-3 py-2 text-sm font-semibold"
                    onClick={closeMobile}
                  >
                    <FolderOpen aria-hidden={true} className="size-4" />
                    {t('mySpace')}
                  </Link>
                ) : null}
                {accountName && !account?.isConsultant ? (
                  <Link
                    href="/mon-espace/outils-ia"
                    className="text-navy-deep inline-flex items-center justify-center gap-2 rounded-md border border-fog px-3 py-2 text-sm font-semibold"
                    onClick={closeMobile}
                  >
                    <FileText aria-hidden={true} className="size-4" />
                    {t('myDocuments')}
                  </Link>
                ) : null}
                {accountName && !account?.isConsultant ? (
                  <Link
                    href="/compte"
                    className="text-navy-deep inline-flex items-center justify-center gap-2 rounded-md border border-fog px-3 py-2 text-sm font-semibold"
                    onClick={closeMobile}
                  >
                    <UserRound aria-hidden={true} className="size-4" />
                    {t('myAccount')}
                  </Link>
                ) : null}
                {accountName ? (
                  <button
                    type="button"
                    className="text-navy-deep inline-flex items-center justify-center gap-2 rounded-md border border-fog px-3 py-2 text-sm font-medium"
                    onClick={(): void => {
                      closeMobile();
                      setReporting(true);
                    }}
                  >
                    <Flag aria-hidden={true} className="size-4" />
                    {t('report')}
                  </button>
                ) : null}
                {accountName ? (
                  <button
                    type="button"
                    className="text-navy-deep rounded-md border border-fog px-3 py-2 text-center text-sm font-medium"
                    onClick={(): void => {
                      closeMobile();
                      void signOut();
                    }}
                  >
                    {t('signOut')}
                  </button>
                ) : (
                  <Link
                    href={loginHref}
                    className="text-navy-deep rounded-md border border-fog px-3 py-2 text-center text-sm font-medium"
                    onClick={closeMobile}
                  >
                    {t('login')}
                  </Link>
                )}
                {accountName ? null : (
                  <Link
                    href={signUpHref}
                    className="bg-rouge rounded-md px-3 py-2 text-center text-sm font-semibold text-white"
                    onClick={closeMobile}
                  >
                    {t('start')}
                  </Link>
                )}
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
      {accountName ? <ReportProblemDialog open={reporting} onOpenChange={setReporting} /> : null}
    </nav>
    {visitorTabs ? (
      <>
        <SiteTabBar audience={tabsFor ?? 'visitor'} />
        {/* Visitors only (`PWA · Pied de page mobile · C`), and not on the Contact page, which has it all. */}
        {pathname === '/contact' || tabsFor !== 'visitor' ? null : <ContactButton />}
      </>
    ) : null}
    </>
  );
}

type AccountMenuProps = {
  name: string;
  triggerLabel: string;
  /** The consultant only: the way into the Tableau de bord, on its subdomain. */
  dashboard: { href: string; label: string } | null;
  /** « Mon espace », for everyone but the consultant. */
  mySpaceLabel: string | null;
  /** « Mon compte » (name, password, devices, notifications), for everyone but the consultant. */
  myAccountLabel: string | null;
  /** « Mes crédits », the Outils IA's balance (#195), for everyone but the consultant. */
  myCreditsLabel: string | null;
  myDocumentsLabel: string | null;
  /** « Signaler un problème » (#160). */
  reportLabel: string;
  onReport: () => void;
  signOutLabel: string;
  onSignOut: () => Promise<void>;
};

function AccountMenu({
  name,
  triggerLabel,
  dashboard,
  mySpaceLabel,
  myAccountLabel,
  myCreditsLabel,
  myDocumentsLabel,
  reportLabel,
  onReport,
  signOutLabel,
  onSignOut,
}: AccountMenuProps): ReactNode {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={triggerLabel}
        className="text-navy-deep hover:bg-fog/40 inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors"
      >
        <span
          aria-hidden={true}
          className="bg-navy-deep inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="max-w-32 truncate">{name}</span>
        <ChevronDown aria-hidden={true} className="h-3.5 w-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {dashboard ? (
          <DropdownMenuItem render={<a href={dashboard.href} />}>
            <LayoutDashboard aria-hidden={true} />
            {dashboard.label}
          </DropdownMenuItem>
        ) : null}
        {mySpaceLabel ? (
          <DropdownMenuItem render={<Link href="/mon-espace" />}>
            <FolderOpen aria-hidden={true} />
            {mySpaceLabel}
          </DropdownMenuItem>
        ) : null}
        {myDocumentsLabel ? (
          <DropdownMenuItem render={<Link href="/mon-espace/outils-ia" />}>
            <FileText aria-hidden={true} />
            {myDocumentsLabel}
          </DropdownMenuItem>
        ) : null}
        {myCreditsLabel ? (
          <DropdownMenuItem render={<Link href="/mon-espace/credits" />}>
            <Coins aria-hidden={true} />
            {myCreditsLabel}
          </DropdownMenuItem>
        ) : null}
        {myAccountLabel ? (
          <DropdownMenuItem render={<Link href="/compte" />}>
            <UserRound aria-hidden={true} />
            {myAccountLabel}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={onReport}>
          <Flag aria-hidden={true} />
          {reportLabel}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={(): void => void onSignOut()}>
          <LogOut aria-hidden={true} />
          {signOutLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type NavItemProps = {
  href: string;
  active: boolean;
  children: ReactNode;
};

function NavItem({ href, active, children }: NavItemProps): ReactNode {
  return (
    <li className="relative">
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'text-navy-deep hover:bg-fog/40 inline-flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
          active && 'text-navy-deep',
        )}
      >
        {children}
      </Link>
      <ActiveBar visible={active} />
    </li>
  );
}

function ActiveBar({ visible }: { visible: boolean }): ReactNode {
  return (
    <span
      aria-hidden={true}
      className={cn(
        'bg-rouge pointer-events-none absolute inset-x-3 -bottom-2 h-0.5 rounded-full transition-opacity',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}

type HoverDropdownProps = {
  id: string;
  label: string;
  ariaLabel: string;
  active: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onToggle: () => void;
  panel: ReactNode;
};

function HoverDropdown({
  id,
  label,
  ariaLabel,
  active,
  open,
  onOpen,
  onClose,
  onToggle,
  panel,
}: HoverDropdownProps): ReactNode {
  const handleBlur = (e: ReactFocusEvent<HTMLLIElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      onClose();
    }
  };

  return (
    <li
      className="relative"
      onMouseEnter={onOpen}
      onMouseLeave={onClose}
      onFocus={onOpen}
      onBlur={handleBlur}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={cn(
          'text-navy-deep hover:bg-fog/40 inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          open && 'bg-fog/40',
        )}
      >
        {label}
        <ChevronDown
          aria-hidden={true}
          className={cn(
            'h-3.5 w-3.5 transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>
      <ActiveBar visible={active} />
      {panel}
    </li>
  );
}

type DropdownPanelProps = {
  id: string;
  open: boolean;
  entries: ReadonlyArray<NavMenuEntry>;
  getName: (entry: NavMenuEntry) => string;
  getDesc: (entry: NavMenuEntry) => string;
  mapleLabel?: string;
  comingSoonLabel?: string;
  /** A last link to the page listing the whole group (« Voir tous les outils »). */
  seeAll?: SeeAllLink;
  onNavigate: () => void;
};

type SeeAllLink = { label: string; href: string };

/** « Bientôt »: the tool's page is a placeholder for now. */
function ComingSoonTag({ label }: { label: string }): ReactNode {
  return (
    <span className="rounded-full border border-fog bg-ice-blue px-1.5 py-0.5 font-label font-bold uppercase tracking-wider text-navy-deep">
      {label}
    </span>
  );
}

/** « IA »: a paid AI tool (Crédits Stanzy), not one of the free tools. */
function AiTag({ label }: { label: string }): ReactNode {
  return <span className="font-label text-label leading-3 font-extrabold tracking-widest text-rouge uppercase">{label}</span>;
}

function DropdownPanel({
  id,
  open,
  entries,
  getName,
  getDesc,
  mapleLabel,
  comingSoonLabel,
  seeAll,
  onNavigate,
}: DropdownPanelProps): ReactNode {
  return (
    <div
      id={id}
      aria-hidden={!open}
      className={cn(
        'absolute left-0 top-full z-50 mt-1 w-128 origin-left rounded-xl border border-fog bg-surface p-2 shadow-lg transition duration-200 ease-out',
        'grid gap-1 md:grid-cols-2',
        open
          ? 'pointer-events-auto opacity-100 blur-0 translate-x-0'
          : 'pointer-events-none opacity-0 blur-sm -translate-x-4',
      )}
    >
      {entries.map((entry: NavMenuEntry): ReactNode => {
        const Icon = entry.icon;
        return (
          <Link
            key={entry.href}
            href={entry.href}
            tabIndex={open ? 0 : -1}
            onClick={onNavigate}
            className="hover:bg-fog/40 group flex items-start gap-3 rounded-lg px-3 py-2 transition-colors"
          >
            <span className="bg-rouge/10 text-rouge inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
              <Icon aria-hidden={true} className="h-4 w-4" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-navy-deep flex items-center gap-1.5 text-sm font-medium">
                {getName(entry)}
                {entry.maple && mapleLabel ? (
                  <MapleLeafIcon
                    aria-label={mapleLabel}
                    className="text-rouge h-3.5 w-3.5"
                  />
                ) : null}
                {entry.comingSoon && comingSoonLabel ? (
                  <ComingSoonTag label={comingSoonLabel} />
                ) : null}
              </span>
              <span className="text-navy-deep/60 text-xs">{getDesc(entry)}</span>
            </span>
          </Link>
        );
      })}
      {seeAll ? (
        <Link
          href={seeAll.href}
          tabIndex={open ? 0 : -1}
          onClick={onNavigate}
          className="text-rouge hover:bg-fog/40 group mt-1 flex items-center justify-center gap-1.5 rounded-lg border-t border-fog px-3 py-2.5 text-sm font-semibold transition-colors md:col-span-2"
        >
          {seeAll.label}
          <ArrowRight aria-hidden={true} className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}

type ToolsPanelProps = {
  id: string;
  open: boolean;
  entries: ReadonlyArray<NavMenuEntry>;
  getName: (entry: NavMenuEntry) => string;
  getDesc: (entry: NavMenuEntry) => string;
  isCurrent: (href: string) => boolean;
  mapleLabel: string;
  comingSoonLabel: string;
  aiLabel: string;
  seeAll: SeeAllLink;
  onNavigate: () => void;
};

/** Least room, in px, between the Outils panel and either edge of the window. */
const PANEL_MARGIN = 16;

/**
 * The Outils menu (`Menu Outils · B3 Retenu · Desktop`): the tools in two columns, icon and
 * name only, and one line under them that describes the tool under the pointer or focus.
 */
function ToolsPanel({
  id,
  open,
  entries,
  getName,
  getDesc,
  isCurrent,
  mapleLabel,
  comingSoonLabel,
  aiLabel,
  seeAll,
  onNavigate,
}: ToolsPanelProps): ReactNode {
  const [previewHref, setPreviewHref] = useState<string | null>(null);
  const preview: NavMenuEntry | undefined =
    entries.find((e: NavMenuEntry): boolean => e.href === previewHref) ??
    entries.find((e: NavMenuEntry): boolean => isCurrent(e.href)) ??
    entries[0];
  const rows: number = Math.ceil(entries.length / 2);
  const links = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const highlight = useRef<HTMLSpanElement | null>(null);
  const placed = useRef<boolean>(false);
  const panel = useRef<HTMLDivElement | null>(null);

  // Centred under « Outils », the panel would run off a narrow window (768–900px):
  // shift it sideways so it keeps a margin from both edges.
  useLayoutEffect((): (() => void) | void => {
    const el: HTMLDivElement | null = panel.current;
    if (!el || !open) return;
    const fit = (): void => {
      el.style.marginLeft = '0px';
      const rect: DOMRect = el.getBoundingClientRect();
      const right: number = window.innerWidth - PANEL_MARGIN;
      const shift: number =
        rect.left < PANEL_MARGIN ? PANEL_MARGIN - rect.left : rect.right > right ? right - rect.right : 0;
      el.style.marginLeft = `${shift}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return (): void => window.removeEventListener('resize', fit);
  }, [open]);

  // One highlight glides under the tool being looked at (`Menu Outils · B3`, motion row):
  // written to the DOM, not to state, so a move costs no render. The first placement after
  // the panel opens jumps there; it only glides from one tool to the next.
  useLayoutEffect((): void => {
    const el: HTMLSpanElement | null = highlight.current;
    const target: HTMLAnchorElement | undefined = preview ? links.current.get(preview.href) : undefined;
    if (!el) return;
    if (!open || !target) {
      placed.current = false;
      el.style.opacity = '0';
      return;
    }
    if (!placed.current) {
      el.style.transition = 'none';
      el.style.width = `${target.offsetWidth}px`;
      el.style.height = `${target.offsetHeight}px`;
      el.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
      void el.offsetWidth;
      el.style.transition = '';
      placed.current = true;
    }
    el.style.width = `${target.offsetWidth}px`;
    el.style.height = `${target.offsetHeight}px`;
    el.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
    el.style.opacity = '1';
  }, [open, preview]);

  return (
    <div
      ref={panel}
      id={id}
      aria-hidden={!open}
      className={cn(
        // A fixed width: the line under the list must never resize the panel.
        'absolute left-1/2 top-full z-50 mt-1 w-160 min-w-160 max-w-160 -translate-x-1/2 overflow-hidden rounded-2xl border border-fog bg-surface shadow-lg transition duration-200 ease-out',
        open
          ? 'pointer-events-auto opacity-100 blur-0 translate-y-0'
          : 'pointer-events-none opacity-0 blur-sm -translate-y-1',
      )}
    >
      {/* Column by column: the first half of the list on the left, the rest on the right. */}
      <div
        className="relative grid grid-flow-col grid-cols-2 gap-x-2 gap-y-0.5 p-3"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        <span
          ref={highlight}
          aria-hidden={true}
          className={cn(
            'pointer-events-none absolute top-0 left-0 rounded-lg opacity-0 ease-out-expo transition-[transform,opacity,background-color] duration-200 motion-reduce:transition-opacity',
            preview?.comingSoon ? 'bg-fog-light' : 'bg-blush',
          )}
        />
        {entries.map((entry: NavMenuEntry): ReactNode => {
          const Icon = entry.icon;
          const current: boolean = isCurrent(entry.href);
          const shown: boolean = preview?.href === entry.href;
          return (
            <Link
              key={entry.href}
              ref={(node: HTMLAnchorElement | null): void => {
                if (node) links.current.set(entry.href, node);
                else links.current.delete(entry.href);
              }}
              href={entry.href}
              tabIndex={open ? 0 : -1}
              aria-current={current ? 'page' : undefined}
              onClick={onNavigate}
              onMouseEnter={(): void => setPreviewHref(entry.href)}
              onFocus={(): void => setPreviewHref(entry.href)}
              className={cn(
                'relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-semibold transition-colors duration-150',
                entry.comingSoon ? 'text-slate-mute' : 'text-navy-deep',
                shown && !entry.comingSoon && 'text-rouge',
              )}
            >
              <Icon aria-hidden={true} className="size-4.5 shrink-0" />
              <span className="flex min-w-0 grow items-center gap-1.5">
                <span className="truncate">{getName(entry)}</span>
                {entry.maple ? <MapleLeafIcon aria-label={mapleLabel} className="text-rouge size-3.5 shrink-0" /> : null}
              </span>
              {entry.comingSoon ? <ComingSoonTag label={comingSoonLabel} /> : null}
              {entry.ai ? <AiTag label={aiLabel} /> : null}
              <span className="sr-only">{getDesc(entry)}</span>
            </Link>
          );
        })}
      </div>
      <div className="flex h-16 items-center gap-4 border-t border-fog bg-off-white pr-5 pl-6">
        {/* Read from each link already (sr-only): this line is for the eye. Keyed so each tool's line fades in. */}
        <p aria-hidden={true} className="text-slate min-w-0 grow truncate text-sm">
          {preview ? (
            <span
              key={preview.href}
              className="inline-block max-w-full truncate align-bottom transition duration-150 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0"
            >
              <span className="text-navy-deep font-semibold">{getName(preview)} · </span>
              {getDesc(preview)}
            </span>
          ) : null}
        </p>
        <Link
          href={seeAll.href}
          tabIndex={open ? 0 : -1}
          onClick={onNavigate}
          className="text-rouge group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold"
        >
          {seeAll.label}
          <ArrowRight aria-hidden={true} className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}

type MobileSectionProps = {
  label: string;
  href: string;
  onNavigate: () => void;
};

function MobileSection({
  label,
  href,
  onNavigate,
}: MobileSectionProps): ReactNode {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="text-navy-deep hover:bg-fog/40 block border-b border-fog/70 px-4 py-3 text-sm font-medium"
    >
      {label}
    </Link>
  );
}

type MobileGroupProps = {
  label: string;
  entries: ReadonlyArray<NavMenuEntry>;
  getName: (entry: NavMenuEntry) => string;
  comingSoonLabel?: string;
  seeAll?: SeeAllLink;
  /** The Outils group (`Menu Outils · B3 Retenu · Mobile`): icons, the current page marked, a count beside « Voir tous », « IA » on a paid tool. */
  withIcons?: { isCurrent: (href: string) => boolean; count: string; aiLabel: string };
  onNavigate: () => void;
};

function MobileGroup({
  label,
  entries,
  getName,
  comingSoonLabel,
  seeAll,
  withIcons,
  onNavigate,
}: MobileGroupProps): ReactNode {
  if (withIcons) {
    const { isCurrent, count, aiLabel } = withIcons;
    return (
      <details
        open={entries.some((e: NavMenuEntry): boolean => isCurrent(e.href))}
        className="group/tools border-b border-fog/70"
      >
        <summary className="text-navy-deep group-open/tools:text-rouge flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
          {label}
          <ChevronDown aria-hidden={true} className="text-slate-mute group-open/tools:text-rouge size-3.5 transition-transform group-open/tools:rotate-180" />
        </summary>
        <ul className="px-1.5">
          {entries.map((entry: NavMenuEntry): ReactNode => {
            const Icon = entry.icon;
            const current: boolean = isCurrent(entry.href);
            return (
              <li key={entry.href}>
                <Link
                  href={entry.href}
                  aria-current={current ? 'page' : undefined}
                  onClick={onNavigate}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold',
                    entry.comingSoon ? 'text-slate-mute' : 'text-navy-deep',
                    current && 'bg-blush text-rouge',
                  )}
                >
                  <Icon aria-hidden={true} className="size-4.5 shrink-0" />
                  <span className="grow truncate">{getName(entry)}</span>
                  {entry.comingSoon && comingSoonLabel ? <ComingSoonTag label={comingSoonLabel} /> : null}
                  {entry.ai ? <AiTag label={aiLabel} /> : null}
                </Link>
              </li>
            );
          })}
          {seeAll ? (
            <li className="-mx-1.5 mt-1 flex h-12 items-center justify-between border-t border-fog bg-off-white pr-4 pl-4.5">
              <span className="text-slate text-sm">{count}</span>
              <Link href={seeAll.href} onClick={onNavigate} className="text-rouge inline-flex items-center gap-1.5 text-sm font-semibold">
                {seeAll.label}
                <ArrowRight aria-hidden={true} className="size-4" />
              </Link>
            </li>
          ) : null}
        </ul>
      </details>
    );
  }

  return (
    <details className="border-b border-fog/70">
      <summary className="text-navy-deep cursor-pointer px-4 py-3 text-sm font-semibold">
        {label}
      </summary>
      <ul className="bg-fog/20 pb-2">
        {entries.map(
          (entry: NavMenuEntry): ReactNode => (
            <li key={entry.href}>
              <Link
                href={entry.href}
                onClick={onNavigate}
                className="text-navy-deep flex items-center gap-2 px-6 py-2 text-sm"
              >
                {getName(entry)}
                {entry.comingSoon && comingSoonLabel ? (
                  <ComingSoonTag label={comingSoonLabel} />
                ) : null}
              </Link>
            </li>
          ),
        )}
        {seeAll ? (
          <li>
            <Link
              href={seeAll.href}
              onClick={onNavigate}
              className="text-rouge flex items-center gap-1.5 px-6 py-2 text-sm font-semibold"
            >
              {seeAll.label}
              <ArrowRight aria-hidden={true} className="h-4 w-4" />
            </Link>
          </li>
        ) : null}
      </ul>
    </details>
  );
}
