import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { joinTeam } from '../api/team';

export default function NoTeamPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<'options' | 'join'>('options');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      backgroundColor: 'var(--color-neutral-0)',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '480px',
        padding: 'var(--space-8)',
      }}>
        <h1 style={{
          fontSize: 'var(--text-xl)',
          fontWeight: 'var(--font-semibold)',
          color: 'var(--color-neutral-900)',
          marginBottom: 'var(--space-6)',
        }}>Join or create a team</h1>

        {view === 'options' && (
          <div style={{ display: 'flex', gap: 'var(--space-4)' }}>
            <button
              type="button"
              onClick={() => navigate('/create-team')}
              style={{
                flex: 1,
                backgroundColor: 'transparent',
                color: 'var(--color-neutral-800)',
                border: '1px solid var(--color-neutral-200)',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontSize: 'var(--text-sm)',
                fontWeight: 'var(--font-semibold)',
                minHeight: '44px',
                cursor: 'pointer',
              }}
            >
              Create a Team
            </button>
            <button
              type="button"
              onClick={() => setView('join')}
              style={{
                flex: 1,
                backgroundColor: 'transparent',
                color: 'var(--color-neutral-800)',
                border: '1px solid var(--color-neutral-200)',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontSize: 'var(--text-sm)',
                fontWeight: 'var(--font-semibold)',
                minHeight: '44px',
                cursor: 'pointer',
              }}
            >
              Join with a Code
            </button>
          </div>
        )}

        {view === 'join' && (
          <div>
            <input
              type="text"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(''); }}
              placeholder="Enter 8-character invite code"
              style={{
                width: '100%',
                padding: 'var(--space-2) var(--space-3)',
                backgroundColor: 'var(--color-neutral-100)',
                border: '1px solid var(--color-neutral-200)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-md)',
                fontFamily: '"JetBrains Mono", monospace',
                color: 'var(--color-neutral-800)',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {error && (
              <div role="alert" style={{
                color: 'var(--color-error-500)',
                fontSize: 'var(--text-xs)',
                marginTop: 'var(--space-1)',
              }}>
                {error}
              </div>
            )}
            <button
              type="button"
              disabled={isSubmitting}
              onClick={async () => {
                if (!code.trim()) {
                  setError('Invite code is required');
                  return;
                }
                setIsSubmitting(true);
                try {
                  await joinTeam(code.trim());
                  navigate('/');
                } catch (err) {
                  if (err instanceof Error) setError(err.message);
                } finally {
                  setIsSubmitting(false);
                }
              }}
              style={{
                width: '100%',
                marginTop: 'var(--space-3)',
                padding: 'var(--space-2) var(--space-3)',
                backgroundColor: 'var(--color-primary-500)',
                color: 'var(--color-neutral-0)',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-sm)',
                fontWeight: 'var(--font-semibold)',
                minHeight: '44px',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.5 : 1,
              }}
            >
              {isSubmitting ? 'Joining...' : 'Join'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
