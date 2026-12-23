import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Slider, StepSlider } from './slider';

describe('Slider', () => {
  it('puts the description and the error on the thumbs, which take the focus', () => {
    const { container } = render(
      <Slider
        defaultValue={[20, 70]}
        thumbLabel={['Minimum', 'Maximum']}
        aria-describedby="help"
        aria-invalid
      />,
    );
    const thumbs = screen.getAllByRole('slider');
    expect(thumbs).toHaveLength(2);
    for (const thumb of thumbs) {
      expect(thumb).toHaveAttribute('aria-describedby', 'help');
      expect(thumb).toHaveAttribute('aria-invalid', 'true');
    }
    const root = container.querySelector('[data-slot="slider"]');
    expect(root).not.toHaveAttribute('aria-describedby');
    expect(root).not.toHaveAttribute('aria-invalid');
  });

  it('passes both through a StepSlider', () => {
    render(
      <StepSlider
        label="Memory"
        steps={[1, 2]}
        value={1}
        onValueChange={() => {}}
        aria-describedby="help"
        aria-invalid
      />,
    );
    const thumb = screen.getByRole('slider', { name: 'Memory' });
    expect(thumb).toHaveAttribute('aria-describedby', 'help');
    expect(thumb).toHaveAttribute('aria-invalid', 'true');
  });
});
