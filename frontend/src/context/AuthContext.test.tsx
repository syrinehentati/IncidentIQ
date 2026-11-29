import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './AuthContext';
import { getMe, logout } from '../services/api';
import { User } from '../types';

jest.mock('../services/api', () => ({
  getMe: jest.fn(),
  logout: jest.fn(),
}));

const ada: User = {
  id: 'u1',
  email: 'ada@x.io',
  name: 'Ada',
  role: 'agent',
  groups: [],
  created_at: '',
};

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  if (auth.isLoading) return <p>loading</p>;
  return <p>{auth.user ? `signed in as ${auth.user.name}` : 'signed out'}</p>;
}

function renderWithAuth(client = new QueryClient()) {
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>
  );
  return client;
}

beforeEach(() => {
  (getMe as jest.Mock).mockResolvedValue(null);
  (logout as jest.Mock).mockResolvedValue({ ok: true });
});

test('signing in switches the app to the signed-in user', async () => {
  renderWithAuth();
  await screen.findByText('signed out');

  act(() => auth.signedIn(ada));

  expect(await screen.findByText('signed in as Ada')).toBeInTheDocument();
});

test('signing in drops data cached for a previous user', async () => {
  const client = renderWithAuth();
  await screen.findByText('signed out');
  client.setQueryData(['tickets'], [{ ticket_id: 'SECRET' }]);

  act(() => auth.signedIn(ada));

  await screen.findByText('signed in as Ada');
  expect(client.getQueryData(['tickets'])).toBeUndefined();
});

test('signing out returns to the signed-out state', async () => {
  (getMe as jest.Mock).mockResolvedValue(ada);
  renderWithAuth();
  await screen.findByText('signed in as Ada');

  await act(() => auth.signOut());

  expect(await screen.findByText('signed out')).toBeInTheDocument();
  expect(logout).toHaveBeenCalled();
});

test('a 401 anywhere in the app signs the user out', async () => {
  (getMe as jest.Mock).mockResolvedValue(ada);
  renderWithAuth();
  await screen.findByText('signed in as Ada');

  act(() => {
    window.dispatchEvent(new CustomEvent('app:unauthorized'));
  });

  expect(await screen.findByText('signed out')).toBeInTheDocument();
});
