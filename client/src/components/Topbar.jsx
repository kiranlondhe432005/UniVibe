import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Topbar({ onSearch }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [showQuickMenu, setShowQuickMenu] = useState(false);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(query);
    } else if (query.trim()) {
      navigate(`/notes?search=${encodeURIComponent(query)}`);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'UV';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <header
      style={{
        position: 'fixed',
        top: 0,
        left: 256,
        right: 0,
        height: 64,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid #E5E7EB',
        zIndex: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 2rem',
      }}
    >
      {/* Search Input and Quick Create */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, maxWidth: 560 }}>
        <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
          <span
            className="material-symbols-outlined"
            style={{
              position: 'absolute',
              left: '0.875rem',
              color: '#9CA3AF',
              fontSize: 19,
              pointerEvents: 'none',
            }}
          >
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (onSearch) onSearch(e.target.value);
            }}
            placeholder="Search students, notes, memes, events..."
            style={{
              width: '100%',
              paddingLeft: '2.5rem',
              paddingRight: '1rem',
              paddingTop: '0.5rem',
              paddingBottom: '0.5rem',
              borderRadius: '0.75rem',
              backgroundColor: '#F9FAFB',
              border: '1px solid #E5E7EB',
              color: '#111827',
              fontSize: '0.8125rem',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
          />
        </form>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setShowQuickMenu(!showQuickMenu)}
            style={{
              height: 36,
              padding: '0 0.875rem',
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#111827',
              fontSize: '0.8125rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              add
            </span>
            <span>New</span>
          </button>

          {showQuickMenu && (
            <div
              style={{
                position: 'absolute',
                top: 44,
                left: 0,
                width: 180,
                backgroundColor: '#FFFFFF',
                borderRadius: '0.75rem',
                border: '1px solid #E5E7EB',
                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                padding: '0.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
                zIndex: 60,
              }}
            >
              <Link
                to="/notes"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#16A34A' }}>
                  description
                </span>
                Upload Notes
              </Link>
              <Link
                to="/memes"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#EA580C' }}>
                  sentiment_satisfied
                </span>
                Post Meme
              </Link>
              <Link
                to="/events"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#3B82F6' }}>
                  calendar_month
                </span>
                Host Event
              </Link>
              <Link
                to="/discussions"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#8B5CF6' }}>
                  forum
                </span>
                Start Discussion
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Action icons & User indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
          <Link
            to="/chat"
            style={{
              width: 36,
              height: 36,
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#6B7280',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            title="Messages"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>
              chat_bubble
            </span>
          </Link>

          <Link
            to="/notifications"
            style={{
              position: 'relative',
              width: 36,
              height: 36,
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#6B7280',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            title="Notifications"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>
              notifications
            </span>
            <span
              style={{
                position: 'absolute',
                top: 7,
                right: 7,
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: '#EF4444',
                boxShadow: '0 0 0 2px #FFFFFF',
              }}
            />
          </Link>
        </div>

        <div style={{ width: 1, height: 24, backgroundColor: '#E5E7EB' }} />

        {/* User Pill with online beacon */}
        <Link
          to="/profile"
          style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', textDecoration: 'none' }}
        >
          <div style={{ position: 'relative' }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                backgroundColor: '#111827',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.8125rem',
                fontWeight: 700,
              }}
            >
              {getInitials(user?.name)}
            </div>
            <span
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 10,
                height: 10,
                borderRadius: '50%',
                backgroundColor: '#10B981',
                boxShadow: '0 0 0 2px #FFFFFF',
              }}
              title="Online"
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', lineHeight: 1.2 }}>
              {user?.name || 'Aarav Sharma'}
            </span>
            <span style={{ fontSize: '0.6875rem', color: '#10B981', fontWeight: 500 }}>Active Now</span>
          </div>
        </Link>
      </div>
    </header>
  );
}
