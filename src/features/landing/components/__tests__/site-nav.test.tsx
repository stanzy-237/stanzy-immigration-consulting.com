// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { authClient } from '@/features/auth/lib/auth-client';
import { SiteNav } from '@/features/landing/components/site-nav';

import { withIntl } from './test-utils';
import { createTestTRPC } from '@/trpc/__tests__/test-utils';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
let currentPath = '/';
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => router,
  usePathname: () => currentPath,
}));
vi.mock('@/features/auth/lib/auth-client', () => ({
  authClient: { useSession: vi.fn(), signOut: vi.fn() },
}));
// The bell has its own tests (notification-bell.test.tsx); here, only where it shows.
vi.mock('@/features/shared/components/notification-bell', () => ({
  NotificationBell: ({ audience }: { audience: string }) => <span data-testid={`bell-${audience}`} />,
}));

const useSession = vi.mocked(authClient.useSession);

/** The tool entries of a menu, without its last « Voir tous les outils » link. */
const toolLinks = (menu: HTMLElement) =>
  within(menu).getAllByRole('link').filter((link) => link.textContent !== 'Voir tous les outils');

function signedInAs(name: string, role = 'MEMBER') {
  useSession.mockReturnValue({
    data: { user: { name, email: 'aminata@example.com', role }, session: {} },
    isPending: false,
  } as never);
}

describe('SiteNav', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentPath = '/';
    useSession.mockReturnValue({ data: null, isPending: false } as never);
  });

  it('renders the primary navigation landmark with the top-level links', () => {
    render(withIntl(<SiteNav />));
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getByRole('link', { name: 'Blog' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Connexion' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Commencer' })).toBeInTheDocument();
  });

  it('sends Commencer to account creation', () => {
    render(withIntl(<SiteNav />));
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getByRole('link', { name: 'Commencer' })).toHaveAttribute(
      'href',
      '/fr/inscription',
    );
  });

  it('links Connexion and Commencer back to the page the visitor is on', () => {
    currentPath = '/outils/crs';
    render(withIntl(<SiteNav />));
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });

    expect(within(nav).getByRole('link', { name: 'Connexion' })).toHaveAttribute(
      'href',
      '/fr/connexion?next=%2Foutils%2Fcrs',
    );
    expect(within(nav).getByRole('link', { name: 'Commencer' })).toHaveAttribute(
      'href',
      '/fr/inscription?next=%2Foutils%2Fcrs',
    );
  });

  it('exposes the brand logo at /logo2.png with an accessible name', () => {
    render(withIntl(<SiteNav />));
    const logo = screen.getByAltText('Stanzy');
    expect(logo.tagName).toBe('IMG');
    expect(logo.getAttribute('src') ?? '').toContain('logo2');
  });

  it('opens the Outils dropdown on pointer hover and lists the thirteen tools', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    const item = trigger.closest('li')!;
    fireEvent.mouseEnter(item);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const panel = document.getElementById(trigger.getAttribute('aria-controls')!);
    expect(panel).not.toBeNull();
    expect(panel!.getAttribute('aria-hidden')).toBe('false');
    expect(toolLinks(panel!)).toHaveLength(13);
    // The paid AI tool is tagged « IA » and opens in Mon espace.
    const letter = within(panel!).getByRole('link', { name: /Lettre explicative/ });
    expect(letter).toHaveAttribute('href', expect.stringContaining('/mon-espace/outils-ia/lettre'));
    expect(within(letter).getByText('IA')).toBeInTheDocument();
    expect(within(panel!).getByRole('link', { name: /Checklist Entrée Express/ })).toHaveAttribute('href', expect.stringContaining('/outils/checklist'));
    expect(within(panel!).getByRole('link', { name: /Prochain tirage/ })).toHaveAttribute('href', expect.stringContaining('/outils/prochain-tirage'));
    expect(within(panel!).getByRole('link', { name: /NCLC \/ CLB/ })).toHaveAttribute('href', expect.stringContaining('/outils/nclc-clb'));
    expect(within(panel!).getByText('Calculateur CRS')).toBeInTheDocument();
    expect(within(panel!).getByText('Dernier tirage')).toBeInTheDocument();
  });

  it('lists the tools not built yet last in the Outils dropdown, marked Bientôt', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.mouseEnter(trigger.closest('li')!);
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
    const links = toolLinks(panel);

    const soon = links.filter((link) => within(link).queryByText('Bientôt'));
    expect(soon.map((link) => link.getAttribute('href'))).toEqual(['/fr/outils/coffre-fort']);
    expect(links.slice(-1)).toEqual(soon);
  });

  it('lists them last in the mobile menu too, marked Bientôt', async () => {
    render(withIntl(<SiteNav />));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));
    const menu = await screen.findByRole('dialog');
    const tools = within(menu).getByText('Outils', { selector: 'summary' }).closest('details')!;
    const links = toolLinks(tools);

    expect(links.slice(-1).map((link) => link.getAttribute('href'))).toEqual(['/fr/outils/coffre-fort']);
    for (const link of links.slice(-1)) expect(within(link).getByText('Bientôt')).toBeInTheDocument();
    for (const link of links.slice(0, -1)) expect(within(link).queryByText('Bientôt')).toBeNull();
  });

  it('ends the Outils menus with a link to the page of every tool', async () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.mouseEnter(trigger.closest('li')!);
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
    expect(within(panel).getAllByRole('link').at(-1)).toHaveAccessibleName('Voir tous les outils');
    expect(within(panel).getByRole('link', { name: 'Voir tous les outils' })).toHaveAttribute('href', '/fr/outils');

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));
    const menu = await screen.findByRole('dialog');
    const tools = within(menu).getByText('Outils', { selector: 'summary' }).closest('details')!;
    expect(within(tools).getAllByRole('link').at(-1)).toHaveAttribute('href', '/fr/outils');
  });

  it('describes the tool under the pointer on the line below the Outils list', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.mouseEnter(trigger.closest('li')!);
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;

    const link = within(panel).getByRole('link', { name: /Calculateur CRS/ });
    expect(link).toHaveAccessibleName(/Évaluez votre score du Système de classement global/);
    fireEvent.mouseEnter(link);
    const line = panel.querySelector('p[aria-hidden="true"]')!;
    expect(line.textContent).toBe('Calculateur CRS · Évaluez votre score du Système de classement global');
  });

  it('opens the mobile Outils group on a tool page and marks that tool', async () => {
    currentPath = '/outils/crs';
    render(withIntl(<SiteNav />));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));
    const menu = await screen.findByRole('dialog');
    const tools = within(menu).getByText('Outils', { selector: 'summary' }).closest('details')!;

    expect(tools).toHaveAttribute('open');
    expect(within(tools).getByRole('link', { name: 'Calculateur CRS' })).toHaveAttribute('aria-current', 'page');
    expect(within(tools).getByText(/outils gratuits$/)).toBeInTheDocument();
  });

  it('marks the Dernier tirage entry with a live IRCC leaf icon', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.mouseEnter(trigger.closest('li')!);
    expect(screen.getByLabelText('Données IRCC en direct')).toBeInTheDocument();
  });

  it('opens the Services dropdown on hover and lists the three paid services', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', {
      name: 'Ouvrir le menu Services',
    });
    fireEvent.mouseEnter(trigger.closest('li')!);
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!);
    expect(panel).not.toBeNull();
    expect(within(panel!).getAllByRole('link')).toHaveLength(3);
    expect(within(panel!).getByText('Consultation privée')).toBeInTheDocument();
  });

  it('also toggles a dropdown on click so keyboard activation works', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes an open dropdown on Escape', () => {
    render(withIntl(<SiteNav />));
    const trigger = screen.getByRole('button', { name: 'Ouvrir le menu Outils' });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('renders a mobile hamburger trigger for the Sheet menu', () => {
    render(withIntl(<SiteNav />));
    expect(
      screen.getByRole('button', { name: 'Ouvrir le menu' }),
    ).toBeInTheDocument();
  });

  it('has no axe violations in its closed state', async () => {
    const { container } = render(withIntl(<SiteNav />));
    expect(await axe(container)).toHaveNoViolations();
  });

  describe('when signed in', () => {
    it('replaces Connexion with an account menu named after the Account', () => {
      signedInAs('Aminata Diallo');
      render(withIntl(<SiteNav />));
      const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
      expect(within(nav).queryByRole('link', { name: 'Connexion' })).toBeNull();
      expect(
        within(nav).getByRole('button', { name: 'Mon compte : Aminata Diallo' }),
      ).toBeInTheDocument();
    });

    it('hides Commencer, since the Account already exists', () => {
      signedInAs('Aminata Diallo');
      render(withIntl(<SiteNav />));
      expect(screen.queryByRole('link', { name: 'Commencer' })).toBeNull();
    });

    it('signs out from the account menu', async () => {
      signedInAs('Aminata Diallo');
      vi.mocked(authClient.signOut).mockResolvedValue({ data: {}, error: null } as never);
      render(withIntl(<SiteNav />));

      fireEvent.click(screen.getByRole('button', { name: 'Mon compte : Aminata Diallo' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Déconnexion' }));

      await waitFor(() => expect(authClient.signOut).toHaveBeenCalled());
    });

    it('offers « Signaler un problème » from the account menu (#160)', async () => {
      signedInAs('Aminata Diallo');
      const { wrap } = createTestTRPC();
      render(withIntl(wrap(<SiteNav />)));

      fireEvent.click(screen.getByRole('button', { name: 'Mon compte : Aminata Diallo' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Signaler un problème' }));

      expect(await screen.findByRole('dialog', { name: 'Signaler un problème' })).toBeInTheDocument();
    });

    it('stays on the current page after signing out, refreshing it', async () => {
      currentPath = '/outils/67-points';
      signedInAs('Aminata Diallo');
      vi.mocked(authClient.signOut).mockResolvedValue({ data: {}, error: null } as never);
      render(withIntl(<SiteNav />));

      fireEvent.click(screen.getByRole('button', { name: 'Mon compte : Aminata Diallo' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Déconnexion' }));

      await waitFor(() => expect(router.refresh).toHaveBeenCalled());
      expect(router.push).not.toHaveBeenCalled();
    });

    it('offers the Tableau de bord to the consultant only', async () => {
      signedInAs('Stanzy', 'CONSULTANT');
      const { unmount } = render(withIntl(<SiteNav />));
      fireEvent.click(screen.getByRole('button', { name: 'Mon compte : Stanzy' }));
      // On its own subdomain of the site the visitor is on.
      expect(await screen.findByRole('menuitem', { name: 'Tableau de bord' })).toHaveAttribute(
        'href',
        `${window.location.protocol}//admin.${window.location.host}/`,
      );
      unmount();

      signedInAs('Aminata Diallo');
      render(withIntl(<SiteNav />));
      fireEvent.click(screen.getByRole('button', { name: 'Mon compte : Aminata Diallo' }));
      await screen.findByRole('menuitem', { name: 'Déconnexion' });
      expect(screen.queryByRole('menuitem', { name: 'Tableau de bord' })).toBeNull();
    });

    it('shows the notification bell to a signed-in Client, not to the consultant', () => {
      signedInAs('Aminata Diallo');
      const { unmount } = render(withIntl(<SiteNav />));
      expect(screen.getAllByTestId('bell-client').length).toBeGreaterThan(0);
      unmount();

      signedInAs('Stanzy', 'CONSULTANT');
      render(withIntl(<SiteNav />));
      expect(screen.queryByTestId('bell-client')).toBeNull();
    });

    it('has no axe violations', async () => {
      signedInAs('Aminata Diallo');
      const { container } = render(withIntl(<SiteNav />));
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});
