import { CoachAssessmentPage } from './pages/CoachAssessmentPage';
import { PageShell } from './components/ui/PageShell';
import { RouterProvider } from './lib/router';
import { useRouter } from './lib/routerContext';
import { AgentControlCenterPage } from './pages/AgentControlCenterPage';
import { AgentControlCenterPitchPage } from './pages/AgentControlCenterPitchPage';
import { LandingPage } from './pages/LandingPage';
import { ParentDashboardPage } from './pages/ParentDashboardPage';
import { TutorDashboardPage } from './pages/TutorDashboardPage';

function ActiveRouteView() {
  const { route } = useRouter();

  switch (route) {
    case '/':
      return <LandingPage />;
    case '/parent':
      return <ParentDashboardPage />;
    case '/tutor':
      return <TutorDashboardPage />;
    case '/control-center':
      return <AgentControlCenterPage />;
    case '/control-center/pitch':
      return <AgentControlCenterPitchPage />;
    case '/coach-assessment':
      return <CoachAssessmentPage />;
  }
}

export function App() {
  return (
    <RouterProvider>
      <PageShell>
        <ActiveRouteView />
      </PageShell>
    </RouterProvider>
  );
}

export default App;
