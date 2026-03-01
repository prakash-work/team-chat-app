import { useEffect, useRef, useState } from 'react';
import { useSocketStore } from '../store/socketStore';

export default function ReconnectionBanner() {
  const status = useSocketStore((s) => s.status);
  const reconnecting = useSocketStore((s) => s.reconnecting);
  const hasConnected = useSocketStore((s) => s.hasConnected);
  const [showReconnected, setShowReconnected] = useState(false);
  const wasReconnectingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (status === 'connected' && wasReconnectingRef.current) {
      setShowReconnected(true);
    }
    wasReconnectingRef.current = reconnecting;
  }, [status, reconnecting]);

  useEffect(() => {
    if (!showReconnected) return;
    timerRef.current = setTimeout(() => {
      setShowReconnected(false);
    }, 3000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [showReconnected]);

  if (!hasConnected) return null;

  if (showReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          background: 'var(--color-success-50)',
          color: 'var(--color-success-500)',
          padding: 'var(--space-2) var(--space-4)',
          textAlign: 'center',
          fontSize: 'var(--text-sm)',
        }}
      >
        Reconnected
      </div>
    );
  }

  if (reconnecting) {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          background: 'var(--color-warning-50)',
          color: 'var(--color-warning-500)',
          padding: 'var(--space-2) var(--space-4)',
          textAlign: 'center',
          fontSize: 'var(--text-sm)',
        }}
      >
        Connection lost. Reconnecting...
      </div>
    );
  }

  return null;
}
