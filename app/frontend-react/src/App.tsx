import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { PresenceProvider } from './contexts/PresenceContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { TourProvider } from './contexts/TourContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { MobileLayout } from './components/MobileLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PortfolioPage from './pages/PortfolioPage';
import BudgetPage from './pages/BudgetPage';
import ObligationsPage from './pages/ObligationsPage';
import AdminPage from './pages/AdminPage';
import MonthlyReportPage from './pages/MonthlyReportPage';
import WhiteboardPage from './pages/WhiteboardPage';
import PortfolioPageMobile from './pages/PortfolioPageMobile';
import BudgetPageMobile from './pages/BudgetPageMobile';
import ObligationsPageMobile from './pages/ObligationsPageMobile';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PresenceProvider>
        <BrowserRouter>
          <TourProvider>
            <Toaster position="top-right" />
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
          </TourProvider>
        </BrowserRouter>
        </PresenceProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;

