import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';

export default function LiveNotificationToast() {
  const { liveNotifToasts, dismissNotifToast } = useSocket() || {};
  const navigate = useNavigate();

  if (!Array.isArray(liveNotifToasts) || liveNotifToasts.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 76,
        right: 20,
        zIndex: 1150,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.625rem',
        maxWidth: 360,
        width: 'calc(100vw - 40px)',
        pointerEvents: 'none',
      }}
    >
      {liveNotifToasts.map((t) => {
        const sender = t.sender && typeof t.sender === 'object' ? t.sender : null;
        const avatar = sender?.profilePicture || sender?.avatar || t.senderAvatar || '';
        const iconName =
          t.type === 'message'
            ? 'chat_bubble'
            : t.type === 'share'
            ? 'share'
            : t.type === 'follow'
            ? 'person_add'
            : 'notifications';

        return (
          <div
            key={t.toastId}
            className="anim-fade-in-up"
            onClick={() => {
              dismissNotifToast(t.toastId);
              if (t.link) {
                navigate(t.link);
              } else {
                navigate('/notifications');
              }
            }}
            style={{
              pointerEvents: 'auto',
              cursor: 'pointer',
              backgroundColor: '#111827',
              color: '#FFFFFF',
              borderRadius: '0.875rem',
              padding: '0.85rem 1rem',
              boxShadow: '0 18px 40px rgba(0, 0, 0, 0.28)',
              border: '1px solid #374151',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
            }}
          >
            {avatar ? (
              <img
                src={avatar}
                alt={t.senderName || 'User'}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  flexShrink: 0,
                  border: '1.5px solid #3B82F6',
                }}
              />
            ) : (
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '0.625rem',
                  backgroundColor: '#1E293B',
                  color: '#60A5FA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  {iconName}
                </span>
              </div>
            )}

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#93C5FD', marginBottom: 2 }}>
                {t.title || 'New Notification'}
              </div>
              <div
                style={{
                  fontSize: '0.8125rem',
                  color: '#F3F4F6',
                  lineHeight: 1.35,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                }}
              >
                {t.message}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissNotifToast(t.toastId);
              }}
              style={{
                color: '#9CA3AF',
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
              aria-label="Dismiss notification"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
