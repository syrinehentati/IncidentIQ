import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ResolvePanel from './ResolvePanel';
import { resolveTicket } from '../../services/api';
import { Ticket } from '../../types';

// Mocked so the test never loads axios or touches the network.
jest.mock('../../services/api', () => ({
  resolveTicket: jest.fn(),
}));
const mockResolve = resolveTicket as jest.Mock;

const ticket: Ticket = {
  ticket_id: 'TKT-1',
  title: 'Login fails',
  description: 'users blocked',
  severity: 'high',
  logs: ['ERR 401'],
  status: 'in_progress',
  analysis: {
    summary: 's',
    detected_language: 'English',
    root_cause: 'expired cert',
    resolution: ['Renew cert', 'Restart auth'],
    category: 'authentication',
    severity: 'high',
    similar_tickets: [],
  },
};

function renderPanel(onResolved = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ResolvePanel ticket={ticket} onCancel={jest.fn()} onResolved={onResolved} />
    </QueryClientProvider>
  );
  return { onResolved };
}

beforeEach(() => mockResolve.mockReset().mockResolvedValue({}));

test('prefills the AI steps and treats an unchanged fix as accepted', async () => {
  const { onResolved } = renderPanel();

  expect(screen.getByLabelText('Step 1')).toHaveValue('Renew cert');
  expect(screen.getByLabelText('Worked as suggested')).toBeChecked();

  fireEvent.click(screen.getByText('Mark resolved'));

  await waitFor(() => expect(onResolved).toHaveBeenCalled());
  expect(mockResolve).toHaveBeenCalledWith('TKT-1', {
    resolution: ['Renew cert', 'Restart auth'],
    root_cause: 'expired cert',
    category: 'authentication',
    outcome: 'accepted',
    add_to_knowledge_base: true,
  });
});

test('editing a step switches the outcome to "needed changes"', async () => {
  renderPanel();

  fireEvent.change(screen.getByLabelText('Step 1'), {
    target: { value: 'Restore private key' },
  });
  expect(screen.getByLabelText('Needed changes')).toBeChecked();

  fireEvent.click(screen.getByText('Mark resolved'));
  await waitFor(() => expect(mockResolve).toHaveBeenCalled());
  expect(mockResolve.mock.calls[0][1]).toMatchObject({
    resolution: ['Restore private key', 'Restart auth'],
    outcome: 'edited',
  });
});

test('an explicit choice overrides the automatic outcome', async () => {
  renderPanel();

  fireEvent.click(screen.getByLabelText('AI was wrong'));
  fireEvent.click(screen.getByLabelText('Save as a verified fix in the knowledge base'));
  fireEvent.click(screen.getByText('Mark resolved'));

  await waitFor(() => expect(mockResolve).toHaveBeenCalled());
  expect(mockResolve.mock.calls[0][1]).toMatchObject({
    outcome: 'rejected',
    add_to_knowledge_base: false,
  });
});

test('blank steps are dropped and an all-blank fix cannot be submitted', () => {
  renderPanel();

  fireEvent.click(screen.getByLabelText('Remove step 2'));
  fireEvent.change(screen.getByLabelText('Step 1'), { target: { value: '   ' } });

  expect(screen.getByText('Mark resolved')).toBeDisabled();
});

test('shows the server error when resolving fails', async () => {
  mockResolve.mockRejectedValue(new Error('Ticket TKT-1 not found'));
  renderPanel();

  fireEvent.click(screen.getByText('Mark resolved'));

  expect(await screen.findByText('Ticket TKT-1 not found')).toBeInTheDocument();
});
