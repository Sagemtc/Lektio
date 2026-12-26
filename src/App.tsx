import { Component, useEffect, useRef } from 'react';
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

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 max-w-md text-sm text-ink-secondary">
            An unexpected rendering error occurred. Reload to continue safely.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white hover:bg-accent-solid-hover"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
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
    </AppErrorBoundary>
  );
}
