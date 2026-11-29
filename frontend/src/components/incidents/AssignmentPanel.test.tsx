import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AssignmentPanel from './AssignmentPanel';
import { assignTicket, getDirectory, getGroups } from '../../services/api';
import { Ticket } from '../../types';

const NET = 'g-net';
const AUTH = 'g-auth';

// CRA resets mock implementations before each test, so they are set in beforeEach.
jest.mock('../../services/api', () => ({
  assignTicket: jest.fn(),
  getGroups: jest.fn(),
  getDirectory: jest.fn(),
}));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-noor', name: 'Noor', role: 'agent', groups: [{ id: 'g-net', name: 'Connectivity' }] },
    isAdmin: false,
  }),
}));

const mockAssign = assignTicket as jest.Mock;

const ticket = (extra: Partial<Ticket> = {}): Ticket => ({
  ticket_id: 'TKT-1',
  title: 't',
  description: 'd',
  severity: 'high',
  logs: [],
  assigned_group_id: NET,
  suggested_group_id: NET,
  assignee_id: null,
  created_by_id: 'u-other',
  ...extra,
});

function renderPanel(t: Ticket) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AssignmentPanel ticket={t} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  mockAssign.mockResolvedValue({});
  (getGroups as jest.Mock).mockResolvedValue([
    { id: NET, name: 'Connectivity', description: '' },
    { id: AUTH, name: 'Identity', description: '' },
  ]);
  (getDirectory as jest.Mock).mockResolvedValue([
    { id: 'u-noor', name: 'Noor', group_ids: [NET] },
    { id: 'u-kai', name: 'Kai', group_ids: [NET] },
    { id: 'u-sam', name: 'Sam', group_ids: [AUTH] },
  ]);
});

test('says when the AI routed the ticket', async () => {
  renderPanel(ticket());
  expect(await screen.findByText(/Routed by AI to/)).toBeInTheDocument();
  expect(await screen.findByText('Connectivity', { selector: 'strong' })).toBeInTheDocument();
});

test('says when a person overrode the AI', async () => {
  renderPanel(ticket({ assigned_group_id: AUTH }));
  expect(await screen.findByText(/AI suggested/)).toBeInTheDocument();
  expect(screen.getByText(/reassigned by a person/)).toBeInTheDocument();
});

test('only offers members of the chosen group as assignees', async () => {
  renderPanel(ticket());
  await screen.findByRole('option', { name: 'Noor (me)' });
  const assignee = screen.getByLabelText('Assignee');
  const names = Array.from(assignee.querySelectorAll('option')).map((o) => o.textContent);
  expect(names).toEqual(['Anyone in the group', 'Noor (me)', 'Kai']);
});

test('"Assign to me" saves immediately', async () => {
  renderPanel(ticket());
  fireEvent.click(await screen.findByText('Assign to me'));
  await waitFor(() =>
    expect(mockAssign).toHaveBeenCalledWith('TKT-1', {
      assigned_group_id: NET,
      assignee_id: 'u-noor',
    })
  );
});

test('warns before moving a ticket out of the agent’s own groups', async () => {
  renderPanel(ticket());
  await screen.findByRole('option', { name: 'Identity' });

  fireEvent.change(screen.getByLabelText('Assignment group'), { target: { value: AUTH } });

  expect(screen.getByText(/leave your queue/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect(mockAssign).toHaveBeenCalledWith('TKT-1', {
      assigned_group_id: AUTH,
      assignee_id: null,
    })
  );
});
