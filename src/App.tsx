import { Navigate, Route, Routes } from 'react-router';
import { AppProviders } from '@/components/AppProviders';
import DashboardPage from '@/pages/DashboardPage';
import NewSessionPage from '@/pages/NewSessionPage';
import PrivacyPage from '@/pages/PrivacyPage';
import QuizPlayerPage from '@/pages/QuizPlayerPage';
import QuizResultsPage from '@/pages/QuizResultsPage';
import SettingsPage from '@/pages/SettingsPage';

export default function App() {
  return (
    <AppProviders>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/new" element={<NewSessionPage />} />
        <Route path="/quiz/:quizId" element={<QuizPlayerPage />} />
        <Route path="/quiz/:quizId/results" element={<QuizResultsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppProviders>
  );
}
