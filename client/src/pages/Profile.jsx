import { useState } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [showEditModal, setShowEditModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [editData, setEditData] = useState({
    name: user?.name || 'Aarav Sharma',
    bio: user?.bio || 'Building distributed systems and algorithmic solvers. Competitive programmer & TA aspirant.',
    university: user?.university || 'Stanford University',
    department: user?.department || 'Computer Science',
    year: user?.year || 'CS 26 • Undergrad',
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const updated = { ...user, ...editData };
    setUser(updated);
    localStorage.setItem('uvUser', JSON.stringify(updated));
    setShowEditModal(false);
    showToast('✨ Profile updated successfully!');
  };

  const badges = [
    { title: 'Elite Algorithmic Fellow', icon: 'terminal', desc: 'Solved 140+ algorithms on CodeArena', color: '#4F46E5', bg: '#EEF2FF' },
    { title: 'Verified Vault Curator', icon: 'verified', desc: 'Authored 14 professor-audited notes', color: '#16A34A', bg: '#DCFCE7' },
    { title: '18-Day Streak Master', icon: 'local_fire_department', desc: 'Consecutive daily coding champion', color: '#EA580C', bg: '#FFEDD5' },
    { title: 'HackMIT 2025 Contender', icon: 'workspace_premium', desc: 'Confirmed entrant in Foundation AI track', color: '#D97706', bg: '#FEF3C7' },
  ];

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Profile Hero Card */}
            <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
                  <div style={{ position: 'relative' }}>
                    <div style={{ width: 80, height: 80, borderRadius: '50%', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.875rem', fontWeight: 800 }}>
                      {user?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'AS'}
                    </div>
                    <span style={{ position: 'absolute', bottom: 2, right: 2, width: 16, height: 16, borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 0 3px #FFFFFF' }} title="Online" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 4 }}>
                      <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>
                        {user?.name || 'Aarav Sharma'}
                      </h1>
                      <span className="badge badge-green">
                        <span className="material-symbols-outlined" style={{ fontSize: 13 }}>verified</span> Verified .edu
                      </span>
                    </div>
                    <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: 0 }}>
                      {user?.university || 'Stanford University'} • {user?.department || 'Computer Science'} • {user?.year || "CS '26"}
                    </p>
                    <span style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>Student Identity Token: 0x88f2...7b21</span>
                  </div>
                </div>

                <button
                  onClick={() => setShowEditModal(true)}
                  className="btn btn-secondary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span>
                  Edit Profile
                </button>
              </div>

              {/* Bio */}
              <div style={{ marginTop: '1.25rem', padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#9CA3AF', marginBottom: 2 }}>
                  About & Focus
                </div>
                <p style={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6, margin: 0 }}>
                  {user?.bio || 'Building distributed systems and algorithmic solvers. Competitive programmer & TA aspirant.'}
                </p>
              </div>

              {/* Stats Bar */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1.25rem' }}>
                {[
                  { label: 'Academic Standing', val: `${user?.gpa || '3.88'} GPA`, icon: 'grade', color: '#B45309', bg: '#FEF3C7' },
                  { label: 'CodeArena XP', val: `${user?.xp || '3,840'} XP`, icon: 'terminal', color: '#2563EB', bg: '#EFF6FF' },
                  { label: 'Daily Solver Streak', val: `${user?.streak || '18'} Days 🔥`, icon: 'local_fire_department', color: '#EA580C', bg: '#FFEDD5' },
                  { label: 'Notes Contributed', val: '14 Vaults', icon: 'menu_book', color: '#15803D', bg: '#DCFCE7' },
                ].map((st) => (
                  <div key={st.label} style={{ padding: '0.875rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: 40, height: 40, borderRadius: '0.5rem', backgroundColor: st.bg, color: st.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined">{st.icon}</span>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', lineHeight: 1.2 }}>{st.val}</div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{st.label}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Badges & Accreditations */}
            <div className="card anim-fade-in-up delay-1" style={{ padding: '1.75rem', backgroundColor: '#FFFFFF' }}>
              <div className="section-header" style={{ marginBottom: '1rem' }}>
                <div>
                  <h2 className="section-title">Collegiate Badges & Achievements</h2>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280' }}>
                    Earned through peer note reviews, algorithmic battle duels, and campus hackathons.
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {badges.map((b) => (
                  <div
                    key={b.title}
                    style={{
                      padding: '1.25rem',
                      borderRadius: '0.75rem',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ width: 44, height: 44, borderRadius: '0.75rem', backgroundColor: b.bg, color: b.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 24, fontVariationSettings: "'FILL' 1" }}>{b.icon}</span>
                    </div>
                    <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827', margin: 0 }}>
                      {b.title}
                    </h3>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0, lineHeight: 1.4 }}>
                      {b.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </main>
      </div>

      {/* Edit Profile Modal */}
      {showEditModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 480, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Edit Student Profile</h3>
              <button onClick={() => setShowEditModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  value={editData.name}
                  onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">University / Institution</label>
                <input
                  type="text"
                  value={editData.university}
                  onChange={(e) => setEditData({ ...editData, university: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Department / Major</label>
                <input
                  type="text"
                  value={editData.department}
                  onChange={(e) => setEditData({ ...editData, department: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Year / Standing</label>
                <input
                  type="text"
                  value={editData.year}
                  onChange={(e) => setEditData({ ...editData, year: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Bio / Academic Focus</label>
                <textarea
                  rows="3"
                  value={editData.bio}
                  onChange={(e) => setEditData({ ...editData, bio: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowEditModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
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
