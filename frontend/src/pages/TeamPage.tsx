import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
  createGroup,
  createUser,
  deleteGroup,
  deleteUser,
  getUsers,
  updateUser,
} from '../services/api';
import { useGroups } from '../hooks/useTeam';
import { useAuth } from '../context/AuthContext';
import { Role, User } from '../types';

const card: React.CSSProperties = {
  padding: 20,
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  background: 'white',
};

const input: React.CSSProperties = {
  padding: '8px 10px',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  fontSize: 13,
  fontFamily: 'inherit',
  minWidth: 0,
};

const button = (primary = false): React.CSSProperties => ({
  padding: '8px 14px',
  borderRadius: 8,
  border: primary ? 'none' : '1px solid #e2e8f0',
  background: primary ? '#0f172a' : 'white',
  color: primary ? 'white' : '#334155',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});

function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: '#be123c' }}>
      {(error as Error).message}
    </p>
  );
}

export default function TeamPage() {
  const queryClient = useQueryClient();
  const { user: me } = useAuth();
  const { groups } = useGroups();
  const users = useQuery({ queryKey: ['users'], queryFn: getUsers });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    queryClient.invalidateQueries({ queryKey: ['groups'] });
    queryClient.invalidateQueries({ queryKey: ['directory'] });
  };

  // ─── groups ──────────────────────────────────────────────────────
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const addGroup = useMutation({
    mutationFn: () => createGroup(groupName, groupDesc),
    onSuccess: () => {
      setGroupName('');
      setGroupDesc('');
      refresh();
    },
  });
  const removeGroup = useMutation({ mutationFn: deleteGroup, onSuccess: refresh });

  // ─── users ───────────────────────────────────────────────────────
  const emptyUser = {
    name: '',
    email: '',
    password: '',
    role: 'agent' as Role,
    group_ids: [] as string[],
  };
  const [draft, setDraft] = useState(emptyUser);
  const addUser = useMutation({
    mutationFn: () => createUser(draft),
    onSuccess: () => {
      setDraft(emptyUser);
      refresh();
    },
  });
  const editUser = useMutation({
    mutationFn: ({ id, ...payload }: { id: string; role?: Role; group_ids?: string[] }) =>
      updateUser(id, payload),
    onSuccess: refresh,
  });
  const removeUser = useMutation({ mutationFn: deleteUser, onSuccess: refresh });

  function toggleGroup(user: User, groupId: string) {
    const ids = user.groups.map((g) => g.id);
    editUser.mutate({
      id: user.id,
      group_ids: ids.includes(groupId)
        ? ids.filter((id) => id !== groupId)
        : [...ids, groupId],
    });
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* GROUPS */}
      <section style={card} aria-labelledby="groups-heading">
        <h2 id="groups-heading" style={{ margin: '0 0 4px', fontSize: 18 }}>
          Assignment groups
        </h2>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b' }}>
          Members of a group see its tickets. The description tells the AI what
          the group handles when it routes new tickets.
        </p>

        <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
          {groups.map((g) => (
            <div
              key={g.id}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                padding: '10px 12px',
                borderRadius: 8,
                background: '#f8fafc',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 14 }}>{g.name}</strong>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  {g.description || 'No description'}
                </div>
              </div>
              <button
                aria-label={`Delete group ${g.name}`}
                title="Delete group (its tickets become unassigned)"
                onClick={() => removeGroup.mutate(g.id)}
                style={{ ...button(), padding: 6, border: 'none', background: 'transparent', color: '#94a3b8' }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {groups.length === 0 && (
            <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>No groups yet.</p>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addGroup.mutate();
          }}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
        >
          <input
            aria-label="Group name"
            placeholder="Group name"
            required
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            style={{ ...input, flex: '1 1 160px' }}
          />
          <input
            aria-label="What the group handles"
            placeholder="What it handles (used for AI routing)"
            value={groupDesc}
            onChange={(e) => setGroupDesc(e.target.value)}
            style={{ ...input, flex: '3 1 260px' }}
          />
          <button type="submit" style={button(true)} disabled={addGroup.isPending}>
            Add group
          </button>
        </form>
        <ErrorText error={addGroup.error || removeGroup.error} />
      </section>

      {/* USERS */}
      <section style={card} aria-labelledby="users-heading">
        <h2 id="users-heading" style={{ margin: '0 0 16px', fontSize: 18 }}>
          Users
        </h2>

        <div style={{ overflowX: 'auto', marginBottom: 16 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: 8 }}>Name</th>
                <th style={{ padding: 8 }}>Role</th>
                {groups.map((g) => (
                  <th key={g.id} style={{ padding: 8, whiteSpace: 'nowrap' }}>
                    {g.name}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {(users.data ?? []).map((u: User) => {
                const isMe = u.id === me?.id;
                return (
                  <tr key={u.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                    <td style={{ padding: 8 }}>
                      <div style={{ fontWeight: 600 }}>
                        {u.name} {isMe && <span style={{ color: '#64748b' }}>(you)</span>}
                      </div>
                      <div style={{ color: '#64748b' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: 8 }}>
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={isMe}
                        onChange={(e) =>
                          editUser.mutate({ id: u.id, role: e.target.value as Role })
                        }
                        style={input}
                      >
                        <option value="agent">agent</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    {groups.map((g) => (
                      <td key={g.id} style={{ padding: 8, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          aria-label={`${u.name} in ${g.name}`}
                          checked={u.groups.some((ug: { id: string }) => ug.id === g.id)}
                          onChange={() => toggleGroup(u, g.id)}
                        />
                      </td>
                    ))}
                    <td style={{ padding: 8 }}>
                      {!isMe && (
                        <button
                          aria-label={`Delete ${u.name}`}
                          onClick={() => removeUser.mutate(u.id)}
                          style={{ ...button(), padding: 6, border: 'none', background: 'transparent', color: '#94a3b8' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ErrorText error={users.error || editUser.error || removeUser.error} />

        <h3 style={{ margin: '8px 0', fontSize: 15 }}>Add a user</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addUser.mutate();
          }}
          style={{ display: 'grid', gap: 8 }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              aria-label="Name"
              placeholder="Name"
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              style={{ ...input, flex: '1 1 140px' }}
            />
            <input
              aria-label="Email"
              type="email"
              placeholder="Email"
              required
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              style={{ ...input, flex: '1 1 180px' }}
            />
            <input
              aria-label="Initial password"
              type="password"
              placeholder="Initial password (8+ chars)"
              required
              minLength={8}
              autoComplete="new-password"
              value={draft.password}
              onChange={(e) => setDraft({ ...draft, password: e.target.value })}
              style={{ ...input, flex: '1 1 180px' }}
            />
            <select
              aria-label="Role"
              value={draft.role}
              onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}
              style={input}
            >
              <option value="agent">agent</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <legend style={{ fontSize: 13, color: '#64748b', marginBottom: 4 }}>Groups</legend>
            {groups.map((g) => (
              <label key={g.id} style={{ display: 'flex', gap: 6, fontSize: 13, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={draft.group_ids.includes(g.id)}
                  onChange={() =>
                    setDraft({
                      ...draft,
                      group_ids: draft.group_ids.includes(g.id)
                        ? draft.group_ids.filter((id) => id !== g.id)
                        : [...draft.group_ids, g.id],
                    })
                  }
                />
                {g.name}
              </label>
            ))}
          </fieldset>
          <div>
            <button type="submit" style={button(true)} disabled={addUser.isPending}>
              {addUser.isPending ? 'Creating…' : 'Create user'}
            </button>
          </div>
        </form>
        <ErrorText error={addUser.error} />
      </section>
    </div>
  );
}
