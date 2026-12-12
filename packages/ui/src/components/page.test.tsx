import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EmptyState } from './empty-state';
import { Page, PageSection, Subsection } from './page';
import { PageChromeProvider } from './page-chrome';
import { SectionCard } from './section-card';

describe('Page', () => {
  it('renders the title as the h1 with meta outside of it', () => {
    render(
      <Page title="frontend" meta={<span>Running</span>} description="A service">
        body
      </Page>,
    );
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('frontend');
    expect(heading).not.toHaveTextContent('Running');
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('keeps the header while the title loads and hides the actions', () => {
    render(
      <Page title={undefined} fallbackTitle="Application" pending actions={<button>Delete</button>}>
        body
      </Page>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Application');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('falls back to the plain title when there is no data', () => {
    render(
      <Page title={undefined} fallbackTitle="Application">
        body
      </Page>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Application');
  });

  it('reports the document title to the host and clears it on unmount', () => {
    const setTitle = vi.fn();
    const { unmount, rerender } = render(
      <PageChromeProvider setTitle={setTitle}>
        <Page title={<b>frontend</b>} fallbackTitle="Service">
          body
        </Page>
      </PageChromeProvider>,
    );
    expect(setTitle).toHaveBeenLastCalledWith(expect.any(String), 'Service');
    rerender(
      <PageChromeProvider setTitle={setTitle}>
        <Page title="frontend">body</Page>
      </PageChromeProvider>,
    );
    expect(setTitle).toHaveBeenLastCalledWith(expect.any(String), 'frontend');
    unmount();
    expect(setTitle).toHaveBeenLastCalledWith(expect.any(String), null);
  });

  it('numbers headings from the page down', () => {
    render(
      <Page title="Cluster">
        <EmptyState title="Nothing in the page body" />
        <PageSection title="Workers">
          <SectionCard title="Capacity">
            <Subsection title="Memory">
              <EmptyState title="No samples" />
            </Subsection>
          </SectionCard>
        </PageSection>
      </Page>,
    );
    expect(screen.getByRole('heading', { name: 'Nothing in the page body' }).tagName).toBe('H2');
    expect(screen.getByRole('heading', { name: 'Workers' }).tagName).toBe('H2');
    expect(screen.getByRole('heading', { name: 'Capacity' }).tagName).toBe('H3');
    expect(screen.getByRole('heading', { name: 'Memory' }).tagName).toBe('H4');
    expect(screen.getByRole('heading', { name: 'No samples' }).tagName).toBe('H5');
  });

  it('keeps the standalone defaults outside a page', () => {
    render(
      <>
        <SectionCard title="Card">content</SectionCard>
        <EmptyState title="Empty" />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'Card' }).tagName).toBe('H2');
    expect(screen.getByRole('heading', { name: 'Empty' }).tagName).toBe('H3');
  });
});
