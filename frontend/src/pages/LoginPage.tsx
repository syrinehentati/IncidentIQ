import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { demoLogin, getDemoPersonas, login } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DemoPersona } from '../types';

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  fontSize: 14,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

export default function LoginPage() {
  const { signedIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const personas = useQuery({
    queryKey: ['demo-personas'],
    queryFn: getDemoPersonas,
    retry: false,
  });

  const passwordLogin = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: signedIn,
  });

  const personaLogin = useMutation({
    mutationFn: (key: string) => demoLogin(key),
    onSuccess: signedIn,
  });

  const error = passwordLogin.error || personaLogin.error;
  const busy = passwordLogin.isPending || personaLogin.isPending;

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px 16px',
        background: '#f8fafc',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ width: '100%', maxWidth: 420 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 28 }}>IncidentIQ</h1>
        <p style={{ margin: '0 0 24px', color: '#64748b' }}>
          AI Incident Intelligence Platform
        </p>

        {personas.data && personas.data.length > 0 && (
          <section
            aria-labelledby="demo-heading"
            style={{
              padding: 16,
              borderRadius: 12,
              border: '1px solid #bfdbfe',
              background: '#eff6ff',
              marginBottom: 20,
            }}
          >
            <h2 id="demo-heading" style={{ margin: '0 0 4px', fontSize: 15 }}>
              Try the demo
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#475569' }}>
              Each role sees different tickets. Sign in as two of them to see
              group-based access in action.
            </p>
            <div style={{ display: 'grid', gap: 8 }}>
              {personas.data.map((p: DemoPersona) => (
                <button
                  key={p.key}
                  type="button"
                  disabled={busy}
                  onClick={() => personaLogin.mutate(p.key)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: 'white',
                    cursor: busy ? 'wait' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <strong style={{ fontSize: 14 }}>{p.name}</strong>{' '}
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    · {p.role}
                  </span>
                  <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                    {p.blurb}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            passwordLogin.mutate();
          }}
          style={{
            padding: 20,
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            background: 'white',
            display: 'grid',
            gap: 12,
          }}
        >
          <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
            Email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={inputStyle}
            />
          </label>

          {error && (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: '#be123c' }}>
              {(error as Error).message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            style={{
              padding: '10px 16px',
              borderRadius: 8,
              border: 'none',
              background: '#0f172a',
              color: 'white',
              fontWeight: 600,
              fontSize: 14,
              cursor: busy ? 'wait' : 'pointer',
            }}
          >
            {passwordLogin.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}
