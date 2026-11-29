import React, { useMemo } from 'react';
import { useDashboardStats } from '../hooks/useDashboard';
import { Ticket } from '../types';
import {
  CategoryChart,
  OutcomeByContextChart,
  SeverityChart,
  SimilarityChart,
  TimelineChart,
} from '../components/ui/charts';
function Badge({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div
      style={{
        flex: '1 1 160px',
        padding: 16,
        borderRadius: 12,
        background: '#ffffff',
        border: '1px solid #e5e7eb',
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>{label}</p>
      <h2 style={{ margin: '6px 0 0', fontSize: 20 }}>{value}</h2>
      {hint && (
        <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
          {hint}
        </p>
      )}
    </div>
  );
}

export default function DashboardPage() {
 const { tickets, kbCount, kbVerified, isLoading } = useDashboardStats();
  const stats = useMemo(() => {
    const total = tickets.length;
    const critical = tickets.filter(
      (t: Ticket) => t.analysis?.severity === 'critical'
    ).length;

    const categories: Record<string, number> = {};
    tickets.forEach((t:Ticket) => {
      const c = t.analysis?.category || 'unknown';
      categories[c] = (categories[c] || 0) + 1;
    });

    const topCategory =
      Object.entries(categories).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';

    const active = tickets.filter(
      (t: Ticket) => (t.status ?? 'open') !== 'resolved'
    ).length;
    const withOutcome = tickets.filter((t: Ticket) => t.resolution_outcome);
    const accepted = withOutcome.filter(
      (t: Ticket) => t.resolution_outcome === 'accepted'
    ).length;
    const acceptance = withOutcome.length
      ? `${Math.round((accepted / withOutcome.length) * 100)}%`
      : '—';

    // Routing accuracy: of resolved tickets the AI routed, how many stayed in
    // the group it picked (i.e. nobody had to reassign them).
    const routed = tickets.filter(
      (t: Ticket) => t.status === 'resolved' && t.suggested_group_id
    );
    const routedRight = routed.filter(
      (t: Ticket) => t.assigned_group_id === t.suggested_group_id
    ).length;
    const routing = routed.length
      ? `${Math.round((routedRight / routed.length) * 100)}%`
      : '—';

    return {
      routing,
      routedCount: routed.length,
      total,
      critical,
      topCategory,
      active,
      acceptance,
      resolved: withOutcome.length,
    };
  }, [tickets]);

if (isLoading) return (
  <p style={{ color: '#666', textAlign: 'center', padding: '2rem' }}>
    Loading dashboard...
  </p>
);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* KPI ROW */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Badge
          label="Active Incidents"
          value={stats.active}
          hint={`${stats.total} total · ${stats.critical} critical`}
        />
        <Badge
          label="AI Fix Worked As-Is"
          value={stats.acceptance}
          hint={
            stats.resolved
              ? `across ${stats.resolved} resolved`
              : 'resolve tickets to measure'
          }
        />
        <Badge
          label="Verified Fixes"
          value={kbVerified}
          hint={`of ${kbCount} knowledge base entries`}
        />
        <Badge
          label="AI Routing Accuracy"
          value={stats.routing}
          hint={
            stats.routedCount
              ? `kept in the AI's group, of ${stats.routedCount} resolved`
              : 'resolve AI-routed tickets to measure'
          }
        />
        <Badge label="Top Category" value={stats.topCategory} />
      </div>

      <OutcomeByContextChart tickets={tickets} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <CategoryChart tickets={tickets} />
        <SeverityChart tickets={tickets} />
        <TimelineChart tickets={tickets} />
        <SimilarityChart tickets={tickets} />
      </div>
      {/* INSIGHT PANEL */}
      <div
        style={{
          padding: 20,
          borderRadius: 12,
          background: '#ffffff',
          border: '1px solid #e5e7eb',
        }}
      >
        <h3 style={{ marginTop: 0 }}>System Insights</h3>

        <p style={{ color: '#64748b' }}>
          • AI is currently analyzing multilingual incidents
          <br />
          • Knowledge base improves future predictions
          <br />• Critical incidents require immediate attention
        </p>
      </div>

      {/* RECENT TICKETS */}
      <div
        style={{
          padding: 20,
          borderRadius: 12,
          background: '#ffffff',
          border: '1px solid #e5e7eb',
        }}
      >
        <h3 style={{ marginTop: 0 }}>Recent Activity</h3>

        {tickets.slice(0, 5).map((t: Ticket) => (
          <div
            key={t.ticket_id}
            style={{
              padding: 10,
              borderBottom: '1px solid #f1f5f9',
              fontSize: 13,
            }}
          >
            <b>{t.ticket_id}</b> — {t.title}
            <span style={{ float: 'right', color: '#64748b' }}>
              {t.analysis?.severity || 'pending'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
