import { useEffect, useRef, useState } from 'react';
import { useSocket } from '../context/SocketContext';

function formatDuration(ms) {
  if (!ms || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function CallOverlay() {
  const {
    callState,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    callError,
    setCallError,
    acceptIncomingCall,
    rejectIncomingCall,
    endCall,
    toggleMute,
    toggleCamera,
  } = useSocket();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, callState?.mode]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, callState?.mode]);

  useEffect(() => {
    if (callState?.mode !== 'active' || !callState?.startedAt) {
      setElapsed(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsed(Date.now() - callState.startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState?.mode, callState?.startedAt]);

  if (!callState && !callError) return null;

  // Error toast banner when a call cannot be placed
  if (!callState && callError) {
    return (
      <div
        className="anim-fade-in-up"
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 1200,
          backgroundColor: '#111827',
          color: '#FFFFFF',
          borderRadius: '0.875rem',
          padding: '0.875rem 1.25rem',
          boxShadow: '0 20px 45px rgba(0,0,0,0.35)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          maxWidth: 380,
          border: '1px solid #374151',
        }}
      >
        <span className="material-symbols-outlined" style={{ color: '#F87171', fontSize: 22 }}>
          call_end
        </span>
        <div style={{ fontSize: '0.8125rem', flex: 1 }}>{callError}</div>
        <button
          onClick={() => setCallError('')}
          style={{ color: '#9CA3AF', cursor: 'pointer', display: 'flex' }}
          aria-label="Dismiss"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
        </button>
      </div>
    );
  }

  const peer = callState.peer || {};
  const initials = (peer.name || 'UV')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const isVideo = callState.callType === 'video';

  // Incoming Call Popup
  if (callState.mode === 'incoming') {
    return (
      <div
        className="anim-fade-in"
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          backdropFilter: 'blur(6px)',
          zIndex: 1200,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}
      >
        <div
          className="card anim-fade-in-up"
          style={{
            width: '100%',
            maxWidth: 380,
            padding: '2rem',
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            border: '1px solid #334155',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div style={{ position: 'relative' }}>
            {peer.profilePicture || peer.avatar ? (
              <img
                src={peer.profilePicture || peer.avatar}
                alt={peer.name}
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #10B981',
                }}
              />
            ) : (
              <div
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: '50%',
                  backgroundColor: '#1E293B',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.75rem',
                  fontWeight: 800,
                  border: '3px solid #10B981',
                }}
              >
                {initials}
              </div>
            )}
            <span
              className="beacon"
              style={{
                position: 'absolute',
                bottom: 2,
                right: 2,
                width: 24,
                height: 24,
                borderRadius: '50%',
                backgroundColor: '#10B981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#FFFFFF' }}>
                {isVideo ? 'videocam' : 'call'}
              </span>
            </span>
          </div>

          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#34D399' }}>
              Incoming {isVideo ? 'Video' : 'Voice'} Call
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '4px 0 2px', color: '#FFFFFF' }}>
              {peer.name}
            </h3>
            <div style={{ fontSize: '0.8125rem', color: '#94A3B8' }}>@{peer.username || 'univibe'}</div>
          </div>

          <div style={{ display: 'flex', gap: '1rem', width: '100%', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={rejectIncomingCall}
              className="btn btn-press"
              style={{
                flex: 1,
                backgroundColor: '#DC2626',
                color: '#FFFFFF',
                padding: '0.75rem 1rem',
                borderRadius: '0.875rem',
                fontWeight: 700,
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>call_end</span>
              Reject
            </button>
            <button
              type="button"
              onClick={acceptIncomingCall}
              className="btn btn-press"
              style={{
                flex: 1,
                backgroundColor: '#16A34A',
                color: '#FFFFFF',
                padding: '0.75rem 1rem',
                borderRadius: '0.875rem',
                fontWeight: 700,
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                {isVideo ? 'videocam' : 'call'}
              </span>
              Accept
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Outgoing or Active Call Modal
  return (
    <div
      className="anim-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 1200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      {!isVideo && <audio ref={remoteAudioRef} autoPlay playsInline />}
      <div
        className="card anim-fade-in-up"
        style={{
          width: '100%',
          maxWidth: isVideo ? 820 : 400,
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          border: '1px solid #334155',
          overflow: 'hidden',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top bar */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderBottom: '1px solid #1E293B',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.9375rem', fontWeight: 800 }}>{peer.name}</div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
              @{peer.username || 'univibe'} •{' '}
              {callState.mode === 'active' ? `Connected • ${formatDuration(elapsed)}` : callState.statusText}
            </div>
          </div>
          <span
            style={{
              padding: '3px 10px',
              borderRadius: 9999,
              fontSize: '0.6875rem',
              fontWeight: 700,
              backgroundColor: callState.mode === 'active' ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
              color: callState.mode === 'active' ? '#34D399' : '#FCD34D',
            }}
          >
            {isVideo ? 'Live Video Call' : 'Voice Call'}
          </span>
        </div>

        {/* Media stage */}
        {isVideo ? (
          <div style={{ position: 'relative', height: 440, backgroundColor: '#020617', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            {callState.mode !== 'active' && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(2, 6, 23, 0.72)' }}>
                <div style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: 4 }}>{callState.statusText}</div>
                <div style={{ fontSize: '0.8125rem', color: '#94A3B8' }}>Waiting for {peer.name} to accept...</div>
              </div>
            )}

            {/* Local Picture-in-Picture */}
            <div
              style={{
                position: 'absolute',
                bottom: 16,
                right: 16,
                width: 170,
                height: 120,
                borderRadius: '0.75rem',
                overflow: 'hidden',
                border: '2px solid #334155',
                backgroundColor: '#1E293B',
                boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
              }}
            >
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
              />
              {isCameraOff && (
                <div style={{ position: 'absolute', inset: 0, backgroundColor: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: '#94A3B8' }}>
                  Camera Off
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ padding: '3rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', backgroundColor: '#0B1120' }}>
            {peer.profilePicture || peer.avatar ? (
              <img
                src={peer.profilePicture || peer.avatar}
                alt={peer.name}
                style={{ width: 96, height: 96, borderRadius: '50%', objectFit: 'cover', border: '3px solid #3B82F6' }}
              />
            ) : (
              <div
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  backgroundColor: '#1E293B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2rem',
                  fontWeight: 800,
                  border: '3px solid #3B82F6',
                }}
              >
                {initials}
              </div>
            )}
            <div style={{ fontSize: '1.125rem', fontWeight: 700 }}>{peer.name}</div>
            <div style={{ fontSize: '0.875rem', color: callState.mode === 'active' ? '#34D399' : '#94A3B8' }}>
              {callState.mode === 'active' ? `Voice Connected • ${formatDuration(elapsed)}` : callState.statusText}
            </div>
          </div>
        )}

        {/* Controls */}
        <div
          style={{
            padding: '1rem 1.5rem',
            backgroundColor: '#0F172A',
            borderTop: '1px solid #1E293B',
            display: 'flex',
            justifyContent: 'center',
            gap: '1rem',
          }}
        >
          <button
            type="button"
            onClick={toggleMute}
            className="btn-press"
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              backgroundColor: isMuted ? '#EF4444' : '#1E293B',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid #334155',
            }}
            title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          >
            <span className="material-symbols-outlined">{isMuted ? 'mic_off' : 'mic'}</span>
          </button>

          {isVideo && (
            <button
              type="button"
              onClick={toggleCamera}
              className="btn-press"
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                backgroundColor: isCameraOff ? '#EF4444' : '#1E293B',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid #334155',
              }}
              title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              <span className="material-symbols-outlined">{isCameraOff ? 'videocam_off' : 'videocam'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={endCall}
            className="btn-press"
            style={{
              height: 48,
              padding: '0 1.5rem',
              borderRadius: 9999,
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span className="material-symbols-outlined">call_end</span>
            End Call
          </button>
        </div>
      </div>
    </div>
  );
}
