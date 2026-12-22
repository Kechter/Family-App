import React, { useCallback, useEffect, useState } from 'react';
import { FamilyProvider, useFamily } from './family/FamilyContext';
import { FamilyShell, type AppRoute } from './family/components/FamilyShell';
import { LoginPage } from './family/pages/LoginPage';
import { PlanungPage } from './family/pages/PlanungPage';
import { WichtelnPage } from './family/pages/WichtelnPage';
import { CalendarPage } from './family/pages/CalendarPage';
import { ProfilePage } from './family/pages/ProfilePage';
import { FlashNotesApp } from './flashnotes/FlashNotesApp';
import { GymApp } from './gym/GymApp';

function parseHashRoute(): AppRoute {
  if (typeof window === 'undefined') return 'planung';
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (raw === 'login' || raw === 'register') return 'login';
  if (raw === 'planung') return 'planung';
  if (raw === 'wichteln') return 'wichteln';
  if (raw === 'calendar') return 'calendar';
  if (raw === 'profile') return 'profile';
  if (raw === 'lernen') return 'lernen';
  if (raw === 'gym') return 'gym';
  return 'planung';
}

const RouterView: React.FC = () => {
  const { currentUser, loadingAuth } = useFamily();
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());

  const navigate = useCallback((next: AppRoute) => {
    const targetHash = `#/${next}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setRoute(next);
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // AuthGuard & AdminGuard logic matching Angular router
  useEffect(() => {
    if (loadingAuth) return;
    if (!currentUser && route !== 'login') {
      navigate('login');
      return;
    }
    if (currentUser && route === 'login') {
      navigate('planung');
      return;
    }
    if (
      currentUser &&
      (route === 'lernen' || route === 'gym') &&
      currentUser.role !== 'admin'
    ) {
      navigate('planung');
    }
  }, [currentUser, loadingAuth, route, navigate]);

  if (loadingAuth) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-canvas text-muted">
        <div className="text-center space-y-2">
          <div className="text-2xl animate-pulse">🎄</div>
          <div className="text-sm font-medium">Familien-App wird geladen...</div>
        </div>
      </div>
    );
  }

  if (!currentUser || route === 'login') {
    return <LoginPage onSuccessNavigate={() => navigate('planung')} />;
  }

  const effectiveRoute =
    (route === 'lernen' || route === 'gym') && currentUser.role !== 'admin'
      ? 'planung'
      : route;

  return (
    <FamilyShell route={effectiveRoute} onNavigate={navigate}>
      {effectiveRoute === 'planung' && (
        <PlanungPage onOpenWichteln={() => navigate('wichteln')} />
      )}
      {effectiveRoute === 'wichteln' && (
        <WichtelnPage onBackToPlanung={() => navigate('planung')} />
      )}
      {effectiveRoute === 'calendar' && <CalendarPage />}
      {effectiveRoute === 'profile' && <ProfilePage />}
      {effectiveRoute === 'lernen' && currentUser.role === 'admin' && (
        <FlashNotesApp onBackToFamily={() => navigate('planung')} />
      )}
      {effectiveRoute === 'gym' && currentUser.role === 'admin' && (
        <GymApp onBackToFamily={() => navigate('planung')} />
      )}
    </FamilyShell>
  );
};

export function App() {
  return (
    <FamilyProvider>
      <RouterView />
    </FamilyProvider>
  );
}

export default App;
