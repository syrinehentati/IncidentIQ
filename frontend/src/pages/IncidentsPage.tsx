import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addToKnowledgeBase, deleteTicket } from '../services/api';
import { useTickets } from '../hooks/useTickets';
import { Ticket, TicketStatus } from '../types';
import { STATUS_META, statusOf } from '../components/incidents/status';
import Skeleton from '../components/ui/Skeleton';
import ErrorCard from '../components/ui/ErrorCard';
import TicketTable from '../components/incidents/TicketTable';
import TicketDetailPanel from '../components/incidents/TicketDetailPanel';

function IncidentsPage() {
  const { data: tickets = [], isLoading, error, refetch } = useTickets();
  const queryClient = useQueryClient();

  // Store the id, not the ticket, so the panel always shows fresh data
  // (e.g. right after resolving).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = tickets.find((t: Ticket) => t.ticket_id === selectedId) ?? null;
  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'all'>('all');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      setDeletingId(id);
      return deleteTicket(id);
    },
    onSettled: () => setDeletingId(null),
    onSuccess: (_data, id) => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      if (selectedId === id) setSelectedId(null);
      setCheckedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
    onError: (err: Error) => {
      setActionError(err.message || 'Could not delete the incident.');
    },
  });

  const statusCounts = tickets.reduce(
    (acc: Record<string, number>, t: Ticket) => {
      acc[statusOf(t)] = (acc[statusOf(t)] || 0) + 1;
      return acc;
    },
    {}
  );

  const filteredTickets = tickets.filter((t: Ticket) => {
    if (statusFilter !== 'all' && statusOf(t) !== statusFilter) return false;
    const q = search.toLowerCase();
    return (
      t.ticket_id.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.analysis?.category?.toLowerCase().includes(q) ||
      t.analysis?.severity?.toLowerCase().includes(q) ||
      t.analysis?.detected_language?.toLowerCase().includes(q)
    );
  });

  function toggleCheck(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (checkedIds.size === filteredTickets.length) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(filteredTickets.map((t: Ticket) => t.ticket_id)));
    }
  }

  function handleSelect(ticket: Ticket) {
    setSelectedId(selectedId === ticket.ticket_id ? null : ticket.ticket_id);
  }

  async function handleAddToKB() {
    const toAdd = filteredTickets.filter(
      (t: Ticket) => checkedIds.has(t.ticket_id) && !addedIds.has(t.ticket_id)
    );

    if (!toAdd.length) return;

    setAdding(true);
    setActionError(null);

    const failed: string[] = [];

    for (const ticket of toAdd) {
      if (!ticket.analysis) continue;
      try {
        await addToKnowledgeBase({
          ticket_id: ticket.ticket_id,
          title: ticket.title,
          description: ticket.description,
          logs: ticket.logs,
          resolution: ticket.analysis.resolution,
          category: ticket.analysis.category,
          severity: ticket.analysis.severity,
          detected_language: ticket.analysis.detected_language,
        });
        setAddedIds((prev) => new Set(prev).add(ticket.ticket_id));
      } catch {
        failed.push(ticket.ticket_id);
      }
    }

    if (failed.length) {
      setActionError(
        `Could not add ${failed.length} of ${toAdd.length} to the knowledge base: ${failed.join(', ')}`
      );
    }

    setCheckedIds(new Set());
    setAdding(false);
    queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
  }

  async function handleDeleteSelected() {
    const ids = filteredTickets
      .filter((t: Ticket) => checkedIds.has(t.ticket_id))
      .map((t: Ticket) => t.ticket_id);

    if (!ids.length) return;

    setBulkDeleting(true);
    setActionError(null);

    const failed: string[] = [];

    for (const id of ids) {
      try {
        await deleteTicket(id);
      } catch {
        failed.push(id);
      }
    }

    if (failed.length) {
      setActionError(`Could not delete: ${failed.join(', ')}`);
    }

    setCheckedIds(new Set());
    setSelectedId(null);
    setBulkDeleting(false);
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
  }

  // ─── early returns ───────────────────────────────────────────

  if (isLoading) {
    return (
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton height={42} />
        <Skeleton height={42} />
        <Skeleton height={42} />
      </div>
    );
  }

  if (error) {
    return <ErrorCard message="Failed to load incidents." onRetry={refetch} />;
  }

  if (!tickets.length) {
    return (
      <div
        style={{
          padding: 40,
          textAlign: 'center',
          color: '#64748b',
          border: '1px dashed #cbd5e1',
          borderRadius: 16,
        }}
      >
        No incidents available
      </div>
    );
  }

  // ─── render ──────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* status filter */}
      <div role="tablist" aria-label="Filter by status" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((key) => {
          const active = statusFilter === key;
          const count = key === 'all' ? tickets.length : statusCounts[key] || 0;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(key)}
              style={{
                padding: '6px 12px',
                borderRadius: 999,
                border: `1px solid ${active ? '#0f172a' : '#e2e8f0'}`,
                background: active ? '#0f172a' : 'white',
                color: active ? 'white' : '#334155',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {key === 'all' ? 'All' : STATUS_META[key].label}{' '}
              <span style={{ opacity: 0.7 }}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* search bar */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search incidents..."
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid #e0e0e0',
            fontSize: 13,
          }}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            style={{
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid #e0e0e0',
              backgroundColor: 'white',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        )}
      </div>

      {/* action bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: 12,
          borderRadius: 12,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ fontSize: 13, color: '#64748b' }}>
          {checkedIds.size} selected
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={toggleSelectAll}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              background: 'white',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            {checkedIds.size === filteredTickets.length
              ? 'Deselect all'
              : 'Select all'}
          </button>

          {checkedIds.size > 0 && (
            <button
              onClick={handleDeleteSelected}
              disabled={bulkDeleting}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid #fecdd3',
                background: '#fff1f2',
                color: '#be123c',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                opacity: bulkDeleting ? 0.6 : 1,
              }}
            >
              {bulkDeleting ? 'Deleting…' : `Delete ${checkedIds.size}`}
            </button>
          )}

          <button
            onClick={handleAddToKB}
            disabled={adding}
            title="Saves the AI's suggested fix as an unverified reference. Resolve a ticket to save a verified fix instead."
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: 'none',
              background: '#0f172a',
              color: 'white',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              opacity: adding ? 0.6 : 1,
            }}
          >
            {adding ? 'Adding...' : 'Add to KB (unverified)'}
          </button>
        </div>
      </div>

      {/* action error */}
      {actionError && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: '#fff1f2',
            border: '1px solid #fecdd3',
            color: '#9f1239',
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span>{actionError}</span>
          <button
            onClick={() => setActionError(null)}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#9f1239',
              fontSize: 16,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* table */}
      <TicketTable
        tickets={filteredTickets}
        selectedId={selected?.ticket_id ?? null}
        checkedIds={checkedIds}
        addedIds={addedIds}
        onSelect={handleSelect}
        onCheck={toggleCheck}
        onDelete={(id) => deleteMutation.mutate(id)}
        deletingId={deletingId}
      />

      {/* detail panel */}
      {selected?.analysis && (
        <TicketDetailPanel
          key={selected.ticket_id}
          ticket={selected}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

export default IncidentsPage;