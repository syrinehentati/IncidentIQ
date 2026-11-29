import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ticket } from '../../types';
import { updateTicketStatus } from '../../services/api';
import AnalysisResult from '../analyze/AnalysisResult';
import ResolvePanel from './ResolvePanel';
import AssignmentPanel from './AssignmentPanel';
import { OUTCOME_META, STATUS_META, statusOf } from './status';

interface Props {
  ticket: Ticket;
  onClose: () => void;
}

const actionButton = (primary = false): React.CSSProperties => ({
  padding: '6px 14px',
  borderRadius: 8,
  border: primary ? 'none' : '1px solid #e2e8f0',
  background: primary ? '#0f172a' : 'white',
  color: primary ? 'white' : '#334155',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});

function TicketDetailPanel({ ticket, onClose }: Props) {
  const queryClient = useQueryClient();
  const [resolving, setResolving] = useState(false);
  const status = statusOf(ticket);
  const meta = STATUS_META[status];

  const statusMutation = useMutation({
    mutationFn: (next: 'open' | 'in_progress') =>
      updateTicketStatus(ticket.ticket_id, next),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tickets'] }),
  });

  if (!ticket.analysis) return null;

  return (
    <div
      style={{
        padding: 16,
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        background: 'white',
      }}
    >
      {/* header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 12,
        }}
      >
        <div>
          <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>
            {ticket.ticket_id} — {ticket.title}
          </h3>
          <span
            style={{
              padding: '2px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              color: meta.color,
              background: meta.background,
            }}
          >
            {meta.label}
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontSize: 18,
            color: '#94a3b8',
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>

      <AssignmentPanel ticket={ticket} />

      {/* workflow actions */}
      {!resolving && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {status === 'open' && (
            <button
              style={actionButton()}
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate('in_progress')}
            >
              Start working
            </button>
          )}
          {status === 'in_progress' && (
            <button
              style={actionButton()}
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate('open')}
            >
              Move back to open
            </button>
          )}
          {status !== 'resolved' && (
            <button style={actionButton(true)} onClick={() => setResolving(true)}>
              Resolve…
            </button>
          )}
          {status === 'resolved' && (
            <button
              style={actionButton()}
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate('open')}
            >
              Reopen
            </button>
          )}
        </div>
      )}
      {statusMutation.isError && (
        <p style={{ margin: '0 0 12px', fontSize: 13, color: '#be123c' }}>
          {(statusMutation.error as Error).message}
        </p>
      )}

      {/* verified resolution */}
      {status === 'resolved' && ticket.verified_resolution && (
        <div
          style={{
            marginBottom: 16,
            padding: 14,
            borderRadius: 10,
            border: '1px solid #bbf7d0',
            background: '#f7fef9',
            fontSize: 14,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 8,
            }}
          >
            <strong>✓ Verified fix</strong>
            <span style={{ fontSize: 12, color: '#475569' }}>
              {ticket.resolution_outcome &&
                `AI suggestion: ${OUTCOME_META[ticket.resolution_outcome].label.toLowerCase()}`}
              {ticket.resolved_at &&
                ` · resolved ${new Date(ticket.resolved_at).toLocaleDateString()}`}
            </span>
          </div>
          {ticket.verified_root_cause && (
            <p style={{ margin: '0 0 8px', color: '#334155' }}>
              <b>Root cause:</b> {ticket.verified_root_cause}
            </p>
          )}
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
            {ticket.verified_resolution.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {resolving && (
        <ResolvePanel
          ticket={ticket}
          onCancel={() => setResolving(false)}
          onResolved={() => setResolving(false)}
        />
      )}

      <h4
        style={{
          margin: '16px 0 0',
          fontSize: 12,
          color: '#64748b',
          textTransform: 'uppercase',
          letterSpacing: 0.3,
        }}
      >
        AI analysis
      </h4>
      <AnalysisResult analysis={ticket.analysis} />
    </div>
  );
}

export default TicketDetailPanel;
