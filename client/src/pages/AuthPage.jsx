import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Heart, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { api, apiError } from '../services/api';
import { useAuthStore } from '../store/authStore';
import './AuthPage.css';

const copy = {
  login: { title: 'Welcome back', description: 'Sign in to manage your letters and check replies.', action: 'Sign in' },
  register: { title: 'Create your account', description: 'Start a personal letter and share it with someone special.', action: 'Create account' },
  request: { title: 'Reset your password', description: 'Enter your email to request a password reset link.', action: 'Send reset link' },
  reset: { title: 'Choose a new password', description: 'Choose a password with at least eight characters.', action: 'Save new password' },
};

export default function AuthPage({ mode }) {
  const { login, register, isLoading } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const creating = mode === 'register';
  const signingIn = mode === 'login';
  const resetting = mode === 'reset';
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  const from = location.state?.from;
  const next = typeof from === 'string' && /^\/(?:create(?:\?template=[a-z-]+)?|dashboard|edit\/[^/?#]+(?:\?preview=1)?|(?:responses|keepsake)\/[^/?#]+)$/.test(from)
    ? from : creating ? '/create' : '/dashboard';
  const { title, description, action } = copy[mode];
  const busy = isLoading || sending;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setStatus('');
    if (creating || signingIn) {
      const result = creating ? await register(name, email, password) : await login(email, password);
      if (result.success) navigate(next, { replace: true });
      else setError(result.error);
      return;
    }
    setSending(true);
    try {
      if (resetting) {
        const result = await api.resetPassword(token, password);
        navigate('/login', { replace: true, state: { message: result.message } });
      } else {
        const result = await api.requestReset(email);
        setStatus(result.message);
      }
    } catch (error) {
      setError(apiError(error, 'Could not complete your request. Try again.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="auth-page" aria-labelledby="auth-title">
      <div className="auth-card">
        <header className="auth-heading">
          <span className="auth-heart" aria-hidden="true"><Heart size={24} fill="currentColor" /></span>
          <h1 id="auth-title">{title}</h1>
          <p>{description}</p>
        </header>
        {(status || location.state?.message) && <p role="status" className="auth-status">{status || location.state.message}</p>}
        {error && <p className="site-error auth-alert" role="alert">{error}</p>}
        {resetting && !token ? <p className="mb-4">This reset link is incomplete. <Link className="text-button" to="/forgot-password">Request another link</Link>.</p> : (
          <form className="auth-form" onSubmit={submit}>
            {creating && <div className="auth-field">
              <label htmlFor="auth-name">Name</label>
              <div className="auth-input">
                <UserRound className="auth-input-icon" aria-hidden="true" />
                <input id="auth-name" value={name} onChange={(event) => setName(event.target.value)}
                  placeholder="Your name" autoComplete="name" minLength={2} maxLength={80} required />
              </div>
            </div>}
            {!resetting && <div className="auth-field">
              <label htmlFor="auth-email">Email</label>
              <div className="auth-input">
                <Mail className="auth-input-icon" aria-hidden="true" />
                <input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com" autoComplete="email" required />
              </div>
            </div>}
            {(creating || signingIn || resetting) && <div className="auth-field">
              <div className="auth-field-heading">
                <label htmlFor="auth-password">Password</label>
                {signingIn && <Link to="/forgot-password">Forgot your password?</Link>}
              </div>
              <div className="auth-input auth-password">
                <LockKeyhole className="auth-input-icon" aria-hidden="true" />
                <input id="auth-password" type={passwordVisible ? 'text' : 'password'} value={password}
                  onChange={(event) => setPassword(event.target.value)} placeholder={signingIn ? 'Your password' : 'At least 8 characters'}
                  autoComplete={signingIn ? 'current-password' : 'new-password'} minLength={signingIn ? undefined : 8} required />
                <button type="button" className="auth-password-toggle" aria-controls="auth-password"
                  aria-label={passwordVisible ? 'Hide password' : 'Show password'} onClick={() => setPasswordVisible((visible) => !visible)}>
                  {passwordVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>}
            <button className="auth-submit" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : action}
              {!busy && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>
        )}
        <footer className="auth-footer">
          {signingIn ? <p>New here? <Link to="/register" state={location.state}>Create an account</Link></p>
            : <Link className="auth-back" to="/login" state={creating ? location.state : undefined}>
              <ArrowLeft size={15} aria-hidden="true" /> Back to sign in
            </Link>}
        </footer>
      </div>
    </section>
  );
}
