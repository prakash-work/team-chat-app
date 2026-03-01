import { useState, useRef, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

interface MessageInputProps {
  channelName: string;
  onSend: (content: string) => void;
  sendError?: string | null;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  isConnected?: boolean;
}

export default function MessageInput({ channelName, onSend, sendError, onTypingStart, onTypingStop, isConnected = true }: MessageInputProps) {
  const [content, setContent] = useState('');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const stopTyping = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop?.();
    }
  };

  const handleSend = () => {
    if (content.trim()) {
      stopTyping();
      onSend(content);
      setContent('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTypingStart?.();
    }
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      isTypingRef.current = false;
      onTypingStop?.();
    }, 3000);
  };

  return (
    <div
      data-testid="composer-wrapper"
      style={{
        borderTop: '1px solid var(--color-neutral-200)',
        padding: 'var(--space-3)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-end' }}>
        <textarea
          placeholder={`Message #${channelName}`}
          value={content}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          style={{
            background: 'var(--color-neutral-100)',
            border: '1px solid var(--color-neutral-200)',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-base)',
            minHeight: '40px',
            maxHeight: '200px',
            overflowY: 'auto',
            resize: 'none',
            padding: 'var(--space-2) var(--space-3)',
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
        <button
          aria-label="Send"
          onClick={handleSend}
          disabled={content.trim() === '' || !isConnected}
          style={{
            background: 'var(--color-primary-500)',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            width: '36px',
            height: '36px',
            cursor: (content.trim() === '' || !isConnected) ? 'not-allowed' : 'pointer',
            opacity: (content.trim() === '' || !isConnected) ? 0.5 : 1,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowUp size={18} />
        </button>
      </div>
      {sendError && (
        <p
          role="alert"
          style={{
            fontSize: 'var(--text-xs)',
            color: 'var(--color-error-500)',
            marginTop: 'var(--space-1)',
          }}
        >
          {sendError}
        </p>
      )}
    </div>
  );
}
