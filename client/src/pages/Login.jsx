import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MAHARASHTRA_UNIVERSITIES, DEFAULT_UNIVERSITY } from '../data/universities';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [university, setUniversity] = useState(DEFAULT_UNIVERSITY);
  const [showPassword, setShowPassword] = useState(false);
  const [isInDomain, setIsInDomain] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [showSSOModal, setShowSSOModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const navigate = useNavigate();
  const { login, loginAsDemo, isAuthenticated, user } = useAuth();

  const handleEmailChange = (val) => {
    setEmail(val);
    setErrorMessage('');
    setIsInDomain(val.trim().toLowerCase().endsWith('.in'));
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await login(email, password, university);
      showToast('Authentication successful! Establishing campus session...');
      setTimeout(() => {
        if (res?.user?.role === 'teacher') {
          navigate('/teacher-dashboard');
        } else {
          navigate('/dashboard');
        }
      }, 600);
    } catch (err) {
      setErrorMessage(err?.message || 'Invalid credentials or account not registered. Please sign up first.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLoginEmail = async (targetEmail) => {
    setEmail(targetEmail);
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await login(targetEmail, 'password123', university);
      showToast(`Welcome back, ${res?.user?.name || 'Scholar'}! Establishing session...`);
      setTimeout(() => {
        if (res?.user?.role === 'teacher') {
          navigate('/teacher-dashboard');
        } else {
          navigate('/dashboard');
        }
      }, 500);
    } catch (err) {
      setErrorMessage(err?.message || 'Could not sign in with quick profile.');
    } finally {
      setLoading(false);
    }
  };

  const triggerSSO = () => {
    setShowSSOModal(true);
    setTimeout(async () => {
      setShowSSOModal(false);
      try {
        const loggedUser = await loginAsDemo('student');
        showToast('Federated discovery verified. Welcome to UniVibe!');
        setTimeout(() => navigate(loggedUser?.role === 'teacher' ? '/teacher-dashboard' : '/dashboard'), 500);
      } catch (err) {
        setErrorMessage(err?.message || 'SSO login failed.');
      }
    }, 1500);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F3F4F6', fontFamily: "'Inter', sans-serif", display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      {/* Header */}
      <header style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, backgroundColor: '#FFFFFF', borderBottom: '1px solid #E5E7EB' }}>
        <div style={{ height: 64, maxWidth: 1280, margin: '0 auto', padding: '0 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{ width: 34, height: 34, borderRadius: '0.75rem', backgroundColor: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>school</span>
            </div>
            <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>UniVibe</span>
          </Link>
          <Link to="/" style={{ fontSize: '0.875rem', color: '#6B7280', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
            Back to Home
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '5.5rem 1.5rem 3rem' }}>
        <div className="anim-fade-in-up" style={{ width: '100%', maxWidth: 460 }}>
          {/* Active JWT Session Banner */}
          {isAuthenticated && user && (
            <div
              style={{
                marginBottom: '1rem',
                padding: '0.875rem 1rem',
                borderRadius: '0.875rem',
                backgroundColor: '#ECFDF5',
                border: '1px solid #A7F3D0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem', color: '#065F46' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#16A34A' }}>verified_user</span>
                <span>
                  Active session: <strong>{user.name}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate(user.role === 'teacher' ? '/teacher-dashboard' : '/dashboard')}
                className="btn btn-primary btn-press"
                style={{ padding: '0.375rem 0.75rem', fontSize: '0.75rem', borderRadius: '0.5rem' }}
              >
                Continue →
              </button>
            </div>
          )}

          {/* Card */}
          <div className="card" style={{ padding: '2rem', backgroundColor: '#FFFFFF', borderRadius: '1rem', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05), 0 8px 10px -6px rgba(0,0,0,0.01)' }}>
            {/* Header info */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ width: 48, height: 48, borderRadius: '0.75rem', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 26, fontVariationSettings: "'FILL' 1" }}>
                  school
                </span>
              </div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: '0.375rem' }}>
                Welcome Back
              </h1>
              <p style={{ fontSize: '0.8125rem', color: '#6B7280', lineHeight: 1.5 }}>
                Access course vaults, study circles, and campus networks with your verified identity.
              </p>
            </div>

            {/* Quick One-Click Logins */}
            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem', textAlign: 'center' }}>
                Instant Access Profiles
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.375rem' }}>
                <button
                  type="button"
                  onClick={() => handleQuickLoginEmail('kiran.londhe@univibe.in')}
                  className="btn btn-secondary btn-press"
                  style={{ padding: '0.5rem 0.25rem', fontSize: '0.6875rem', fontWeight: 700, borderColor: '#16A34A', color: '#15803D', backgroundColor: '#DCFCE7', borderRadius: '8px', lineHeight: 1.2 }}
                  title="Log in as Kiran Londhe (Student, SPPU)"
                >
                  🎓 Kiran (SPPU)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLoginEmail('mukund.patil@dypic.in')}
                  className="btn btn-secondary btn-press"
                  style={{ padding: '0.5rem 0.25rem', fontSize: '0.6875rem', fontWeight: 700, borderColor: '#2563EB', color: '#1D4ED8', backgroundColor: '#EFF6FF', borderRadius: '8px', lineHeight: 1.2 }}
                  title="Log in as Mukund Patil (Student, DYPIC)"
                >
                  🎓 Mukund (DYPIC)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLoginEmail('mehta@mit.in')}
                  className="btn btn-secondary btn-press"
                  style={{ padding: '0.5rem 0.25rem', fontSize: '0.6875rem', fontWeight: 700, borderColor: '#D97706', color: '#B45309', backgroundColor: '#FEF3C7', borderRadius: '8px', lineHeight: 1.2 }}
                  title="Log in as Prof. Arjun Mehta (Faculty Auditor)"
                >
                  👨‍🏫 Prof. Mehta
                </button>
              </div>
            </div>

            {/* Institutional SSO Trigger */}
            <button
              type="button"
              onClick={triggerSSO}
              style={{
                width: '100%',
                marginBottom: '1.25rem',
                padding: '0.875rem 1rem',
                borderRadius: '0.75rem',
                backgroundColor: '#F9FAFB',
                border: '1px solid #E5E7EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: '0.5rem', backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>account_balance</span>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>Institutional SSO</span>
                    <span style={{ padding: '1px 5px', borderRadius: 4, fontSize: '0.625rem', fontWeight: 800, backgroundColor: '#FEF3C7', color: '#B45309' }}>DIRECT</span>
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Federated portal via .in</span>
                </div>
              </div>
              <span className="material-symbols-outlined" style={{ color: '#9CA3AF' }}>chevron_right</span>
            </button>

            {errorMessage && (
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem 0.875rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <span>{errorMessage}</span>
                <Link to="/signup" style={{ color: '#111827', textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                  Sign Up
                </Link>
              </div>
            )}

            {/* Credential Form */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>University / Institution</label>
                  <span style={{ fontSize: '0.6875rem', color: '#16A34A', fontWeight: 600 }}>Maharashtra</span>
                </div>
                <select
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.625rem 0.875rem',
                    borderRadius: '0.5rem',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    fontSize: '0.8125rem',
                    color: '#111827',
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {MAHARASHTRA_UNIVERSITIES.map((uni) => (
                    <option key={uni} value={uni}>
                      {uni}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>University Email / User Tag</label>
                  <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>1-Month JWT Session</span>
                </div>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span className="material-symbols-outlined" style={{ position: 'absolute', left: 10, color: '#9CA3AF', fontSize: 18 }}>school</span>
                  <input
                    type="text"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="student@university.in"
                    required
                    style={{
                      width: '100%',
                      paddingLeft: '2.25rem',
                      paddingRight: isInDomain ? '6rem' : '0.875rem',
                      paddingTop: '0.625rem',
                      paddingBottom: '0.625rem',
                      borderRadius: '0.5rem',
                      backgroundColor: '#F9FAFB',
                      border: '1px solid #E5E7EB',
                      fontSize: '0.875rem',
                      outline: 'none',
                    }}
                  />
                  {isInDomain && (
                    <div style={{ position: 'absolute', right: 8, display: 'flex', alignItems: 'center', gap: 2, padding: '2px 6px', borderRadius: 4, backgroundColor: '#DCFCE7', color: '#15803D', fontSize: '0.625rem', fontWeight: 800 }}>
                      <span>Verified .in ✓</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Security Key / Password</label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    style={{ fontSize: '0.6875rem', color: '#814D75', fontWeight: 600, textDecoration: 'underline' }}
                  >
                    Forgot key?
                  </button>
                </div>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span className="material-symbols-outlined" style={{ position: 'absolute', left: 10, color: '#9CA3AF', fontSize: 18 }}>lock</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMessage('');
                    }}
                    placeholder="••••••••••••"
                    required
                    style={{
                      width: '100%',
                      paddingLeft: '2.25rem',
                      paddingRight: '2.25rem',
                      paddingTop: '0.625rem',
                      paddingBottom: '0.625rem',
                      borderRadius: '0.5rem',
                      backgroundColor: '#F9FAFB',
                      border: '1px solid #E5E7EB',
                      fontSize: '0.875rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ position: 'absolute', right: 10, color: '#9CA3AF' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '0.25rem' }}>
                <input type="checkbox" id="remember" defaultChecked style={{ borderRadius: 4 }} />
                <label htmlFor="remember" style={{ fontSize: '0.75rem', color: '#6B7280', cursor: 'pointer' }}>
                  Remember terminal access for 30 days
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-press"
                style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.875rem', fontWeight: 600, marginTop: '0.5rem' }}
              >
                {loading ? (
                  <span>Verifying credentials...</span>
                ) : (
                  <>
                    <span>Sign In to UniVibe</span>
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_forward</span>
                  </>
                )}
              </button>
            </form>

            {/* Separator */}
            <div style={{ position: 'relative', margin: '1.5rem 0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ width: '100%', height: 1, backgroundColor: '#E5E7EB' }} />
              <span style={{ position: 'absolute', backgroundColor: '#FFFFFF', padding: '0 0.5rem', fontSize: '0.6875rem', fontWeight: 600, color: '#9CA3AF', textTransform: 'uppercase' }}>
                Or Authenticate With
              </span>
            </div>

            {/* Social options */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => handleQuickLoginEmail('kiran.londhe@univibe.in')}
                className="btn btn-secondary btn-press"
                style={{ fontSize: '0.8125rem' }}
              >
                Google
              </button>
              <button
                type="button"
                onClick={() => handleQuickLoginEmail('kiran.londhe@univibe.in')}
                className="btn btn-secondary btn-press"
                style={{ fontSize: '0.8125rem' }}
              >
                Apple ID
              </button>
            </div>

            {/* Register link */}
            <div style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
              First time joining our campus?{' '}
              <Link to="/choose-role" style={{ fontWeight: 600, color: '#111827', textDecoration: 'underline' }}>
                Create an account
              </Link>
            </div>
          </div>

          {/* Status Row */}
          <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.6875rem', color: '#9CA3AF' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#B45309' }}>verified_user</span>
            <span>Encrypted Identity Node</span>
            <span>•</span>
            <span>Campus Federation Registry</span>
            <span>•</span>
            <span>IT Service Desk</span>
          </div>
        </div>
      </main>

      {/* Forgot modal */}
      {showForgotModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 400, padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#814D75' }}>lock_reset</span>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Credential Recovery</h3>
              </div>
              <button onClick={() => setShowForgotModal(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>
              Enter your academic email address and we'll dispatch an instant federated recovery token to your registrar account.
            </p>
            <input
              type="email"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
              placeholder="your.name@university.in"
              className="form-input"
              style={{ marginBottom: '1rem' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button onClick={() => setShowForgotModal(false)} className="btn btn-secondary">Cancel</button>
              <button
                onClick={() => {
                  setShowForgotModal(false);
                  showToast(`Passkey reset link sent to ${recoveryEmail || 'your email'}`);
                }}
                className="btn btn-primary"
              >
                Send Recovery Token
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SSO modal */}
      {showSSOModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 360, padding: '1.75rem', textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', backgroundColor: '#FEF3C7', color: '#B45309', margin: '0 auto 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 28 }}>account_balance</span>
            </div>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '0.5rem' }}>Federated SSO Gateway</h3>
            <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1.25rem' }}>
              Redirecting your session to your institution's central identity portal via Shibboleth / InCommon.
            </p>
            <div className="progress-bar-track" style={{ marginBottom: '1rem' }}>
              <div className="progress-bar-fill bar-shimmer" style={{ width: '90%', backgroundColor: '#F59E0B' }} />
            </div>
            <button onClick={() => setShowSSOModal(false)} className="btn btn-secondary" style={{ fontSize: '0.75rem' }}>
              Abort Redirect
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="toast-container">
          <div className="toast">
            <span className="material-symbols-outlined" style={{ color: '#10B981' }}>check_circle</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
