import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, isTokenValid } from '../context/AuthContext';

/**
 * Frontend JWT authentication middleware guard.
 * Checks if the user holds a valid, non-expired (1-month) JWT token.
 * If not authenticated, redirects the user to the signup page (/signup).
 */
export default function RequireAuth({ children, teacherOnly = false }) {
  const { user, token, isAuthenticated, authChecking } = useAuth();
  const location = useLocation();

  if (authChecking) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F3F4F6',
          gap: '0.75rem',
        }}
      >
        <div className="spinner" />
        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#6B7280' }}>
          Verifying campus session...
        </span>
      </div>
    );
  }

  if (!isAuthenticated || !isTokenValid(token) || !user) {
    return <Navigate to="/signup" state={{ from: location, authRequired: true }} replace />;
  }

  if (teacherOnly && user.role !== 'teacher') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
