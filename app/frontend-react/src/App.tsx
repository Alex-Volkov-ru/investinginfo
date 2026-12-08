import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { PresenceProvider } from './contexts/PresenceContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { TourProvider } from './contexts/TourContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { MobileLayout } from './components/MobileLayout';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const PortfolioPage = lazy(() => import('./pages/PortfolioPage'));
const BudgetPage = lazy(() => import('./pages/BudgetPage'));
const ObligationsPage = lazy(() => import('./pages/ObligationsPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const MonthlyReportPage = lazy(() => import('./pages/MonthlyReportPage'));
const WhiteboardPage = lazy(() => import('./pages/WhiteboardPage'));
const PortfolioPageMobile = lazy(() => import('./pages/PortfolioPageMobile'));
const BudgetPageMobile = lazy(() => import('./pages/BudgetPageMobile'));
const ObligationsPageMobile = lazy(() => import('./pages/ObligationsPageMobile'));

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PresenceProvider>
        <BrowserRouter>
          <TourProvider>
            <Toaster position="top-right" toastOptions={{
              duration: 4000,
              style: { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '16px', boxShadow: 'var(--card-shadow)', fontSize: '13px', padding: '14px 18px' },
            }} />
            <Suspense fallback={<div role="status" aria-live="polite" className="min-h-[40vh] flex items-center justify-center gap-3 text-[var(--text-secondary)]"><span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" aria-hidden="true" />Загружаем пространство…</div>}>
            <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="investments" element={<PortfolioPage />} />
              <Route path="budget" element={<BudgetPage />} />
              <Route path="obligations" element={<ObligationsPage />} />
              <Route path="whiteboard" element={<WhiteboardPage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="monthly-report" element={<MonthlyReportPage />} />
            </Route>
            <Route
              path="/mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<PortfolioPageMobile />} />
            </Route>
            <Route
              path="/admin_mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<AdminPage />} />
            </Route>
            <Route
              path="/budget_mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<BudgetPageMobile />} />
            </Route>
            <Route
              path="/obligations_mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<ObligationsPageMobile />} />
            </Route>
            <Route
              path="/whiteboard_mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<WhiteboardPage />} />
            </Route>
            <Route
              path="/monthly_report_mobile"
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<MonthlyReportPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
            </TourProvider>
        </BrowserRouter>
        </PresenceProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;

