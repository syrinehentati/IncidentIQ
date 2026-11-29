import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginPage from './LoginPage';
import { demoLogin, getDemoPersonas, login } from '../services/api';

jest.mock('../services/api', () => ({
  login: jest.fn(),
  demoLogin: jest.fn(),
  getDemoPersonas: jest.fn(),
}));

const mockSignedIn = jest.fn();
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ signedIn: mockSignedIn }),
}));

const user = { id: 'u1', email: 'a@x.io', name: 'Ada', role: 'agent', groups: [] };

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <LoginPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (getDemoPersonas as jest.Mock).mockResolvedValue([]);
});

test('signs in with email and password', async () => {
  (login as jest.Mock).mockResolvedValue(user);
  renderPage();

  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@x.io' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() => expect(mockSignedIn).toHaveBeenCalled());
  expect(login).toHaveBeenCalledWith('a@x.io', 'secret123');
  expect(mockSignedIn.mock.calls[0][0]).toEqual(user);
});

test('shows the server error on a failed sign-in', async () => {
  (login as jest.Mock).mockRejectedValue(new Error('Invalid email or password'));
  renderPage();

  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@x.io' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope-nope' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  expect(mockSignedIn).not.toHaveBeenCalled();
});

test('hides the demo section when demo mode is off', async () => {
  renderPage();
  await waitFor(() => expect(getDemoPersonas).toHaveBeenCalled());
  expect(screen.queryByText('Try the demo')).not.toBeInTheDocument();
});

test('one-click demo personas sign in without a password', async () => {
  (getDemoPersonas as jest.Mock).mockResolvedValue([
    { key: 'connectivity', name: 'Noor Connectivity', role: 'agent', groups: [], blurb: 'Agent' },
  ]);
  (demoLogin as jest.Mock).mockResolvedValue(user);
  renderPage();

  fireEvent.click(await screen.findByText('Noor Connectivity'));

  await waitFor(() => expect(mockSignedIn).toHaveBeenCalled());
  expect(demoLogin).toHaveBeenCalledWith('connectivity');
});
