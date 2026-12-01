// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { withIntl } from '@/features/auth/views/__tests__/test-utils';
import { ToolAnswers } from '@/features/shared/components/tool-answers';

/** Seam: the « En bref » block as a visitor and a search engine read it. */
describe('ToolAnswers', () => {
  it('asks each question as an H2 and answers it, with the same pairs as FAQPage data', () => {
    const { container } = render(withIntl(<ToolAnswers tool="crs" />));

    const questions = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(questions).toEqual(["Qu'est-ce que le score CRS\u00a0?", 'Quel score CRS faut-il pour recevoir une invitation\u00a0?']);

    const data = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity.map((q: { name: string }) => q.name)).toEqual(questions);
  });

  it('opens the first answer and folds the second until its question is tapped', () => {
    render(withIntl(<ToolAnswers tool="crs" />));
    const [first, second] = screen.getAllByRole('button');

    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveAttribute('aria-expanded', 'false');
  });

  it('links the official IRCC page in the visitor’s language', () => {
    const { unmount } = render(withIntl(<ToolAnswers tool="crs" />));
    expect(screen.getByRole('link', { name: /Critères du Système de classement global/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/fr/immigration-refugies-citoyennete/'),
    );
    unmount();

    render(withIntl(<ToolAnswers tool="crs" />, 'en'));
    expect(screen.getByRole('link', { name: /Comprehensive Ranking System/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/en/immigration-refugees-citizenship/'),
    );
  });

  it('cites nothing for the PDF tool rather than a page that does not back the answer', () => {
    render(withIntl(<ToolAnswers tool="pdf" />));
    expect(screen.queryByText('Sources officielles :')).toBeNull();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(withIntl(<ToolAnswers tool="budget" />));
    expect(await axe(container)).toHaveNoViolations();
  });
});
