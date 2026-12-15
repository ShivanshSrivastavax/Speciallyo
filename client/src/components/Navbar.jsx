import React from 'react';
import { Heart } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function Navbar() {
  const { isAuthenticated, logout } = useAuthStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (/^\/(p|propose)\//.test(pathname) || pathname === '/demo') return null;
  return (
    <header className="border-b border-[#ead7ca] bg-[#fffaf3]">
      <nav className="site-shell min-h-16 flex flex-wrap items-center justify-between gap-2 py-2" aria-label="Main navigation">
        <Link to="/" className="flex gap-2 items-center text-[#882440] font-semibold text-xl">
          <Heart size={20} fill="currentColor" /> Speciallyo
        </Link>
        {isAuthenticated ? (
          <div className="flex gap-3 items-center text-sm">
            <Link to="/dashboard" className="text-button">Your proposals</Link>
            <button type="button" className="text-button" onClick={() => { logout(); navigate('/'); }}>Sign out</button>
          </div>
        ) : <Link className="text-button text-sm" to="/login">Sign in</Link>}
      </nav>
    </header>
  );
}
