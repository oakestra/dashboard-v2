import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConfigErrorPage } from './ConfigErrorPage';

describe('ConfigErrorPage', () => {
  it.each([
    ['config', 'The dashboard is not configured correctly', 'API_URL', 'PRESET_URL'],
    ['preset', 'The deployment preset cannot be used', 'PRESET_URL', 'API_URL'],
  ] as const)('sends the operator to the file that is wrong (%s)', (step, title, names, not) => {
    render(<ConfigErrorPage step={step} message="the reason" />);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(names);
    expect(alert).not.toHaveTextContent(not);
    expect(alert).toHaveTextContent('the reason');
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });

  it('does not blame the configuration for any other error', () => {
    render(<ConfigErrorPage step="start" message="boom" />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('The dashboard could not start');
    expect(alert).not.toHaveTextContent(/config\.json|API_URL|PRESET_URL/);
  });
});
