import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SignupStudent() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    university: 'Stanford University',
    department: 'Computer Science',
    year: 'CS 26 • Undergrad',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const navigate = useNavigate();
  const { register } = useAuth();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register({ ...formData, role: 'student' });
      setToastMessage('Account created! Welcome to UniVibe 🎓');
      setTimeout(() => navigate('/dashboard'), 800);
    } catch (err) {
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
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
          <Link to="/choose-role" style={{ fontSize: '0.875rem', color: '#6B7280', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
            Change Role
          </Link>
        </div>
      </header>

      {/* Main Form */}
      <main style={{ paddingTop: '5.5rem', paddingBottom: '3rem', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '5.5rem 1.5rem 3rem' }}>
        <div className="anim-fade-in-up" style={{ width: '100%', maxWidth: 500 }}>
          
          <div className="card" style={{ padding: '2rem', backgroundColor: '#FFFFFF', borderRadius: '1rem', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: '0.5rem', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 22 }}>school</span>
              </div>
              <div>
                <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#16A34A', letterSpacing: '0.05em' }}>
                  Student Onboarding
                </span>
                <h1 style={{ fontSize: '1.375rem', fontWeight: 800, color: '#111827' }}>Create Student Profile</h1>
              </div>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Aarav Sharma"
                  required
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">College .edu Email</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="student@stanford.edu"
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">University</label>
                  <select name="university" value={formData.university} onChange={handleChange} className="form-input">
                    <option value="Stanford University">Stanford</option>
                    <option value="MIT">MIT</option>
                    <option value="UC Berkeley">UC Berkeley</option>
                    <option value="Carnegie Mellon">CMU</option>
                    <option value="Harvard University">Harvard</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Department</label>
                  <select name="department" value={formData.department} onChange={handleChange} className="form-input">
                    <option value="Computer Science">Computer Science</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Electrical Eng">Electrical Eng</option>
                    <option value="Mathematics">Mathematics</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Academic Year / Standing</label>
                <input
                  type="text"
                  name="year"
                  value={formData.year}
                  onChange={handleChange}
                  placeholder="e.g. 5th Semester / Junior"
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Create Password</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••••••"
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <input type="checkbox" id="terms" required defaultChecked style={{ borderRadius: 4 }} />
                <label htmlFor="terms" style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                  I agree to the Academic Integrity Honor Code & Campus Terms
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-press"
                style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.875rem', fontWeight: 600, marginTop: '0.5rem' }}
              >
                {loading ? 'Creating Student Profile...' : 'Complete Registration & Access Vaults →'}
              </button>
            </form>

            <div style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
              Are you a faculty member?{' '}
              <Link to="/signup-teacher" style={{ fontWeight: 600, color: '#111827', textDecoration: 'underline' }}>
                Register as Teacher
              </Link>
            </div>
          </div>
        </div>
      </main>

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
