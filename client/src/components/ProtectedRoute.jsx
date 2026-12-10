import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingState } from './StateFeedback.jsx';

/**
 * Protects private newsroom routes when Supabase Authentication is configured.
 * Redirects unauthenticated users to /login.
 */
export default function ProtectedRoute({ children }) {
  const { authConfigured, session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="p-8">
        <LoadingState message="Verifying Supabase session..." />
      </div>
    );
  }

  if (authConfigured && !session) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}
