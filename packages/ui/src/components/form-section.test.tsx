import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FormLayout } from './form-layout';
import { FormSection } from './form-section';
import { Input } from './input';
import { SaveBar } from './save-bar';
import { SettingRow } from './setting-row';
import { Switch } from './switch';

describe('SettingRow', () => {
  it('ties the control to its label, description and error', () => {
    render(
      <SettingRow label="Poll interval" description="How often to check." error="Too short">
        <Input />
      </SettingRow>,
    );
    const input = screen.getByLabelText('Poll interval');
    expect(input).toHaveAccessibleDescription('How often to check. Too short');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it("keeps the control's own id, description and disabled state", () => {
    render(
      <>
        <p id="hint">Only for admins.</p>
        <SettingRow label="Dry run" description="Applies nothing.">
          <Switch disabled id="dry" aria-describedby="hint" />
        </SettingRow>
      </>,
    );
    const control = screen.getByLabelText('Dry run');
    expect(control).toBeDisabled();
    expect(control).toHaveAttribute('id', 'dry');
    expect(control).toHaveAccessibleDescription('Only for admins. Applies nothing.');
  });

  it('toggles a switch through its label', async () => {
    const onCheckedChange = vi.fn();
    render(
      <SettingRow label="Dry run">
        <Switch onCheckedChange={onCheckedChange} />
      </SettingRow>,
    );
    await userEvent.click(screen.getByText('Dry run'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('shows text instead of the control when read-only', () => {
    render(
      <SettingRow label="Poll interval" readOnlyValue="30 seconds" onReset={() => {}}>
        <Input />
      </SettingRow>,
    );
    expect(screen.getByText('30 seconds')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('marks unsaved values and offers the default back', async () => {
    const onReset = vi.fn();
    render(
      <SettingRow label="Retries" dirty onReset={onReset} resetLabel="Reset to default (3)">
        <Input />
      </SettingRow>,
    );
    expect(screen.getByText('Unsaved')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset to default (3)' }));
    expect(onReset).toHaveBeenCalledOnce();
  });
});

describe('FormSection', () => {
  it('is a region named by its heading', () => {
    render(
      <FormSection title="Capacity" description="How much may be used.">
        <SettingRow label="Jobs">
          <Input />
        </SettingRow>
      </FormSection>,
    );
    const region = screen.getByRole('region', { name: /Capacity/ });
    expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent('Capacity');
  });

  it('keeps the fields of a closed section mounted and shows its summary', async () => {
    render(
      <FormSection title="Advanced" collapsible summary="Defaults">
        <SettingRow label="Image">
          <Input defaultValue="runner:1" />
        </SettingRow>
      </FormSection>,
    );
    const toggle = screen.getByRole('button', { name: /Advanced/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Defaults');
    // Hidden, but still in the document with its value.
    expect(screen.getByDisplayValue('runner:1')).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByDisplayValue('runner:1')).toBeVisible();
  });

  it('opens by itself when a field inside becomes invalid, also through a nested section', () => {
    function Sections({ error }: { error?: string }) {
      return (
        <FormSection title="Job container" collapsible>
          <FormSection title="Advanced" collapsible>
            <SettingRow label="Overrides" error={error}>
              <Input />
            </SettingRow>
          </FormSection>
        </FormSection>
      );
    }
    const { rerender } = render(<Sections />);
    expect(screen.getByRole('button', { name: /Job container/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    rerender(<Sections error="Not valid JSON" />);
    expect(screen.getByRole('button', { name: /Job container/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: /Advanced/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText('Overrides')).toBeVisible();
  });

  it('numbers a nested section one level down and drops its frame', () => {
    render(
      <FormSection title="Outer">
        <FormSection title="Inner">content</FormSection>
      </FormSection>,
    );
    expect(screen.getByRole('heading', { name: 'Inner' }).tagName).toBe('H3');
    expect(screen.getByRole('region', { name: 'Inner' })).toHaveAttribute('data-variant', 'plain');
  });
});

describe('FormLayout', () => {
  function Layout({ error, sections = 3 }: { error?: string; sections?: number }) {
    return (
      <FormLayout>
        {['Capacity', 'Polling', 'Limits'].slice(0, sections).map((title) => (
          <FormSection key={title} id={title.toLowerCase()} title={title}>
            <SettingRow label={`${title} value`} error={title === 'Polling' ? error : undefined}>
              <Input />
            </SettingRow>
          </FormSection>
        ))}
      </FormLayout>
    );
  }

  it('lists the sections in an outline and marks the one with an error', () => {
    const { rerender } = render(<Layout />);
    const outline = screen.getByRole('navigation', { name: 'Sections' });
    expect(
      within(outline)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Capacity', 'Polling', 'Limits']);
    expect(within(outline).queryByRole('img', { name: 'has errors' })).not.toBeInTheDocument();
    rerender(<Layout error="Too short" />);
    const polling = within(outline).getByRole('link', { name: /Polling/ });
    expect(within(polling).getByRole('img', { name: 'has errors' })).toBeInTheDocument();
  });

  it('opens a closed section from the outline, focuses its heading and marks it', async () => {
    render(
      <FormLayout>
        <FormSection id="one" title="One" />
        <FormSection id="two" title="Two" collapsible />
        <FormSection id="three" title="Three" />
      </FormLayout>,
    );
    const outline = screen.getByRole('navigation', { name: 'Sections' });
    const link = within(outline).getByRole('link', { name: 'Two' });
    await userEvent.click(link);
    const toggle = screen.getByRole('button', { name: 'Two' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveFocus();
    expect(link).toHaveAttribute('aria-current', 'location');

    await userEvent.click(within(outline).getByRole('link', { name: 'One' }));
    expect(screen.getByRole('heading', { name: 'One' })).toHaveFocus();
  });

  it('marks the last section at the end of the page', async () => {
    const page = document.documentElement;
    vi.spyOn(page, 'scrollHeight', 'get').mockReturnValue(2000);
    vi.spyOn(page, 'clientHeight', 'get').mockReturnValue(800);
    const tops: Record<string, number> = { capacity: 0, polling: 500, limits: 700 };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, tops[this.id] ?? 0, 100, 100);
    });
    render(<Layout />);
    const outline = screen.getByRole('navigation', { name: 'Sections' });
    const link = (name: string) => within(outline).getByRole('link', { name });
    await waitFor(() => expect(link('Capacity')).toHaveAttribute('aria-current', 'location'));
    page.scrollTop = 1200;
    document.dispatchEvent(new Event('scroll'));
    await waitFor(() => expect(link('Limits')).toHaveAttribute('aria-current', 'location'));
    page.scrollTop = 0;
  });

  it('leaves the outline out for a short form', () => {
    render(<Layout sections={2} />);
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();
  });
});

describe('SaveBar', () => {
  it('counts unsaved changes and cannot save a clean form', () => {
    const { rerender } = render(<SaveBar dirtyCount={0} onDiscard={() => {}} />);
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();
    rerender(<SaveBar dirtyCount={2} onDiscard={() => {}} />);
    expect(screen.getByText('2 unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it('points at invalid fields and shows the pending label', async () => {
    const onShowErrors = vi.fn();
    const { rerender } = render(
      <SaveBar dirtyCount={1} errorCount={1} onShowErrors={onShowErrors} />,
    );
    await userEvent.click(screen.getByRole('button', { name: '1 field needs attention' }));
    expect(onShowErrors).toHaveBeenCalledOnce();
    rerender(<SaveBar dirtyCount={1} pending />);
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  });

  it('publishes its height for the toasts while it is there', () => {
    let resize = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(61);
    const published = () => document.documentElement.style.getPropertyValue('--oak-bottom-bar');
    const { unmount } = render(<SaveBar dirtyCount={1} />);
    expect(published()).toBe('61px');
    height.mockReturnValue(105);
    resize();
    expect(published()).toBe('105px');
    unmount();
    expect(published()).toBe('');
    vi.unstubAllGlobals();
  });

  it('keeps saving available on a form that creates something', () => {
    render(<SaveBar submitLabel="Create service" cancel={{ onClick: () => {} }} />);
    expect(screen.getByRole('button', { name: 'Create service' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});
