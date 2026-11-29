import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTicketAnalysis } from '../hooks/useTicketAnalysis';
import { getAllTickets } from '../services/api';
import AnalysisResult from '../components/analyze/AnalysisResult';
import { useGroups } from '../hooks/useTeam';
import { Group } from '../types';

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #ddd',
  borderRadius: '6px',
  fontSize: '14px',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: '6px',
  fontWeight: 600,
  fontSize: '14px',
  color: '#333',
};

function AnalyzePage() {
  const [formData, setFormData] = useState({
    ticket_id: '',
    title: '',
    description: '',
    severity: 'medium',
    logs: '',
    temperature: 0.2,
    assigned_group_id: '',
  });
  const { groups } = useGroups();

  const [ticketIdError, setTicketIdError] = useState<string | null>(null);
  const [existingTicketIds, setExistingTicketIds] = useState<Set<string>>(
    new Set()
  );

  const ticketIdRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const logsRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const { result, loading, error, analyze } = useTicketAnalysis();

  // ─── effects ────────────────────────────────
  useEffect(() => {
    // fetch existing ticket ids on mount
    getAllTickets()
      .then((tickets) => {
        setExistingTicketIds(
          new Set(tickets.map((t) => t.ticket_id.trim().toUpperCase()))
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // auto focus ticket id on load
    ticketIdRef.current?.focus();
  }, []);

  useEffect(() => {
    // scroll to result and register new ticket id
    if (result) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth' });
      setExistingTicketIds((prev) => new Set(prev).add(result.ticket_id));
    }
  }, [result]);

  const handleSubmit = useCallback(() => {
    analyze({
      ...formData,
      assigned_group_id: formData.assigned_group_id || undefined,
      logs: formData.logs
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0),
    });
  }, [formData, analyze]);

  return (
    <div>
      {/* ticket id and severity row */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Ticket ID</label>
          <input
            ref={ticketIdRef}
            style={{
              ...inputStyle,
              borderColor: ticketIdError ? '#e74c3c' : '#ddd',
            }}
            placeholder="TKT-001"
            value={formData.ticket_id}
            onChange={(e) => {
              setFormData({ ...formData, ticket_id: e.target.value });
              // clear error as user types
              if (ticketIdError) setTicketIdError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (
                  existingTicketIds.has(formData.ticket_id.trim().toUpperCase())
                ) {
                  setTicketIdError('Ticket ID already exists');
                  return; // do not move to next field
                }
                titleRef.current?.focus();
              }
            }}
          />

          {/* show error below the field */}
          {ticketIdError && (
            <p
              style={{
                margin: '4px 0 0',
                fontSize: '12px',
                color: '#e74c3c',
              }}
            >
              {ticketIdError}
            </p>
          )}
        </div>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Severity</label>
          <select
            style={inputStyle}
            value={formData.severity}
            onChange={(e) =>
              setFormData({ ...formData, severity: e.target.value })
            }
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label style={labelStyle} htmlFor="assignment-group">
            Assignment group
          </label>
          <select
            id="assignment-group"
            style={inputStyle}
            value={formData.assigned_group_id}
            onChange={(e) =>
              setFormData({ ...formData, assigned_group_id: e.target.value })
            }
          >
            <option value="">Let AI route it</option>
            {groups.map((g: Group) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* title */}
      <div style={{ marginBottom: '1rem' }}>
        <label style={labelStyle}>Title</label>
        <input
          ref={titleRef}
          style={inputStyle}
          placeholder="Brief description of the issue"
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              descriptionRef.current?.focus();
            }
          }}
        />
      </div>

      {/* description */}
      <div style={{ marginBottom: '1rem' }}>
        <label style={labelStyle}>Description</label>
        <textarea
          ref={descriptionRef}
          style={{ ...inputStyle, height: '100px', resize: 'vertical' }}
          placeholder="Detailed description of the problem..."
          value={formData.description}
          onChange={(e) =>
            setFormData({ ...formData, description: e.target.value })
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
              e.preventDefault();
              logsRef.current?.focus();
            }
          }}
        />
      </div>

      {/* logs */}
      <div style={{ marginBottom: '1.5rem' }}>
        <label style={labelStyle}>
          Logs
          <span style={{ fontWeight: 400, color: '#999', marginLeft: '8px' }}>
            one log line per line · Ctrl+Enter to submit
          </span>
        </label>
        <textarea
          ref={logsRef}
          style={{
            ...inputStyle,
            height: '120px',
            resize: 'vertical',
            fontFamily: 'monospace',
            fontSize: '12px',
          }}
          placeholder={`2026-05-14 07:32:11 ERROR AuthService - JWT validation failed\n2026-05-14 07:32:12 WARN RateLimiter - 14 failed attempts`}
          value={formData.logs}
          onChange={(e) => setFormData({ ...formData, logs: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />
      </div>

      {/* temperature slider */}
      <div style={{ marginBottom: '1.5rem' }}>
        <label style={labelStyle}>
          AI Temperature
          <span style={{ fontWeight: 400, color: '#999', marginLeft: '8px' }}>
            {formData.temperature === 0
              ? 'fully deterministic'
              : formData.temperature <= 0.3
                ? 'consistent and precise'
                : formData.temperature <= 0.6
                  ? 'balanced'
                  : formData.temperature <= 0.8
                    ? 'creative'
                    : 'highly creative'}
          </span>
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <span style={{ fontSize: '12px', color: '#999' }}>0.0</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={formData.temperature}
            onChange={(e) =>
              setFormData({
                ...formData,
                temperature: parseFloat(e.target.value),
              })
            }
            style={{ flex: 1 }}
          />
          <span style={{ fontSize: '12px', color: '#999' }}>1.0</span>
          <span
            style={{
              minWidth: '32px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#2c3e50',
              textAlign: 'right',
            }}
          >
            {formData.temperature.toFixed(1)}
          </span>
        </div>
      </div>

      {/* submit button */}
      <button
        onClick={handleSubmit}
        disabled={loading}
        style={{
          width: '100%',
          padding: '12px',
          backgroundColor: loading ? '#bbb' : '#2c3e50',
          color: 'white',
          border: 'none',
          borderRadius: '6px',
          fontSize: '15px',
          fontWeight: 600,
          cursor: loading ? 'not-allowed' : 'pointer',
        }}
      >
        {loading ? 'Analyzing...' : 'Analyze Ticket'}
      </button>

      {/* error */}
      {error && (
        <div
          style={{
            marginTop: '1rem',
            padding: '12px',
            backgroundColor: '#fdecea',
            border: '1px solid #f5c6cb',
            borderRadius: '6px',
            color: '#c0392b',
            fontSize: '14px',
          }}
        >
          {error}
        </div>
      )}

      {/* result */}
      {result?.analysis && (
        <div ref={resultRef}>
          <AnalysisResult
            analysis={result.analysis}
            ticketData={{
              ticket_id: formData.ticket_id,
              title: formData.title,
              description: formData.description,
              logs: formData.logs
                .split('\n')
                .map((l) => l.trim())
                .filter((l) => l.length > 0),
            }}
          />
        </div>
      )}
    </div>
  );
}

export default AnalyzePage;
