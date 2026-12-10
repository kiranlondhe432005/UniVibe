import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';

export default function ThemeBulbModal({ isOpen, onClose }) {
  const { theme, toggleTheme } = useAuth();
  const isLight = theme !== 'dark';

  const [pullOffset, setPullOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [swinging, setSwinging] = useState(false);
  const [closing, setClosing] = useState(false);
  const [toggledJustNow, setToggledJustNow] = useState(false);

  const dragStartYRef = useRef(0);
  const maxDragRef = useRef(0);
  const triggeredRef = useRef(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setPullOffset(0);
    setDragging(false);
    setSwinging(false);
    setClosing(false);
    setToggledJustNow(false);
    triggeredRef.current = false;
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [isOpen]);

  const triggerPullToggle = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setPullOffset(52);
    setSwinging(true);
    setToggledJustNow(true);
    toggleTheme();

    setTimeout(() => {
      setPullOffset(0);
    }, 160);

    closeTimerRef.current = setTimeout(() => {
      setClosing(true);
      setTimeout(() => {
        onClose();
      }, 280);
    }, 560);
  }, [toggleTheme, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handlePointerDown = (e) => {
    if (triggeredRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStartYRef.current = e.clientY;
    maxDragRef.current = 0;
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!dragging || triggeredRef.current) return;
    const delta = Math.max(0, Math.min(68, e.clientY - dragStartYRef.current));
    if (delta > maxDragRef.current) maxDragRef.current = delta;
    setPullOffset(delta);
  };

  const handlePointerUp = (e) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setDragging(false);
    // Trigger toggle either on a quick click/tap or pulling down >= 26px
    if (pullOffset >= 26 || maxDragRef.current < 8) {
      triggerPullToggle();
    } else {
      setPullOffset(0);
    }
  };

  if (!isOpen) return null;

  const readyToFlip = pullOffset >= 26;

  return createPortal(
    <div
      data-bulb-modal="true"
      className="uv-bulb-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !triggeredRef.current) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        background: isLight
          ? 'radial-gradient(circle at 50% 34%, rgba(254, 240, 138, 0.28), rgba(0, 0, 0, 0.78) 62%)'
          : 'radial-gradient(circle at 50% 34%, rgba(24, 24, 24, 0.78), rgba(0, 0, 0, 0.94) 70%)',
        backdropFilter: 'blur(8px)',
        opacity: closing ? 0 : 1,
        transition: 'opacity 0.28s ease, background 0.45s ease',
      }}
    >
      <div
        data-bulb-modal="true"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 360,
          maxHeight: '92vh',
          overflowY: 'auto',
          overflowX: 'hidden',
          borderRadius: '1.75rem',
          padding: '0 1.5rem 1.75rem',
          background: isLight
            ? 'linear-gradient(180deg, #171717 0%, #222222 48%, #141414 100%)'
            : 'linear-gradient(180deg, #000000 0%, #0A0A0A 65%, #111111 100%)',
          border: isLight
            ? '1px solid rgba(253, 224, 71, 0.34)'
            : '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: isLight
            ? '0 25px 60px rgba(0,0,0,0.45), 0 0 80px rgba(250, 204, 21, 0.18)'
            : '0 25px 60px rgba(0,0,0,0.75)',
          transform: closing ? 'scale(0.92) translateY(10px)' : 'scale(1) translateY(0)',
          transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          color: '#F8FAFC',
          textAlign: 'center',
          userSelect: 'none',
        }}
      >
        {/* Warm radial ceiling light wash when bulb is ON */}
        <div
          style={{
            position: 'absolute',
            top: -20,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 300,
            height: 300,
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(253, 224, 71, 0.36) 0%, rgba(251, 191, 36, 0.14) 42%, transparent 72%)',
            opacity: isLight ? 1 : 0,
            transition: 'opacity 0.35s ease',
            pointerEvents: 'none',
          }}
        />

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close theme lamp popup"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            width: 32,
            height: 32,
            borderRadius: '50%',
            backgroundColor: 'rgba(255,255,255,0.08)',
            color: '#CBD5E1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            zIndex: 4,
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
        </button>

        {/* Hanging Bulb & Interactive Pull-Cord Scene */}
        <div
          style={{
            position: 'relative',
            height: 255,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <svg
            width="230"
            height="250"
            viewBox="0 0 230 250"
            style={{ overflow: 'visible' }}
          >
            <defs>
              <radialGradient id="uvBulbGlowGrad" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="45%" stopColor="#FDE047" />
                <stop offset="100%" stopColor="#F59E0B" />
              </radialGradient>
              <linearGradient id="uvSocketGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="50%" stopColor="#94A3B8" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
            </defs>

            {/* Ceiling Mount Canopy */}
            <rect x="78" y="0" width="74" height="10" rx="5" fill="#334155" />

            {/* Hanging Bulb Group (with gentle swing animation on toggle) */}
            <g
              style={{
                transformOrigin: '105px 6px',
                animation: swinging ? 'uvBulbSwing 0.9s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
              }}
            >
              {/* Main power wire */}
              <line x1="105" y1="8" x2="105" y2="74" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />

              {/* Outer glow halo */}
              <circle
                cx="105"
                cy="132"
                r="56"
                fill="rgba(253, 224, 71, 0.24)"
                style={{
                  opacity: isLight ? 1 : 0,
                  transformOrigin: '105px 132px',
                  transform: isLight ? 'scale(1)' : 'scale(0.65)',
                  transition: 'opacity 0.32s ease, transform 0.35s ease',
                }}
              />

              {/* Socket cap */}
              <rect x="91" y="72" width="28" height="14" rx="4" fill="url(#uvSocketGrad)" />
              <rect x="93" y="85" width="24" height="7" rx="3" fill="#475569" />

              {/* Bulb glass envelope */}
              <path
                d="M93 92 C73 102, 70 130, 82 149 C90 160, 94 166, 95 173 L115 173 C116 166, 120 160, 128 149 C140 130, 137 102, 117 92 Z"
                fill={isLight ? 'url(#uvBulbGlowGrad)' : '#1E293B'}
                stroke={isLight ? '#FEF08A' : '#475569'}
                strokeWidth="2.5"
                style={{
                  filter: isLight
                    ? 'drop-shadow(0 0 22px rgba(253, 224, 71, 0.85))'
                    : 'none',
                  transition: 'all 0.28s ease',
                }}
              />

              {/* Filament stems + glowing coil */}
              <path
                d="M99 170 L99 132 L103 125 L107 132 L111 125 L111 170"
                fill="none"
                stroke={isLight ? '#FFFBEB' : '#475569'}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ transition: 'stroke 0.25s ease' }}
              />

              {/* Glass reflection highlight */}
              <path
                d="M84 114 C81 124, 83 134, 89 143"
                fill="none"
                stroke={isLight ? 'rgba(255,255,255,0.75)' : 'rgba(148,163,184,0.28)'}
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            {/* Interactive Pull Cord / Wire (Right side of bulb, elastically stretches down) */}
            <g
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => {
                setDragging(false);
                if (!triggeredRef.current) setPullOffset(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerPullToggle();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={isLight ? 'Pull cord to switch off bulb and enable Dark Mode' : 'Pull cord to switch on bulb and enable Light Mode'}
              style={{ cursor: dragging ? 'grabbing' : 'grab', outline: 'none' }}
            >
              {/* Invisible wide touch hit area for easy dragging/clicking */}
              <rect x="142" y="10" width="44" height={195 + pullOffset} fill="transparent" />

              {/* Ceiling eyelet */}
              <circle cx="164" cy="12" r="4" fill="#94A3B8" />

              {/* Elastic braided cord line */}
              <line
                x1="164"
                y1="14"
                x2="164"
                y2={158 + pullOffset}
                stroke={readyToFlip ? '#FBBF24' : '#CBD5E1'}
                strokeWidth="3"
                strokeDasharray="4 3"
                strokeLinecap="round"
                style={{
                  transition: dragging ? 'none' : 'all 0.36s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              />

              {/* Pull Bead + Tassel Handle */}
              <g
                style={{
                  transform: `translateY(${pullOffset}px)`,
                  transition: dragging ? 'none' : 'transform 0.36s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              >
                <circle cx="164" cy="158" r="5" fill="#94A3B8" />
                <rect
                  x="155"
                  y="163"
                  width="18"
                  height="26"
                  rx="9"
                  fill={readyToFlip ? '#F59E0B' : isLight ? '#FDE047' : '#38BDF8'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  style={{
                    filter: readyToFlip
                      ? 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.9))'
                      : 'drop-shadow(0 4px 8px rgba(0,0,0,0.4))',
                  }}
                />
                <circle cx="164" cy="176" r="3" fill="#0F172A" opacity="0.45" />
              </g>
            </g>
          </svg>
        </div>

        {/* Status Copy & Action Hint */}
        <div style={{ position: 'relative', zIndex: 2 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.25rem 0.75rem',
              borderRadius: 9999,
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              backgroundColor: isLight ? 'rgba(253, 224, 71, 0.16)' : 'rgba(56, 189, 248, 0.14)',
              color: isLight ? '#FDE047' : '#38BDF8',
              border: isLight ? '1px solid rgba(253, 224, 71, 0.35)' : '1px solid rgba(56, 189, 248, 0.3)',
              marginBottom: '0.5rem',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                backgroundColor: isLight ? '#FDE047' : '#64748B',
                boxShadow: isLight ? '0 0 8px #FDE047' : 'none',
              }}
            />
            {isLight ? 'Light Mode Active' : 'Dark Mode Active'}
          </div>

          <h3 style={{ fontSize: '1.125rem', fontWeight: 800, margin: '0 0 0.25rem', color: '#FFFFFF' }}>
            {toggledJustNow
              ? isLight
                ? 'Lights On! Switching to Light Mode...'
                : 'Lights Out! Switching to Dark Mode...'
              : isLight
              ? 'Pull the wire to turn Dark Mode ON'
              : 'Pull the wire to turn Light Mode ON'}
          </h3>
          <p style={{ fontSize: '0.8125rem', color: '#94A3B8', margin: '0 0 1rem' }}>
            {readyToFlip
              ? 'Release the cord now!'
              : 'Drag down or tap the glowing pull handle on the right.'}
          </p>

          <button
            type="button"
            onClick={triggerPullToggle}
            style={{
              padding: '0.55rem 1.15rem',
              borderRadius: '0.75rem',
              border: '1px solid rgba(255,255,255,0.2)',
              backgroundColor: isLight ? '#000000' : '#FDE047',
              color: isLight ? '#FAFAFA' : '#000000',
              fontSize: '0.8125rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              {isLight ? 'dark_mode' : 'lightbulb'}
            </span>
            <span>{isLight ? 'Pull Cord • Turn Off (Dark)' : 'Pull Cord • Turn On (Light)'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
