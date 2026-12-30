import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AppShell from './layouts/AppShell';
import ProtectedRoute, { ROLE_HOME } from './routes/ProtectedRoute';
import { useAuthStore } from './store/authStore';

// Public pages
import LoginPage from './pages/LoginPage';
import CompleteProfilePage from './pages/CompleteProfilePage';
import ParentApprovalPage from './pages/parent/ParentApprovalPage';

// Student
import StudentDashboard from './pages/student/StudentDashboard';
import NewRequestPage from './pages/student/NewRequestPage';
import HistoryPage from './pages/student/HistoryPage';
import PassViewPage from './pages/student/PassViewPage';

// Warden
import WardenDashboard from './pages/warden/WardenDashboard';
import WardenRequestsPage from './pages/warden/WardenRequestsPage';
import WardenStudentsPage from './pages/warden/WardenStudentsPage';
import WardenEmergencyPage from './pages/warden/WardenEmergencyPage';

// Guard
import GuardHome from './pages/guard/GuardHome';
import GuardScannerPage from './pages/guard/GuardScannerPage';
import GuardVerifyPage from './pages/guard/GuardVerifyPage';
import GuardInvalidPassPage from './pages/guard/GuardInvalidPassPage';

// Admin
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';
import AdminLogsPage from './pages/admin/AdminLogsPage';
import AdminViolationsPage from './pages/admin/AdminViolationsPage';

/** Sends the signed-in user to the home page for their active role. */
const HomeRedirect: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const target = user ? ROLE_HOME[user.role] ?? '/login' : '/login';
  return <Navigate to={target} replace />;
};

const App: React.FC = () => {
  const initAuthListener = useAuthStore((s) => s.initAuthListener);

  // Resolve the Firebase Auth session once at the app root so that every route
  // (including full-screen pages outside AppShell) gets accurate auth state.
  useEffect(() => {
    const unsubscribe = initAuthListener();
    return unsubscribe;
  }, [initAuthListener]);

  return (
    <>
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(231,227,246,0.95)',
            color: '#14112B',
            borderRadius: '16px',
            boxShadow: '0 24px 60px -20px rgba(76,29,149,0.35), 0 4px 14px rgba(20,17,43,0.06)',
            fontWeight: 600,
            fontSize: '13.5px',
            padding: '12px 16px',
          },
          success: { iconTheme: { primary: '#10B981', secondary: '#fff' } },
          error: { iconTheme: { primary: '#F43F5E', secondary: '#fff' } },
        }}
      />
      <Routes>

        {/* ── Public routes ── */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/:role" element={<LoginPage />} />

        {/* Profile completion — semi-public: authenticated but profile not yet done */}
        <Route path="/complete-profile" element={<CompleteProfilePage />} />

        {/* Parent magic-link approval (no auth required) */}
        <Route path="/parent/approve/:id" element={<ParentApprovalPage />} />
        <Route path="/parent/approve" element={<ParentApprovalPage />} />

        {/* ── Authenticated + role-protected routes ── */}
        <Route element={<AppShell />}>

          {/* Role-aware landing page */}
          <Route path="/" element={<HomeRedirect />} />

          {/* Student */}
          <Route path="/student/dashboard" element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentDashboard />
            </ProtectedRoute>
          } />
          <Route path="/student/request/new" element={
            <ProtectedRoute allowedRoles={['student']}>
              <NewRequestPage />
            </ProtectedRoute>
          } />
          <Route path="/student/history" element={
            <ProtectedRoute allowedRoles={['student']}>
              <HistoryPage />
            </ProtectedRoute>
          } />

          {/* Warden */}
          <Route path="/warden/dashboard" element={
            <ProtectedRoute allowedRoles={['warden', 'admin']}>
              <WardenDashboard />
            </ProtectedRoute>
          } />
          <Route path="/warden/requests" element={
            <ProtectedRoute allowedRoles={['warden', 'admin']}>
              <WardenRequestsPage />
            </ProtectedRoute>
          } />
          <Route path="/warden/students" element={
            <ProtectedRoute allowedRoles={['warden', 'admin']}>
              <WardenStudentsPage />
            </ProtectedRoute>
          } />
          <Route path="/warden/emergency" element={
            <ProtectedRoute allowedRoles={['warden', 'admin']}>
              <WardenEmergencyPage />
            </ProtectedRoute>
          } />

          {/* Admin */}
          <Route path="/admin/dashboard" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          } />
          <Route path="/admin/users" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminUsersPage />
            </ProtectedRoute>
          } />
          <Route path="/admin/settings" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminSettingsPage />
            </ProtectedRoute>
          } />
          <Route path="/admin/logs" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminLogsPage />
            </ProtectedRoute>
          } />
          <Route path="/admin/violations" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminViolationsPage />
            </ProtectedRoute>
          } />

        </Route>

        {/* ── Full-screen routes (outside AppShell) ── */}
        <Route path="/student/pass/:id" element={
          <ProtectedRoute allowedRoles={['student']}>
            <PassViewPage />
          </ProtectedRoute>
        } />
        <Route path="/guard/home" element={
          <ProtectedRoute allowedRoles={['guard', 'admin']}>
            <GuardHome />
          </ProtectedRoute>
        } />
        <Route path="/guard/scan" element={<Navigate to="/guard/home" replace />} />
        <Route path="/guard/scanner" element={
          <ProtectedRoute allowedRoles={['guard', 'admin']}>
            <GuardScannerPage />
          </ProtectedRoute>
        } />
        <Route path="/guard/verify/:id" element={
          <ProtectedRoute allowedRoles={['guard', 'admin']}>
            <GuardVerifyPage />
          </ProtectedRoute>
        } />
        <Route path="/guard/invalid" element={
          <ProtectedRoute allowedRoles={['guard', 'admin']}>
            <GuardInvalidPassPage />
          </ProtectedRoute>
        } />

        {/* Unknown paths fall back to the role-aware landing page */}
        <Route path="*" element={<Navigate to="/" replace />} />

      </Routes>
    </>
  );
};

export default App;
