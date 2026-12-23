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

  it('places leading and trailing content around the text, inside the link', () => {
    render(
      <LinkList>
        <LinkListItem
          href="/apps/shop"
          title="shop"
          description="4 services"
          leading={<span>Running</span>}
          leadingWidth="6rem"
          trailing={<span>2 problems</span>}
        />
      </LinkList>,
    );
    const link = screen.getByRole('link', { name: /shop/ });
    expect(link).toHaveTextContent('Runningshop4 services2 problems');
    const column = screen.getByText('Running').parentElement;
    expect(column).toHaveClass('@md:w-(--oak-leading-width)');
    expect(column?.style.getPropertyValue('--oak-leading-width')).toBe('6rem');
    expect(screen.getByText('4 services')).toHaveClass('truncate');
    // The chevron of an internal link is decoration only.
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('drops its frame when flush', () => {
    const { container, rerender } = render(<LinkList />);
    expect(container.querySelector('ul')).toHaveClass('rounded-lg', 'border', 'bg-card');
    rerender(<LinkList flush />);
    const list = container.querySelector('ul');
    expect(list).toHaveClass('border-t');
    expect(list).not.toHaveClass('rounded-lg');
    expect(list).toHaveAttribute('data-flush', 'true');
  });
});
