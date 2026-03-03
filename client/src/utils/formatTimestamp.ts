export function formatTimestamp(isoString: string, now: Date): string {
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '';

  const diffMs = Math.max(0, now.getTime() - date.getTime());

  if (diffMs < 60_000) return 'just now';

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.floor(diffMs / 3_600_000);

  // "Yesterday" is a calendar-day check, not a 24-hour window — must come before the hour check
  const msgDate = new Date(isoString);
  const yesterdayDate = new Date(now);
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
  const isYesterday =
    msgDate.getUTCFullYear() === yesterdayDate.getUTCFullYear() &&
    msgDate.getUTCMonth() === yesterdayDate.getUTCMonth() &&
    msgDate.getUTCDate() === yesterdayDate.getUTCDate();
  if (isYesterday) return 'Yesterday';

  if (diffHours < 24) return `${diffHours} hr ago`;

  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays < 7) {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(msgDate).replace(',', '');
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(msgDate);
}

export function formatAbsoluteTimestamp(isoString: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoString));
}
