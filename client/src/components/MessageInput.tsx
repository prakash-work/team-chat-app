import { useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface MessageInputProps {
  channelName: string;
  onSend: (content: string) => void;
  sendError?: string | null;
}

export default function MessageInput({ channelName, onSend, sendError }: MessageInputProps) {
  const [content, setContent] = useState('');

  const handleSend = () => {
    if (content.trim()) {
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

  return (
    <div style={{ borderTop: '1px solid var(--color-neutral-200)', padding: 'var(--space-3)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-end' }}>
        <textarea
          placeholder={`Message #${channelName}`}
          value={content}
          onChange={(e) => setContent(e.target.value)}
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
          disabled={content.trim() === ''}
          style={{
            background: 'var(--color-primary-500)',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            width: '36px',
            height: '36px',
            cursor: content.trim() === '' ? 'not-allowed' : 'pointer',
            opacity: content.trim() === '' ? 0.5 : 1,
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
