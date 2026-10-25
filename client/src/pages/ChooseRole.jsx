import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ChooseRole() {
  const [selectedRole, setSelectedRole] = useState('student');
  const [toastMessage, setToastMessage] = useState('');
  const navigate = useNavigate();
  const { loginAsDemo } = useAuth();

  const handleContinue = () => {
    setToastMessage(
      selectedRole === 'teacher'
        ? 'Directing to Faculty Credential Verification...'
        : 'Directing to Student Onboarding...'
    );

    setTimeout(() => {
      navigate(selectedRole === 'teacher' ? '/signup-teacher' : '/signup-student');
    }, 700);
  };

  const handleQuickDemo = (role) => {
    loginAsDemo(role);
    navigate(role === 'teacher' ? '/teacher-dashboard' : '/dashboard');
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F3F4F6', color: '#111827', fontFamily: "'Inter', sans-serif", display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      {/* Header */}
      <header style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, backgroundColor: '#FFFFFF', borderBottom: '1px solid #E5E7EB' }}>
        <div style={{ height: 64, width: '100%', maxWidth: 1280, margin: '0 auto', padding: '0 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', textDecoration: 'none' }}>
            <div style={{ width: 34, height: 34, borderRadius: '0.75rem', backgroundColor: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>school</span>
            </div>
            <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>UniVibe</span>
          </Link>
          <Link
            to="/"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem', color: '#6B7280', fontSize: '0.875rem', fontWeight: 500, padding: '0.375rem 0.875rem', borderRadius: '0.5rem', textDecoration: 'none' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ width: '100%', paddingTop: '5.5rem', paddingBottom: '3rem', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: '100%', maxWidth: 860, margin: '0 auto', padding: '0 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          
          {/* Tag & Title */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', maxWidth: 540, marginBottom: '2.5rem' }}>
            <div
              className="anim-fade-in-up"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.375rem',
                padding: '0.3rem 1rem',
                borderRadius: 9999,
                fontSize: '0.75rem',
                fontWeight: 600,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                backgroundColor: '#FFFFFF',
                color: '#4B5563',
                border: '1px solid #E5E7EB',
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                marginBottom: '1rem',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#4B5563' }}>school</span>
              <span>Step 1: Choose Role</span>
            </div>
            <h1 className="anim-fade-in-up delay-1" style={{ fontSize: '2.25rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.025em', marginBottom: '0.75rem', lineHeight: 1.2 }}>
              Choose how you want to join
            </h1>
            <p className="anim-fade-in-up delay-2" style={{ fontSize: '1rem', color: '#6B7280', lineHeight: 1.6 }}>
              Select your campus identity to customize your UniVibe experience and access specialized tools.
            </p>
          </div>

          {/* Cards Grid */}
          <div className="anim-fade-in-up delay-3" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
            
            {/* Student Role Card */}
            <div
              onClick={() => setSelectedRole('student')}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '2rem',
                borderRadius: '1.25rem',
                cursor: 'pointer',
                transition: 'all 0.25s ease',
                backgroundColor: '#FFFFFF',
                border: selectedRole === 'student' ? '2px solid #111827' : '1px solid #E5E7EB',
                boxShadow: selectedRole === 'student'
                  ? '0 12px 25px -5px rgba(17, 24, 39, 0.1), 0 8px 10px -6px rgba(17, 24, 39, 0.05)'
                  : '0 1px 3px rgba(0,0,0,0.05)',
                transform: selectedRole === 'student' ? 'translateY(-3px)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <div>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: '0.875rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '1rem',
                      backgroundColor: selectedRole === 'student' ? '#111827' : '#F3F4F6',
                      color: selectedRole === 'student' ? '#FFFFFF' : '#4B5563',
                      border: selectedRole === 'student' ? '1px solid #111827' : '1px solid #E5E7EB',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 28, fontVariationSettings: "'FILL' 1" }}>
                      school
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#9CA3AF', display: 'block', marginBottom: '0.25rem' }}>
                    Learners & Researchers
                  </span>
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                    I'm a Student
                  </h2>
                  <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#16A34A', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>stars</span>
                    Share notes, join events, earn XP
                  </p>
                </div>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selectedRole === 'student' ? '#111827' : '#FFFFFF',
                    border: selectedRole === 'student' ? 'none' : '1px solid #D1D5DB',
                    color: selectedRole === 'student' ? '#FFFFFF' : 'transparent',
                    boxShadow: selectedRole === 'student' ? '0 2px 4px rgba(17,24,39,0.2)' : 'none',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>check</span>
                </div>
              </div>

              <p style={{ fontSize: '0.875rem', color: '#6B7280', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                Access verified semester vaults, compete in CodeArena, peer-review study decks, and seamlessly connect with 140+ campuses.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '1rem', borderTop: '1px solid #F3F4F6' }}>
                {['Semester Vaults', 'XP Rankings', 'Peer Sync'].map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      padding: '0.25rem 0.75rem',
                      borderRadius: 9999,
                      backgroundColor: '#F3F4F6',
                      color: '#4B5563',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Teacher Role Card */}
            <div
              onClick={() => setSelectedRole('teacher')}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '2rem',
                borderRadius: '1.25rem',
                cursor: 'pointer',
                transition: 'all 0.25s ease',
                backgroundColor: '#FFFFFF',
                border: selectedRole === 'teacher' ? '2px solid #111827' : '1px solid #E5E7EB',
                boxShadow: selectedRole === 'teacher'
                  ? '0 12px 25px -5px rgba(17, 24, 39, 0.1), 0 8px 10px -6px rgba(17, 24, 39, 0.05)'
                  : '0 1px 3px rgba(0,0,0,0.05)',
                transform: selectedRole === 'teacher' ? 'translateY(-3px)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <div>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: '0.875rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '1rem',
                      backgroundColor: selectedRole === 'teacher' ? '#111827' : '#F3F4F6',
                      color: selectedRole === 'teacher' ? '#FFFFFF' : '#4B5563',
                      border: selectedRole === 'teacher' ? '1px solid #111827' : '1px solid #E5E7EB',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 28, fontVariationSettings: "'FILL' 1" }}>
                      history_edu
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#9CA3AF', display: 'block', marginBottom: '0.25rem' }}>
                    Professors, Instructors & TAs
                  </span>
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                    I'm a Teacher
                  </h2>
                  <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#16A34A', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>verified</span>
                    Verify notes, guide students
                  </p>
                </div>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selectedRole === 'teacher' ? '#111827' : '#FFFFFF',
                    border: selectedRole === 'teacher' ? 'none' : '1px solid #D1D5DB',
                    color: selectedRole === 'teacher' ? '#FFFFFF' : 'transparent',
                    boxShadow: selectedRole === 'teacher' ? '0 2px 4px rgba(17,24,39,0.2)' : 'none',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>check</span>
                </div>
              </div>

              <p style={{ fontSize: '0.875rem', color: '#6B7280', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                Grant verified seals to academic notes, distribute syllabus resources directly, lead study circles, and moderate student Q&A channels.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '1rem', borderTop: '1px solid #F3F4F6' }}>
                {['Faculty Badges', 'Syllabus Hub', 'Mod Queue'].map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      padding: '0.25rem 0.75rem',
                      borderRadius: 9999,
                      backgroundColor: '#F3F4F6',
                      color: '#4B5563',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Continue CTA */}
          <div className="anim-fade-in-up delay-4" style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <button
              onClick={handleContinue}
              className="btn btn-primary btn-press"
              style={{
                width: '100%',
                padding: '0.875rem 1.5rem',
                borderRadius: '0.75rem',
                fontSize: '1rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                boxShadow: '0 4px 14px rgba(17, 24, 39, 0.2)',
              }}
            >
              <span>Continue as {selectedRole === 'teacher' ? 'Teacher' : 'Student'}</span>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_forward</span>
            </button>

            {/* Quick Demo Instant Access */}
            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', width: '100%' }}>
              <button
                type="button"
                onClick={() => handleQuickDemo('student')}
                className="btn btn-secondary btn-press"
                style={{ flex: 1, padding: '0.5rem', fontSize: '0.75rem' }}
              >
                ⚡ Instant Student Demo
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('teacher')}
                className="btn btn-secondary btn-press"
                style={{ flex: 1, padding: '0.5rem', fontSize: '0.75rem' }}
              >
                ⚡ Instant Teacher Demo
              </button>
            </div>

            <div style={{ marginTop: '1.25rem', textAlign: 'center' }}>
              <span style={{ fontSize: '0.875rem', color: '#6B7280' }}>Already registered? </span>
              <Link to="/login" style={{ fontSize: '0.875rem', fontWeight: 600, color: '#111827', textDecoration: 'underline' }}>
                Login here
              </Link>
            </div>

            <div
              style={{
                marginTop: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.75rem',
                color: '#6B7280',
                backgroundColor: '#FFFFFF',
                padding: '0.5rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid #E5E7EB',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#9CA3AF' }}>lock</span>
              <span>Institutional .edu email required during verification • FERPA compliant</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer style={{ width: '100%', backgroundColor: '#FFFFFF', borderTop: '1px solid #E5E7EB', padding: '1rem 1.5rem' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: '#6B7280' }}>
          <div style={{ display: 'flex', gap: '1.5rem' }}>
            <span>Privacy</span>
            <span>Terms</span>
            <span>Honor Code</span>
          </div>
          <span>© UniVibe Inc. All rights reserved.</span>
        </div>
      </footer>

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
