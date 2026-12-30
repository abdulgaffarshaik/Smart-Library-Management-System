import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import WorkspaceLayout from './components/WorkspaceLayout';

const Landing = lazy(() => import('./pages/Landing'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Overview = lazy(() => import('./pages/Overview'));
const BookCatalog = lazy(() => import('./pages/BookCatalog'));
const IssueReturnDesk = lazy(() => import('./pages/IssueReturnDesk'));
const Reservations = lazy(() => import('./pages/Reservations'));
const FinesCheckout = lazy(() => import('./pages/FinesCheckout'));
const DigitalLibrary = lazy(() => import('./pages/DigitalLibrary'));
const ReportsAnalytics = lazy(() => import('./pages/ReportsAnalytics'));
const AdminProfile = lazy(() => import('./pages/AdminProfile'));

// Fallback spinner while lazy-loaded route chunks load
function PageLoader() {
  return <div className="sd-loader">Loading ShelfDesk...</div>;
}

// Redirects unauthenticated visitors to auth page
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  return children;
}

// Redirects signed-in users from public pages into workspace
function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to="/app" replace />;
  return children;
}

// Restricts circulation desk and analytics routes to librarian/admin roles
function StaffRoute({ children }) {
  const { user } = useAuth();
  if (!['admin', 'librarian'].includes(user?.role)) {
    return <Navigate to="/app" replace />;
  }
  return children;
}

// Main router and lazy-loaded page definitions
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/"
              element={
                <PublicOnlyRoute>
                  <Landing />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/auth"
              element={
                <PublicOnlyRoute>
                  <AuthPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <WorkspaceLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Overview />} />
              <Route path="catalog" element={<BookCatalog />} />
              <Route
                path="desk"
                element={
                  <StaffRoute>
                    <IssueReturnDesk />
                  </StaffRoute>
                }
              />
              <Route path="reservations" element={<Reservations />} />
              <Route path="fines" element={<FinesCheckout />} />
              <Route path="digital" element={<DigitalLibrary />} />
              <Route
                path="reports"
                element={
                  <StaffRoute>
                    <ReportsAnalytics />
                  </StaffRoute>
                }
              />
              <Route path="admin" element={<AdminProfile />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
