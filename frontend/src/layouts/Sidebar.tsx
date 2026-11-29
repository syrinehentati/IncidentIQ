import {
  LayoutDashboard,
  Search,
  Database,
  FolderOpen,
  Brain,
  Users,
  LogOut,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import type { Screen } from '../App';

interface Props {
  current: Screen;
  onChange: (screen: Screen) => void;
}

const items = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'analyze', label: 'Analyze', icon: Brain },
  { key: 'list', label: 'Incidents', icon: Search },
  { key: 'knowledge', label: 'Knowledge', icon: Database },
  { key: 'bulk', label: 'Bulk Ops', icon: FolderOpen },
] as const;

const adminItems = [{ key: 'team', label: 'Team', icon: Users }] as const;

export default function Sidebar({ current, onChange }: Props) {
  const { theme } = useTheme();
  const { user, isAdmin, signOut } = useAuth();
  const visible = isAdmin ? [...items, ...adminItems] : items;
  return (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        width: 260,
        minWidth: 260,
        height: '100vh',
        position: 'sticky',
        top: 0,
        borderRight: '1px solid #e5e7eb',
        padding: 24,
        background: theme === 'dark' ? '#111827' : '#ffffff',
      }}
    >
      {/* HEADER */}
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
          Incident AI
        </h2>
        <p style={{ marginTop: 4, fontSize: 13, color: '#64748b' }}>
          Intelligence Platform
        </p>
      </div>

      {/* NAV ITEMS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {visible.map((item) => {
          const Icon = item.icon;
          const active = current === item.key;

          return (
            <button
              key={item.key}
              onClick={() => onChange(item.key as Screen)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                border: 'none',
                borderRadius: 12,
                cursor: 'pointer',
                background: active ? '#0f172a' : 'transparent',
                color: active ? 'white' : '#334155',
                fontWeight: 500,
                transition: '0.2s ease',
              }}
            >
              <Icon size={18} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* SIGNED-IN USER */}
      {user && (
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 16,
            borderTop: '1px solid #e5e7eb',
            fontSize: 13,
          }}
        >
          <div style={{ fontWeight: 600 }}>{user.name}</div>
          <div style={{ color: '#64748b', margin: '2px 0 4px' }}>
            {user.role === 'admin' ? 'Admin · all groups' : 'Agent'}
          </div>
          {user.role !== 'admin' && (
            <div style={{ color: '#64748b', marginBottom: 8 }}>
              {user.groups.length
                ? user.groups.map((g) => g.name).join(', ')
                : 'No groups yet'}
            </div>
          )}
          <button
            onClick={() => signOut()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              border: '1px solid #e5e7eb',
              borderRadius: 8,
              background: 'transparent',
              cursor: 'pointer',
              color: '#334155',
              fontSize: 13,
            }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
