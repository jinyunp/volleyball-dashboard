import { lazy, Suspense } from 'react';
import { Outlet, Route, Routes } from 'react-router';
import { canAdmin, canSimulate } from './access/rules';
import { RequireRole } from './access/RequireRole';
import { Header } from './components/Header';
import { useIndex } from './data/queries';
import { useFilterUrlSync } from './state/filterStore';
import { useRememberPath } from './state/lastPath';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

// 화면별 코드 분할: 차트 라이브러리는 그 화면을 열 때만 받는다 (첫 화면 3초, docs/01 §7)
const CompetitionPage = lazy(() => import('./pages/competition/CompetitionPage'));
const MatchPage = lazy(() => import('./pages/match/MatchPage'));
const TeamPage = lazy(() => import('./pages/team/TeamPage'));
const PlayerPage = lazy(() => import('./pages/player/PlayerPage'));
const SimulationPage = lazy(() => import('./pages/simulation/SimulationPage'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));

// 개발 모드에서만: 배포 빌드에서는 import.meta.env.DEV = false 라 코드째 빠진다
const DevComponentsPage = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/DevComponentsPage'))
  : null;

function Layout() {
  const index = useIndex();
  useFilterUrlSync();
  useRememberPath();
  return (
    <>
      <Header generatedAt={index.data?.generatedAt} />
      <main className="container main">
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="c/:competitionId?" element={<CompetitionPage />} />
        <Route path="m/:matchId?" element={<MatchPage />} />
        <Route path="t/:teamCode?" element={<TeamPage />} />
        <Route path="p/:playerId?" element={<PlayerPage />} />
        <Route
          path="s"
          element={
            <RequireRole allow={canSimulate}>
              <SimulationPage />
            </RequireRole>
          }
        />
        <Route
          path="admin"
          element={
            <RequireRole allow={canAdmin}>
              <AdminPage />
            </RequireRole>
          }
        />
        {DevComponentsPage && <Route path="dev/components" element={<DevComponentsPage />} />}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
