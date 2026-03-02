import { useEffect, useRef, useState } from 'react';
import { getTeamChannels, markChannelRead, type ChannelResponse } from '../api/channel';
import { useSocketStore } from '../store/socketStore';
import { useChannelStore } from '../store/channelStore';
import Sidebar from './Sidebar';
import MainContent from './MainContent';
import CreateChannelModal from './CreateChannelModal';

interface AppShellProps {
  teamId: string;
  teamName: string;
}

export default function AppShell({ teamId, teamName }: AppShellProps) {
  const channels = useChannelStore((s) => s.channels);
  const unreadCounts = useChannelStore((s) => s.unreadCounts);
  const isLoading = useChannelStore((s) => s.isLoading);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const prevChannelIdRef = useRef<string | null>(null);
  const status = useSocketStore((s) => s.status);

  useEffect(() => {
    useChannelStore.getState().setLoading(true);
    getTeamChannels(teamId).then(({ channels: loaded }) => {
      useChannelStore.getState().setChannels(loaded);
      const counts: Record<string, number> = Object.fromEntries(
        loaded.map((c) => [c.id, c.unreadCount ?? 0])
      );
      useChannelStore.getState().setUnreadCounts(counts);
      const defaultChannel = loaded.find((c) => c.isDefault) ?? loaded[0] ?? null;
      setActiveChannelId(defaultChannel?.id ?? null);
    }).finally(() => {
      useChannelStore.getState().setLoading(false);
    });
  }, [teamId]);

  useEffect(() => {
    if (status !== 'connected') return;
    const socket = useSocketStore.getState().socket;
    if (!socket) return;
    socket.emit('team:join', { teamId });
  }, [teamId, status]);

  useEffect(() => {
    if (!activeChannelId || status !== 'connected') return;
    const socket = useSocketStore.getState().socket;
    if (!socket) return;
    if (prevChannelIdRef.current && prevChannelIdRef.current !== activeChannelId) {
      socket.emit('channel:leave', { channelId: prevChannelIdRef.current });
    }
    socket.emit('channel:join', { channelId: activeChannelId });
    prevChannelIdRef.current = activeChannelId;
  }, [activeChannelId, status]);

  useEffect(() => {
    const socket = useSocketStore.getState().socket;
    if (!socket) return;
    const handler = (channel: ChannelResponse) => {
      useChannelStore.getState().addChannel(channel);
    };
    socket.on('channel:created', handler);
    return () => {
      socket.off('channel:created', handler);
    };
  }, [status]);

  useEffect(() => {
    if (status !== 'connected') return;
    const socket = useSocketStore.getState().socket;
    if (!socket) return;
    const msgHandler = (msg: { channelId: string }) => {
      if (msg.channelId === activeChannelId) {
        // Fire-and-forget: silent failure is acceptable here — badge stays at 0 locally
        markChannelRead(activeChannelId).catch((err) =>
          console.warn('[AppShell] markChannelRead failed on message:new', err)
        );
      }
    };
    socket.on('message:new', msgHandler);
    return () => {
      socket.off('message:new', msgHandler);
    };
  }, [activeChannelId, status]);

  function handleChannelSelect(channelId: string) {
    setActiveChannelId(channelId);
    setIsSidebarOpen(false);
    // Fire-and-forget: silent failure is acceptable here — badge stays at 0 locally
    markChannelRead(channelId).catch((err) =>
      console.warn('[AppShell] markChannelRead failed on channel select', err)
    );
    useChannelStore.getState().clearUnread(channelId);
  }

  function handleChannelCreated(channel: ChannelResponse) {
    useChannelStore.getState().addChannel(channel);
    setActiveChannelId(channel.id);
  }

  const activeChannel = channels.find((c) => c.id === activeChannelId) ?? null;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        teamName={teamName}
        channels={channels}
        activeChannelId={activeChannelId}
        onChannelSelect={handleChannelSelect}
        onNewChannel={() => setIsCreateModalOpen(true)}
        unreadCounts={unreadCounts}
        isSidebarOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        isLoading={isLoading}
      />
      <MainContent activeChannel={activeChannel} onMenuClick={() => setIsSidebarOpen(true)} />
      <aside style={{ display: 'none' }} />
      <CreateChannelModal
        isOpen={isCreateModalOpen}
        teamId={teamId}
        onClose={() => setIsCreateModalOpen(false)}
        onChannelCreated={handleChannelCreated}
      />
    </div>
  );
}
