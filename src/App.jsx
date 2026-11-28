import React, { useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import NotFoundPage from './pages/NotFound/NotFoundPage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import MainLayout from './components/Layout/MainLayout';
import LotusEmpty from './components/LotusEmpty/LotusEmpty';
import PageSpinner from './components/PageSpinner/PageSpinner';
import HomePage from './pages/Home/HomePage';
import Login from './pages/Login/Login';
import Dashboard from './pages/Dashboard/Dashboard';
import PersonnelList from './pages/Personnel/PersonnelList';
import PersonnelDetail from './pages/Personnel/PersonnelDetail';
import DutySchedulePage from './pages/DutySchedule/DutySchedulePage';
import WorkAssignmentPage from './pages/WorkAssignment/WorkAssignmentPage';
import TrainingPage from './pages/Training/TrainingPage';
import BuddhistFollowerPage from './pages/BuddhistFollower/BuddhistFollowerPage';
import DonationPage from './pages/Donation/DonationPage';
import RewardDisciplinePage from './pages/RewardDiscipline/RewardDisciplinePage';
import DepartmentPage from './pages/Department/DepartmentPage';
import NewsPage from './pages/News/NewsPage';
import UserManagementPage from './pages/Users/UserManagementPage';
import BackupPage from './pages/Backup/BackupPage';
import FinancePage from './pages/Finance/FinancePage';
import CeremonyPage from './pages/Ceremony/CeremonyPage';
import LibraryPage from './pages/Library/LibraryPage';
import FigureDetailPage from './pages/Library/FigureDetailPage';

const ProtectedRoute = ({ children }) => {
  const { user, checkingSession } = useAuth();
  if (checkingSession) return <PageSpinner />;
  return user ? children : <Navigate to="/login" replace />;
};

const AdminRoute = ({ children }) => {
  const { user, isAdmin } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin()) return <Navigate to="/app/dashboard" replace />;
  return children;
};

const DonationRoute = ({ children }) => {
  const { user, isAdmin, hasRole } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin() && !hasRole('truotri') && !hasRole('thuki')) return <Navigate to="/app/dashboard" replace />;
  return children;
};

const FinanceRoute = ({ children }) => {
  const { user, isAdmin, hasRole } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin() && !hasRole('truotri') && !hasRole('thuki')) return <Navigate to="/app/dashboard" replace />;
  return children;
};

const AppRoutes = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches
      && document.querySelector('.hp:not(.hp--showcase), .lg-root, .not-found')) {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  return (
    <Routes>
      {/* Trang chủ công khai */}
      <Route path="/" element={<HomePage />} />

      {/* Đăng nhập — nếu đã login thì vào app */}
      <Route
        path="/login"
        element={user ? <Navigate to="/app/dashboard" replace /> : <Login />}
      />

      {/* Toàn bộ app quản lý — yêu cầu đăng nhập */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="dashboard"          element={<Dashboard />} />
        <Route path="personnel"          element={<PersonnelList />} />
        <Route path="personnel/:id"      element={<PersonnelDetail />} />
        <Route path="departments"        element={<DepartmentPage />} />
        <Route path="duty-schedule"      element={<DutySchedulePage />} />
        <Route path="work-assignment"    element={<WorkAssignmentPage />} />
        <Route path="training"           element={<TrainingPage />} />
        <Route path="buddhist-followers" element={<BuddhistFollowerPage />} />
        <Route path="ceremonies"         element={<CeremonyPage />} />
        <Route path="library"            element={<LibraryPage />} />
        <Route path="library/:id"        element={<FigureDetailPage />} />
        <Route path="donations"          element={<DonationRoute><DonationPage /></DonationRoute>} />
        <Route path="finance"            element={<FinanceRoute><FinancePage /></FinanceRoute>} />
        <Route path="reward-discipline"  element={<RewardDisciplinePage />} />
        <Route path="news"               element={<NewsPage />} />
        <Route path="users"              element={<AdminRoute><UserManagementPage /></AdminRoute>} />
        <Route path="backup"             element={<AdminRoute><BackupPage /></AdminRoute>} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default function App() {
  return (
    <ConfigProvider renderEmpty={(componentName) => <LotusEmpty compact={!['Table', 'List'].includes(componentName)} />}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ConfigProvider>
  );
}
