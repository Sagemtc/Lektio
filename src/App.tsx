import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AppProviders } from '@/components/AppProviders';
import { AppSidebar } from '@/components/AppSidebar';
import { OnboardingTour } from '@/components/OnboardingTour';
import { UpdateBanner } from '@/components/UpdateBanner';
import {
  WindowResizeHandles,
  WindowTitleBar,
  useWindowMaximized,
} from '@/components/WindowTitleBar';
import { isTauriRuntime } from '@/lib/tauri/commands';
import { cn } from '@/lib/utils';
import CollectionHubPage from '@/pages/CollectionHubPage';
import DashboardPage from '@/pages/DashboardPage';
import NewSessionPage from '@/pages/NewSessionPage';
import PrivacyPage from '@/pages/PrivacyPage';
import QuizPlayerPage from '@/pages/QuizPlayerPage';
import QuizResultsPage from '@/pages/QuizResultsPage';
import ReviewPage from '@/pages/ReviewPage';
import SettingsPage from '@/pages/SettingsPage';

function WindowShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const isMaximized = useWindowMaximized();
  const inTauri = isTauriRuntime();
  const isQuizPlayer = /^\/quiz\/[^/]+$/.test(location.pathname);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [location.pathname, location.key]);

  return (
    <div
      className={cn(
        'relative flex h-screen flex-col overflow-hidden bg-canvas',
        inTauri && !isMaximized && 'border border-border-subtle'
      )}
    >
      <WindowResizeHandles isMaximized={isMaximized} />
      <WindowTitleBar isMaximized={isMaximized} />
      <UpdateBanner />
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {!isQuizPlayer && <AppSidebar />}
        <div
          ref={scrollRef}
          id="app-scroll-container"
          className="min-h-0 min-w-0 flex-1 overflow-y-auto"
        >
          {children}
        </div>
      </div>
      <OnboardingTour />
    </div>
  );
}

export default function App() {
  return (
    <AppProviders>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <WindowShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/collection/:collectionId" element={<CollectionHubPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/new" element={<NewSessionPage />} />
          <Route path="/quiz/:quizId" element={<QuizPlayerPage />} />
          <Route path="/quiz/:quizId/results" element={<QuizResultsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </WindowShell>
    </AppProviders>
  );
}
