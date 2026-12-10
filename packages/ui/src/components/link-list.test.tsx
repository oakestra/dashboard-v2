import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LinkList, LinkListItem } from './link-list';
import { PageChromeProvider, type PageLinkProps } from './page-chrome';

describe('LinkList', () => {
  it('renders a list of links with descriptions', () => {
    render(
      <LinkList>
        <LinkListItem href="/docs" title="Docs" description="Read the guide" />
      </LinkList>,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    const link = screen.getByRole('link', { name: /Docs/ });
    expect(link).toHaveAttribute('href', '/docs');
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByText('Read the guide')).toBeInTheDocument();
  });

  it('opens external links in a new tab and says so', () => {
    render(
      <LinkList>
        <LinkListItem external href="https://example.com" title="Chat" />
      </LinkList>,
    );
    const link = screen.getByRole('link', { name: /^Chat\s*\(opens in a new tab\)/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
  });

  it('routes internal links through the host link', () => {
    function HostLink({ href, children, end: _end, ...rest }: PageLinkProps) {
      return (
        <a href={href} data-host-link {...rest}>
          {children}
        </a>
      );
    }
    render(
      <PageChromeProvider Link={HostLink}>
        <LinkList>
          <LinkListItem href="/a" title="Internal" />
          <LinkListItem external href="https://example.com" title="External" />
        </LinkList>
      </PageChromeProvider>,
    );
    expect(screen.getByRole('link', { name: 'Internal' })).toHaveAttribute('data-host-link');
    expect(screen.getByRole('link', { name: /External/ })).not.toHaveAttribute('data-host-link');
  });
});
