import { useEffect, useState } from 'react';
import { getTeamChannels, type ChannelResponse } from '../api/channel';
import Sidebar from './Sidebar';
import MainContent from './MainContent';

interface AppShellProps {
  teamId: string;
  teamName: string;
}

export default function AppShell({ teamId, teamName }: AppShellProps) {
  const [channels, setChannels] = useState<ChannelResponse[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTeamChannels(teamId).then(({ channels: loaded }) => {
      setChannels(loaded);
      const defaultChannel = loaded.find((c) => c.isDefault) ?? loaded[0] ?? null;
      setActiveChannelId(defaultChannel?.id ?? null);
      setLoading(false);
    });
  }, [teamId]);

  const activeChannel = channels.find((c) => c.id === activeChannelId) ?? null;

  if (loading) {
    return <div role="status">Loading...</div>;
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        teamName={teamName}
        channels={channels}
        activeChannelId={activeChannelId}
        onChannelSelect={setActiveChannelId}
      />
      <MainContent activeChannel={activeChannel} />
      <aside style={{ display: 'none' }} />
    </div>
  );
}
