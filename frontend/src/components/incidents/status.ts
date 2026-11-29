import { ResolutionOutcome, Ticket, TicketStatus } from '../../types';

/** Tickets created before the workflow existed have no status: treat as open. */
export function statusOf(ticket: Ticket): TicketStatus {
  return ticket.status ?? 'open';
}

export const STATUS_META: Record<
  TicketStatus,
  { label: string; color: string; background: string }
> = {
  open: { label: 'Open', color: '#334155', background: '#f1f5f9' },
  in_progress: { label: 'In progress', color: '#1d4ed8', background: '#eff6ff' },
  resolved: { label: 'Resolved', color: '#15803d', background: '#f0fdf4' },
};

export const OUTCOME_META: Record<
  ResolutionOutcome,
  { label: string; description: string }
> = {
  accepted: {
    label: 'Worked as suggested',
    description: "The AI's steps fixed it without changes",
  },
  edited: {
    label: 'Needed changes',
    description: 'Right track, but the steps had to be adjusted',
  },
  rejected: {
    label: 'AI was wrong',
    description: "The AI's suggestion didn't help",
  },
};
