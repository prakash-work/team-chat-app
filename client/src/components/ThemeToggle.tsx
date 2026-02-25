import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark' | 'system';

function applyTheme(theme: Theme) {
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function readStoredTheme(): Theme {
  const stored = localStorage.getItem('theme');
  if (stored === 'light' || stored === 'dark' || stored === 'system') {
    return stored;
  }
  return 'system';
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readStoredTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function handleSelect(selected: Theme) {
    localStorage.setItem('theme', selected);
    setTheme(selected);
  }

  const buttonBase: React.CSSProperties = {
    minHeight: '44px',
    padding: 'var(--space-1) var(--space-3)',
    border: '1px solid var(--color-neutral-200)',
    background: 'transparent',
    cursor: 'pointer',
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-600)',
  };

  const activeStyle: React.CSSProperties = {
    minHeight: '44px',
    padding: 'var(--space-1) var(--space-3)',
    border: '1px solid var(--color-primary-300)',
    background: 'var(--color-primary-50)',
    cursor: 'pointer',
    fontSize: 'var(--text-sm)',
    fontWeight: 'var(--font-semibold)',
    color: 'var(--color-primary-500)',
  };

  return (
    <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
      <button
        type="button"
        style={theme === 'light' ? activeStyle : buttonBase}
        onClick={() => handleSelect('light')}
      >
        Light
      </button>
      <button
        type="button"
        style={theme === 'dark' ? activeStyle : buttonBase}
        onClick={() => handleSelect('dark')}
      >
        Dark
      </button>
      <button
        type="button"
        style={theme === 'system' ? activeStyle : buttonBase}
        onClick={() => handleSelect('system')}
      >
        System
      </button>
    </div>
  );
}
