import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import CreateTeamPage from './pages/CreateTeamPage';
import AppShell from './components/AppShell';
import { getCurrentUser } from './api/auth';
import { getUserTeam } from './api/team';
import { useSocketStore } from './store/socketStore';
import './index.css';

interface Team {
  id: string;
  name: string;
  createdAt: string;
  ownerId: string;
}

function Bootstrap() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [team, setTeam] = useState<Team | null>(null);

  useEffect(() => {
    async function checkAuth() {
      try {
        await getCurrentUser();
        const { team: userTeam } = await getUserTeam();
        if (!userTeam) {
          navigate('/create-team');
        } else {
          setTeam(userTeam);
          useSocketStore.getState().connect(import.meta.env.VITE_API_URL ?? 'http://localhost:3001');
        }
      } catch {
        navigate('/login');
      } finally {
        setReady(true);
      }
    }
    checkAuth();
    return () => {
      useSocketStore.getState().disconnect();
    };
  }, [navigate]);

  if (!ready) return null;
  if (!team) return null;
  return <AppShell teamId={team.id} teamName={team.name} />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/create-team" element={<CreateTeamPage />} />
        <Route path="/" element={<Bootstrap />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
