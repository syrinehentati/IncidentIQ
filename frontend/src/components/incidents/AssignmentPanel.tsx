import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { assignTicket } from '../../services/api';
import { useDirectory, useGroups } from '../../hooks/useTeam';
import { useAuth } from '../../context/AuthContext';
import { DirectoryUser, Group, Ticket } from '../../types';

const select: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  fontSize: 13,
  fontFamily: 'inherit',
  minWidth: 0,
  flex: '1 1 180px',
};

/** Shows who owns a ticket and lets anyone with access route it. */
function AssignmentPanel({ ticket }: { ticket: Ticket }) {
  const queryClient = useQueryClient();
  const { user, isAdmin } = useAuth();
  const { groups, groupName } = useGroups();
  const { membersOf } = useDirectory();

  const [groupId, setGroupId] = useState(ticket.assigned_group_id ?? '');
  const [assigneeId, setAssigneeId] = useState(ticket.assignee_id ?? '');

  const mutation = useMutation({
    mutationFn: (payload: { assigned_group_id: string | null; assignee_id: string | null }) =>
      assignTicket(ticket.ticket_id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tickets'] }),
  });

  const suggested = ticket.suggested_group_id;
  const followsAi = !!suggested && suggested === ticket.assigned_group_id;
  const changed =
    groupId !== (ticket.assigned_group_id ?? '') ||
    assigneeId !== (ticket.assignee_id ?? '');
  const losesAccess =
    !isAdmin &&
    !!groupId &&
    !user?.groups.some((g) => g.id === groupId) &&
    ticket.created_by_id !== user?.id;

  const save = (gid: string, aid: string) =>
    mutation.mutate({ assigned_group_id: gid || null, assignee_id: aid || null });

  return (
    <div
      style={{
        marginBottom: 12,
        padding: 12,
        borderRadius: 10,
        border: '1px solid #e2e8f0',
        background: '#f8fafc',
        fontSize: 13,
      }}
    >
      <div style={{ marginBottom: 8, color: '#475569' }}>
        {suggested ? (
          followsAi ? (
            <>
              🤖 Routed by AI to <strong>{groupName(suggested)}</strong>
            </>
          ) : (
            <>
              🤖 AI suggested <strong>{groupName(suggested) ?? 'a deleted group'}</strong>
              {ticket.assigned_group_id ? ', reassigned by a person' : ''}
            </>
          )
        ) : (
          'No AI routing suggestion for this ticket'
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          aria-label="Assignment group"
          value={groupId}
          onChange={(e) => {
            setGroupId(e.target.value);
            setAssigneeId(''); // members differ per group
          }}
          style={select}
        >
          <option value="">Unassigned</option>
          {groups.map((g: Group) => (
            <option key={g.id} value={g.id}>
              {g.name}
              {g.id === suggested ? ' (AI suggestion)' : ''}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          value={assigneeId}
          disabled={!groupId}
          onChange={(e) => setAssigneeId(e.target.value)}
          style={select}
        >
          <option value="">Anyone in the group</option>
          {membersOf(groupId).map((p: DirectoryUser) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === user?.id ? ' (me)' : ''}
            </option>
          ))}
        </select>
        <button
          disabled={!changed || mutation.isPending}
          onClick={() => save(groupId, assigneeId)}
          style={{
            padding: '7px 14px',
            borderRadius: 8,
            border: 'none',
            background: '#0f172a',
            color: 'white',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
            opacity: !changed || mutation.isPending ? 0.5 : 1,
          }}
        >
          {mutation.isPending ? 'Saving…' : 'Save'}
        </button>
        {groupId && user?.groups.some((g) => g.id === groupId) && assigneeId !== user.id && (
          <button
            onClick={() => {
              setAssigneeId(user.id);
              save(groupId, user.id);
            }}
            style={{
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: 'white',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Assign to me
          </button>
        )}
      </div>

      {losesAccess && changed && (
        <p style={{ margin: '8px 0 0', color: '#92400e' }}>
          You’re not in this group, so the ticket will leave your queue once saved.
        </p>
      )}
      {mutation.isError && (
        <p role="alert" style={{ margin: '8px 0 0', color: '#be123c' }}>
          {(mutation.error as Error).message}
        </p>
      )}
    </div>
  );
}

export default AssignmentPanel;
