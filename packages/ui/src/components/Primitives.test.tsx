import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Pill } from './Pill';
import { SectionHeader } from './SectionHeader';
import { Stepper } from './Stepper';
import { Surface } from './Surface';

describe('Button', () => {
  it('renders children and forwards click events', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders a spinner and sets aria-busy while loading', () => {
    render(<Button loading>Save</Button>);
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toBeDisabled();
  });

  it('disables when both disabled and loading', () => {
    render(<Button disabled>Save</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('applies variant + size classes', () => {
    render(<Button variant="weather" size="lg">Go</Button>);
    const btn = screen.getByRole('button');
    expect(btn.className).toContain('bg-weather');
    expect(btn.className).toContain('h-12');
  });

  it('hides the right icon while loading (replaces left with spinner)', () => {
    render(
      <Button loading rightIcon={<span data-testid="r">→</span>}>
        Submit
      </Button>,
    );
    expect(screen.queryByTestId('r')).not.toBeInTheDocument();
  });
});

describe('Pill', () => {
  it('renders the text', () => {
    render(<Pill>Active</Pill>);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('applies the tone class', () => {
    const { container } = render(<Pill tone="success">OK</Pill>);
    expect(container.firstChild?.firstChild).toBeDefined();
    expect((container.firstChild as HTMLElement).className).toContain('bg-success/15');
  });
});

describe('Surface', () => {
  it('renders children inside a tiered container', () => {
    render(
      <Surface tier="2">
        <span>inside</span>
      </Surface>,
    );
    expect(screen.getByText('inside')).toBeInTheDocument();
  });

  it('respects radius prop on className', () => {
    const { container } = render(<Surface radius="2xl">x</Surface>);
    expect((container.firstChild as HTMLElement).className).toContain('rounded-2xl');
  });

  it('flips to interactive (cursor-pointer) when interactive=true', () => {
    const { container } = render(<Surface interactive>x</Surface>);
    expect((container.firstChild as HTMLElement).className).toContain('cursor-pointer');
  });
});

describe('SectionHeader', () => {
  it('renders title and eyebrow', () => {
    render(<SectionHeader title="Hourly" eyebrow="Now" />);
    expect(screen.getByRole('heading', { name: 'Hourly' })).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
  });

  it('renders the action slot when provided', () => {
    render(
      <SectionHeader
        title="Daily"
        action={<button>refresh</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'refresh' })).toBeInTheDocument();
  });
});

describe('Stepper', () => {
  it('renders a list with one item per step', () => {
    render(<Stepper count={3} current={1} />);
    expect(screen.getByRole('list')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('marks the active step with aria-current', () => {
    render(<Stepper count={3} current={1} />);
    const items = screen.getAllByRole('listitem');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).not.toHaveAttribute('aria-current');
    expect(items[2]).not.toHaveAttribute('aria-current');
  });
});

describe('EmptyState', () => {
  it('renders icon, title, description, and action', () => {
    render(
      <EmptyState
        icon={<span data-testid="icon">★</span>}
        title="Nothing here"
        description="Try adding a place"
        action={<button>Add</button>}
      />,
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(screen.getByText('Try adding a place')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('omits description when not provided', () => {
    render(
      <EmptyState
        icon={<span>★</span>}
        title="Empty"
      />,
    );
    expect(screen.getByRole('heading', { name: 'Empty' })).toBeInTheDocument();
  });
});
