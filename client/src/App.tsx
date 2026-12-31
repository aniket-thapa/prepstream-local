import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainShell } from './components/layout/MainShell';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { CoursesPage } from './pages/CoursesPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { RevisionHubPage } from './pages/RevisionHubPage';
import { SettingsPage } from './pages/SettingsPage';
import { WatchPage } from './pages/WatchPage';

export function App() {
  return (
    <BrowserRouter>
      <MainShell>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/courses/:courseKey" element={<CourseDetailPage />} />
          <Route path="/watch/:videoId" element={<WatchPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/notes" element={<RevisionHubPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </MainShell>
    </BrowserRouter>
  );
}
