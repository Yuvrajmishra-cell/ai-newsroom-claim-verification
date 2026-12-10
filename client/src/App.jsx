import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { NewsroomProvider } from './context/NewsroomContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ArticlesPage from './pages/ArticlesPage.jsx';
import SubmitArticlePage from './pages/SubmitArticlePage.jsx';
import ArticleDetailsPage from './pages/ArticleDetailsPage.jsx';
import AiAnalysisPage from './pages/AiAnalysisPage.jsx';
import ClaimVerificationPage from './pages/ClaimVerificationPage.jsx';
import EvidenceManagementPage from './pages/EvidenceManagementPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import EditorialRulesPage from './pages/EditorialRulesPage.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NewsroomProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<DashboardPage />} />
                <Route path="/articles" element={<ArticlesPage />} />
                <Route path="/submit" element={<SubmitArticlePage />} />
                <Route path="/articles/:articleId" element={<ArticleDetailsPage />} />
                <Route path="/articles/:articleId/analysis" element={<AiAnalysisPage />} />
                <Route path="/articles/:articleId/verify" element={<ClaimVerificationPage />} />
                <Route path="/articles/:articleId/evidence" element={<EvidenceManagementPage />} />
                <Route path="/articles/:articleId/report" element={<ReportsPage />} />
                <Route path="/ai-analysis" element={<AiAnalysisPage />} />
                <Route path="/claim-verification" element={<ClaimVerificationPage />} />
                <Route path="/evidence" element={<EvidenceManagementPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/editorial-rules" element={<EditorialRulesPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </NewsroomProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
