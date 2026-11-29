import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { resolveTicket } from '../../services/api';
import { ResolutionOutcome, Ticket } from '../../types';
import { OUTCOME_META } from './status';

const CATEGORIES = [
  'authentication',
  'performance',
  'network',
  'crash',
  'configuration',
  'other',
];

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  fontSize: 13,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  margin: '0 0 6px',
  fontSize: 12,
  fontWeight: 600,
  color: '#475569',
  textTransform: 'uppercase',
  letterSpacing: 0.3,
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

interface Props {
  ticket: Ticket;
  onCancel: () => void;
  onResolved: () => void;
}

/**
 * Captures the fix that actually worked. Prefilled with the AI's suggestion so
 * "it worked" is one click, and edits are recorded as feedback on the AI.
 */
function ResolvePanel({ ticket, onCancel, onResolved }: Props) {
  const queryClient = useQueryClient();
  const suggested = ticket.analysis?.resolution ?? [];

  const [steps, setSteps] = useState<string[]>(
    suggested.length ? [...suggested] : ['']
  );
  const [rootCause, setRootCause] = useState(
    ticket.analysis?.root_cause ?? ''
  );
  const [category, setCategory] = useState(
    ticket.analysis?.category ?? 'other'
  );
  const [explicitOutcome, setExplicitOutcome] =
    useState<ResolutionOutcome | null>(null);
  const [addToKb, setAddToKb] = useState(true);

  const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);

  const stepsChanged =
    suggested.length !== cleanSteps.length ||
    suggested.some((s, i) => norm(s) !== norm(cleanSteps[i]));

  const inferred: ResolutionOutcome = stepsChanged ? 'edited' : 'accepted';
  const outcome = explicitOutcome ?? inferred;

  const mutation = useMutation({
    mutationFn: () =>
      resolveTicket(ticket.ticket_id, {
        resolution: cleanSteps,
        root_cause: rootCause.trim() || undefined,
        category,
        outcome,
        add_to_knowledge_base: addToKb,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      onResolved();
    },
  });

  function updateStep(i: number, value: string) {
    setSteps((prev) => prev.map((s, j) => (j === i ? value : s)));
  }

  return (
    <div
      style={{
        marginTop: 16,
        padding: 16,
        borderRadius: 10,
        border: '1px solid #bbf7d0',
        background: '#f7fef9',
      }}
    >
      <h4 style={{ margin: '0 0 4px', fontSize: 15 }}>Resolve incident</h4>
      <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b' }}>
        Record what actually fixed it. This becomes a verified entry that
        future analyses learn from.
      </p>

      {/* steps */}
      <span style={labelStyle}>Steps that fixed it</span>
      <ol style={{ margin: '0 0 8px', paddingLeft: 20 }}>
        {steps.map((step, i) => (
          <li key={i} style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                aria-label={`Step ${i + 1}`}
                style={inputStyle}
                value={step}
                onChange={(e) => updateStep(i, e.target.value)}
              />
              <button
                type="button"
                onClick={() =>
                  setSteps((prev) =>
                    prev.length > 1 ? prev.filter((_, j) => j !== i) : ['']
                  )
                }
                aria-label={`Remove step ${i + 1}`}
                style={{
                  border: '1px solid #e2e8f0',
                  background: 'white',
                  borderRadius: 6,
                  padding: '0 10px',
                  cursor: 'pointer',
                  color: '#94a3b8',
                }}
              >
                ×
              </button>
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => setSteps((prev) => [...prev, ''])}
        style={{
          marginBottom: 16,
          border: 'none',
          background: 'transparent',
          color: '#2563eb',
          cursor: 'pointer',
          fontSize: 13,
          padding: 0,
        }}
      >
        + Add step
      </button>

      {/* root cause + category */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <label style={{ flex: '3 1 260px' }}>
          <span style={labelStyle}>Actual root cause</span>
          <textarea
            style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
            value={rootCause}
            onChange={(e) => setRootCause(e.target.value)}
          />
        </label>
        <label style={{ flex: '1 1 160px' }}>
          <span style={labelStyle}>Category</span>
          <select
            style={inputStyle}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* outcome */}
      <fieldset style={{ border: 'none', padding: 0, margin: '0 0 16px' }}>
        <legend style={labelStyle}>Did the AI's suggestion work?</legend>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(OUTCOME_META) as ResolutionOutcome[]).map((key) => {
            const active = outcome === key;
            return (
              <label
                key={key}
                title={OUTCOME_META[key].description}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 999,
                  border: `1px solid ${active ? '#0f172a' : '#cbd5e1'}`,
                  background: active ? '#0f172a' : 'white',
                  color: active ? 'white' : '#334155',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="outcome"
                  value={key}
                  checked={active}
                  onChange={() => setExplicitOutcome(key)}
                  style={{ margin: 0 }}
                />
                {OUTCOME_META[key].label}
              </label>
            );
          })}
        </div>
        {!explicitOutcome && (
          <p style={{ margin: '6px 0 0', fontSize: 12, color: '#64748b' }}>
            Picked automatically because you{' '}
            {stepsChanged ? 'changed the steps' : "kept the AI's steps"}.
          </p>
        )}
      </fieldset>

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          marginBottom: 16,
        }}
      >
        <input
          type="checkbox"
          checked={addToKb}
          onChange={(e) => setAddToKb(e.target.checked)}
        />
        Save as a verified fix in the knowledge base
      </label>

      {mutation.isError && (
        <p style={{ margin: '0 0 12px', fontSize: 13, color: '#be123c' }}>
          {(mutation.error as Error).message}
        </p>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending || cleanSteps.length === 0}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: '#15803d',
            color: 'white',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
            opacity: mutation.isPending || cleanSteps.length === 0 ? 0.6 : 1,
          }}
        >
          {mutation.isPending ? 'Saving…' : 'Mark resolved'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: '1px solid #e2e8f0',
            background: 'white',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default ResolvePanel;
