import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

const ProtectedRoute = () => {
  const { isAuthenticated, checkingSession } = useAuthStore();
  const location = useLocation();
  if (checkingSession) return <p className="page-status" role="status">Checking your session…</p>;

  if (!isAuthenticated) {
    const params = new URLSearchParams(location.search);
    const template = location.pathname === '/create' && params.get('template');
    const preview = /^\/edit\/[^/]+$/.test(location.pathname) && params.has('preview');
    const from = template && /^[a-z-]+$/.test(template) ? `/create?template=${template}`
      : preview ? `${location.pathname}?preview=1` : location.pathname;
    return <Navigate to="/login" state={{ from }} replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
