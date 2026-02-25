import { useEffect, useRef, useState } from 'react';
import { getTeamChannels, type ChannelResponse } from '../api/channel';
import { useSocketStore } from '../store/socketStore';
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
  const prevChannelIdRef = useRef<string | null>(null);

  useEffect(() => {
    getTeamChannels(teamId).then(({ channels: loaded }) => {
      setChannels(loaded);
      const defaultChannel = loaded.find((c) => c.isDefault) ?? loaded[0] ?? null;
      setActiveChannelId(defaultChannel?.id ?? null);
      setLoading(false);
    });
  }, [teamId]);

  useEffect(() => {
    if (!activeChannelId) return;
    const socket = useSocketStore.getState().socket;
    if (!socket) return;
    if (prevChannelIdRef.current && prevChannelIdRef.current !== activeChannelId) {
      socket.emit('channel:leave', { channelId: prevChannelIdRef.current });
    }
    socket.emit('channel:join', { channelId: activeChannelId });
    prevChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);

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
