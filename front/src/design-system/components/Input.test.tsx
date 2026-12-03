import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../ThemeProvider';
import { Input } from './Input';

describe('Input', () => {
  afterEach(cleanup);

  it('associates visible Email and Password labels with generated input IDs', () => {
    render(
      <ThemeProvider>
        <Input label="Email" type="email" autoComplete="email" />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
        />
      </ThemeProvider>,
    );

    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Password');

    expect(email).toHaveAttribute('id');
    expect(password).toHaveAttribute('id');
    expect(email.id).not.toBe(password.id);
    expect(screen.getByText('Email').closest('label')).toHaveAttribute(
      'for',
      email.id,
    );
    expect(screen.getByText('Password').closest('label')).toHaveAttribute(
      'for',
      password.id,
    );
  });

  it('uses an explicit ID to associate the Project name label', () => {
    render(
      <ThemeProvider>
        <Input id="project-name" label="Project name" />
      </ThemeProvider>,
    );

    expect(screen.getByLabelText('Project name')).toHaveAttribute(
      'id',
      'project-name',
    );
    expect(screen.getByText('Project name').closest('label')).toHaveAttribute(
      'for',
      'project-name',
    );
  });
});
