import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import { useAuthStore } from './store/authStore';
import { SESSION_EXPIRED_EVENT } from './services/api';

const AuthPage = lazy(() => import('./pages/AuthPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ProposalBuilder = lazy(() => import('./pages/ProposalBuilder'));
const PublicProposal = lazy(() => import('./pages/PublicProposal'));
const ProposalResponses = lazy(() => import('./pages/ProposalResponses'));
const Demo = lazy(() => import('./pages/Demo'));

export default function App() {
  useEffect(() => {
    const { checkAuth, logout } = useAuthStore.getState();
    window.addEventListener(SESSION_EXPIRED_EVENT, logout);
    checkAuth();
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, logout);
  }, []);

  return (
    <BrowserRouter>
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<p className="page-status" role="status">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/demo" element={<Demo />} />
            <Route path="/login" element={<AuthPage key="login" mode="login" />} />
            <Route path="/register" element={<AuthPage key="register" mode="register" />} />
            <Route path="/forgot-password" element={<AuthPage key="request" mode="request" />} />
            <Route path="/reset-password" element={<AuthPage key="reset" mode="reset" />} />
            <Route path="/p/:slug" element={<PublicProposal />} />
            <Route path="/propose/:slug" element={<PublicProposal />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/create" element={<ProposalBuilder />} />
              <Route path="/edit/:id" element={<ProposalBuilder />} />
              <Route path="/responses/:id" element={<ProposalResponses />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </BrowserRouter>
  );
}
