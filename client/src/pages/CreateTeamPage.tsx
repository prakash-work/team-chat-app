import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createTeam } from '../api/team';

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const [teamName, setTeamName] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    if (!teamName.trim()) {
      setFieldError('Team name is required');
      return false;
    }
    setFieldError('');
    return true;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);

    try {
      await createTeam({ name: teamName });
      navigate('/');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      backgroundColor: 'var(--color-neutral-0)',
    }}>
      <form onSubmit={handleSubmit} style={{
        width: '100%',
        maxWidth: '400px',
        padding: 'var(--space-8)',
      }}>
        <h1 style={{
          fontSize: 'var(--text-xl)',
          fontWeight: 'var(--font-semibold)',
          color: 'var(--color-neutral-900)',
          marginBottom: 'var(--space-6)',
        }}>Create your team</h1>

        {error && (
          <div role="alert" style={{
            color: 'var(--color-error-500)',
            fontSize: 'var(--text-sm)',
            marginBottom: 'var(--space-4)',
          }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: 'var(--space-6)' }}>
          <label htmlFor="teamName" style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-medium)',
            color: 'var(--color-neutral-700)',
            marginBottom: 'var(--space-1)',
          }}>Team name</label>
          <input
            id="teamName"
            type="text"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            style={{
              width: '100%',
              padding: 'var(--space-2) var(--space-3)',
              backgroundColor: 'var(--color-neutral-100)',
              border: '1px solid var(--color-neutral-200)',
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--text-md)',
              color: 'var(--color-neutral-800)',
              outline: 'none',
            }}
          />
          {fieldError && (
            <div style={{ color: 'var(--color-error-500)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-1)' }}>
              {fieldError}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            width: '100%',
            padding: 'var(--space-2) var(--space-3)',
            backgroundColor: 'var(--color-primary-500)',
            color: 'var(--color-neutral-0)',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-semibold)',
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            opacity: isSubmitting ? 0.5 : 1,
            minHeight: '44px',
          }}
        >
          {isSubmitting ? 'Creating...' : 'Create team'}
        </button>
      </form>
    </div>
  );
}
