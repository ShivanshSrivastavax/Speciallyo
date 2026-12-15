import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, apiError } from '../services/api';
import { useAuthStore } from '../store/authStore';

export default function AuthPage({ mode }) {
  const { login, register, isLoading } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const creating = mode === 'register';
  const signingIn = mode === 'login';
  const resetting = mode === 'reset';
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  const from = location.state?.from;
  const next = typeof from === 'string' && /^\/(create|dashboard|edit\/[^/]+|responses\/[^/]+)$/.test(from)
    ? from : creating ? '/create' : '/dashboard';
  const title = { register: 'Create your account', login: 'Sign in to Speciallyo', request: 'Reset your password', reset: 'Choose a new password' }[mode];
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
    <section className="site-shell site-page max-w-lg">
      <div className="site-panel">
        <h1 className="site-heading mb-5">{title}</h1>
        {(status || location.state?.message) && <p role="status" className="mb-4 site-muted">{status || location.state.message}</p>}
        {error && <p className="site-error mb-3" role="alert">{error}</p>}
        {resetting && !token ? <p className="mb-4">This reset link is incomplete. <Link className="text-button" to="/forgot-password">Request another link</Link>.</p> : (
          <form className="grid gap-4" onSubmit={submit}>
            {creating && <label className="site-field">Name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" minLength={2} maxLength={80} required /></label>}
            {!resetting && <label className="site-field">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>}
            {(creating || signingIn || resetting) && <label className="site-field">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)}
              autoComplete={signingIn ? 'current-password' : 'new-password'} minLength={signingIn ? undefined : 8} required /></label>}
            <button className="site-button justify-self-start" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : { register: 'Create account', login: 'Sign in', request: 'Send reset link', reset: 'Save new password' }[mode]}
            </button>
          </form>
        )}
        <div className="flex flex-wrap gap-4 mt-5 text-sm">
          {signingIn ? <>
            <Link className="text-button" to="/register" state={location.state}>Create an account</Link>
            <Link className="text-button" to="/forgot-password">Forgot your password?</Link>
          </> : <Link className="text-button" to="/login" state={creating ? location.state : undefined}>Back to sign in</Link>}
        </div>
      </div>
    </section>
  );
}
