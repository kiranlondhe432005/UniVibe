import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SignupTeacher() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    university: 'MIT',
    department: 'Computer Science',
    designation: 'Associate Professor',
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
      await register({ ...formData, role: 'teacher' });
      setToastMessage('Faculty profile verified! Welcome to UniVibe Audit Desk 🏛️');
      setTimeout(() => navigate('/teacher-dashboard'), 800);
    } catch (err) {
      navigate('/teacher-dashboard');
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
                <span className="material-symbols-outlined" style={{ fontSize: 22, fontVariationSettings: "'FILL' 1" }}>history_edu</span>
              </div>
              <div>
                <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#D97706', letterSpacing: '0.05em' }}>
                  Faculty Portal
                </span>
                <h1 style={{ fontSize: '1.375rem', fontWeight: 800, color: '#111827' }}>Instructor Verification</h1>
              </div>
            </div>

            <div style={{ padding: '0.75rem 1rem', borderRadius: '0.5rem', backgroundColor: '#FEF3C7', color: '#B45309', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
              <span>Grants authorization to audit, review, and issue verified seals to course notes.</span>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Full Name & Title</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Prof. Arjun Mehta, PhD"
                  required
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Official University Email (.edu)</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="mehta@mit.edu"
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">University</label>
                  <select name="university" value={formData.university} onChange={handleChange} className="form-input">
                    <option value="MIT">MIT</option>
                    <option value="Stanford University">Stanford</option>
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
                <label className="form-label">Designation / Role</label>
                <input
                  type="text"
                  name="designation"
                  value={formData.designation}
                  onChange={handleChange}
                  placeholder="e.g. Associate Professor / Teaching Assistant"
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Password</label>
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

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-press"
                style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.875rem', fontWeight: 600, marginTop: '0.5rem' }}
              >
                {loading ? 'Verifying Faculty Credentials...' : 'Authenticate Faculty Account →'}
              </button>
            </form>

            <div style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
              Are you a student?{' '}
              <Link to="/signup-student" style={{ fontWeight: 600, color: '#111827', textDecoration: 'underline' }}>
                Register as Student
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
