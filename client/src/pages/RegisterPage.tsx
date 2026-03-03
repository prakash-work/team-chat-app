import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerUser } from '../api/auth';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!email.trim()) {
      errors.email = 'Email is required';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters';
    }
    if (!displayName.trim()) {
      errors.displayName = 'Display name is required';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);

    try {
      await registerUser({
        email,
        password,
        displayName,
        ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}),
      });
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
        }}>Create an account</h1>

        {error && (
          <div role="alert" style={{
            color: 'var(--color-error-500)',
            fontSize: 'var(--text-sm)',
            marginBottom: 'var(--space-4)',
          }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: 'var(--space-4)' }}>
          <label htmlFor="email" style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-medium)',
            color: 'var(--color-neutral-700)',
            marginBottom: 'var(--space-1)',
          }}>Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
          {fieldErrors.email && (
            <div style={{ color: 'var(--color-error-500)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-1)' }}>
              {fieldErrors.email}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 'var(--space-4)' }}>
          <label htmlFor="password" style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-medium)',
            color: 'var(--color-neutral-700)',
            marginBottom: 'var(--space-1)',
          }}>Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
          {fieldErrors.password && (
            <div style={{ color: 'var(--color-error-500)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-1)' }}>
              {fieldErrors.password}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 'var(--space-6)' }}>
          <label htmlFor="displayName" style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-medium)',
            color: 'var(--color-neutral-700)',
            marginBottom: 'var(--space-1)',
          }}>Display name</label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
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
          {fieldErrors.displayName && (
            <div style={{ color: 'var(--color-error-500)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-1)' }}>
              {fieldErrors.displayName}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 'var(--space-6)' }}>
          <label htmlFor="inviteCode" style={{
            display: 'block',
            fontSize: 'var(--text-sm)',
            fontWeight: 'var(--font-medium)',
            color: 'var(--color-neutral-700)',
            marginBottom: 'var(--space-1)',
          }}>Invite code <span style={{ fontWeight: 'var(--font-normal)', color: 'var(--color-neutral-500)' }}>(optional)</span></label>
          <input
            id="inviteCode"
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="Enter invite code (optional)"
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
          }}
        >
          {isSubmitting ? 'Signing up...' : 'Sign up'}
        </button>
      </form>
    </div>
  );
}
