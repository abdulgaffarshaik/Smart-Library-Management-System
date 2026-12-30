import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Eye, EyeOff, ShieldCheck, User, UserCog } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_OPTIONS = [
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
  { id: 'librarian', label: 'Librarian', icon: UserCog },
  { id: 'member', label: 'Student / Member', icon: User },
];

// Role-based sign-in and registration page with Google and Email/Password auth
export default function AuthPage() {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, resetPassword } = useAuth();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState('member');
  const [mode, setMode] = useState('signin'); // 'signin' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'register') {
        if (!name.trim()) {
          setError('Full name is required to register.');
          setLoading(false);
          return;
        }
        await registerWithEmail({ name, email, password, loginRole: selectedRole });
      } else {
        await signInWithEmail({ email, password, loginRole: selectedRole });
      }
      navigate('/app');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithGoogle(selectedRole);
      navigate('/app');
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') {
        setError(err.message || 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your email address first to receive a password reset link.');
      return;
    }
    try {
      await resetPassword(email);
      setNotice('Password reset link sent to your email inbox.');
    } catch (err) {
      setError(err.message || 'Could not send reset email.');
    }
  };

  return (
    <div className="sd-auth-split">
      <div className="sd-auth-left">
        <div className="sd-auth-left-brand">
          <span className="sd-brand-icon sd-brand-icon--light">
            <BookOpen size={18} />
          </span>
          <span>ShelfDesk</span>
        </div>

        <div className="sd-auth-left-copy">
          <span className="sd-auth-eyebrow">SMART LIBRARY WORKSPACE</span>
          <h1>One desk for your library.</h1>
          <p>
            Find books, manage loans, track due dates, pay fines with Razorpay, and access digital
            resources from one workspace.
          </p>
        </div>

        <div className="sd-auth-left-footer">
          Role-Based Access · Digital Library · QR / Barcode Ready
        </div>
      </div>

      <div className="sd-auth-right">
        <div className="sd-auth-card">
          <span className="sd-eyebrow">ACCOUNT ACCESS</span>
          <h2>{mode === 'register' ? 'Create ShelfDesk account' : 'Sign in to ShelfDesk'}</h2>
          <p className="sd-muted">Choose your library role to continue.</p>

          <div className="sd-role-tabs" role="tablist">
            {ROLE_OPTIONS.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedRole === r.id}
                  className={`sd-role-tab ${selectedRole === r.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedRole(r.id);
                    setError('');
                  }}
                >
                  <Icon size={14} />
                  <span>{r.label}</span>
                </button>
              );
            })}
          </div>

          <div className="sd-mode-links">
            <button
              type="button"
              className={mode === 'signin' ? 'is-active' : ''}
              onClick={() => {
                setMode('signin');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'is-active' : ''}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Register
            </button>
          </div>

          {error && <div className="sd-alert sd-alert-error">{error}</div>}
          {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

          <form onSubmit={handleEmailAuth} className="sd-form">
            {mode === 'register' && (
              <div className="sd-field">
                <label htmlFor="auth-name">Full name</label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter full name"
                />
              </div>
            )}

            <div className="sd-field">
              <label htmlFor="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.edu"
              />
            </div>

            <div className="sd-field">
              <label htmlFor="auth-password">Password</label>
              <div className="sd-input-wrap">
                <input
                  id="auth-password"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  className="sd-input-eye"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {mode === 'signin' && (
              <div className="sd-auth-row">
                <span />
                <button type="button" className="sd-link-btn" onClick={handleForgotPassword}>
                  Forgot password?
                </button>
              </div>
            )}

            <button type="submit" className="sd-btn sd-btn-primary sd-btn-block" disabled={loading}>
              {loading
                ? 'Please wait...'
                : mode === 'register'
                ? 'Create Account'
                : 'Sign In'}
            </button>
          </form>

          <div className="sd-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="sd-btn sd-btn-google sd-btn-block"
            onClick={handleGoogle}
            disabled={loading}
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>
        </div>
      </div>
    </div>
  );
}
