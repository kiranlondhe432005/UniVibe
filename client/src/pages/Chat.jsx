import { useState } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';

const initialConversations = [
  {
    id: 'c1',
    name: 'Priya Singh',
    role: 'Student • Stanford',
    avatar: 'PS',
    online: true,
    lastMsg: 'Did you check the DAG proof on slide 42?',
    time: '2m ago',
    messages: [
      { sender: 'them', text: 'Hey Aarav! Are you working on the CS204 Dynamic Programming problem set?', time: '2:30 PM' },
      { sender: 'me', text: 'Hey Priya! Yes, just finished the memoization part. Stuck a bit on the DAG cycle detection problem.', time: '2:32 PM' },
      { sender: 'them', text: 'Did you check the DAG proof on slide 42? Prof. Mehta added a clean recurrence formula there.', time: '2:34 PM' },
    ],
  },
  {
    id: 'c2',
    name: 'HackMIT 2025 Team Squad',
    role: 'Group • 4 Members',
    avatar: 'HM',
    online: true,
    lastMsg: 'Kevin: Backend API routes are deployed to GCP!',
    time: '15m ago',
    messages: [
      { sender: 'them', text: 'Kevin: Backend API routes are deployed to GCP! Testing socket endpoints now.', time: '1:45 PM' },
      { sender: 'me', text: 'Awesome! I am hooking up the frontend CodeArena client right now.', time: '1:50 PM' },
    ],
  },
  {
    id: 'c3',
    name: 'Prof. Arjun Mehta',
    role: 'Faculty • MIT CS',
    avatar: 'AM',
    online: false,
    lastMsg: 'Your note has been approved and verified for CS305.',
    time: '1h ago',
    messages: [
      { sender: 'them', text: 'Hello Aarav, I reviewed your Network Paging writeup. Clean diagrams and well referenced.', time: '1:10 PM' },
      { sender: 'them', text: 'Your note has been approved and verified for CS305.', time: '1:12 PM' },
      { sender: 'me', text: 'Thank you Professor! Appreciate the feedback on B+ tree indexing.', time: '1:15 PM' },
    ],
  },
];

export default function Chat() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState(initialConversations);
  const [activeConv, setActiveConv] = useState(initialConversations[0]);
  const [inputMsg, setInputMsg] = useState('');

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputMsg.trim()) return;

    const newMsgObj = {
      sender: 'me',
      text: inputMsg.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updated = {
      ...activeConv,
      messages: [...activeConv.messages, newMsgObj],
      lastMsg: inputMsg.trim(),
    };

    setActiveConv(updated);
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConv.id ? updated : c))
    );
    setInputMsg('');

    // Simulated reply after 1.5s
    setTimeout(() => {
      const reply = {
        sender: 'them',
        text: 'Sounds great! Let’s review together during campus study hours.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const repliedConv = {
        ...updated,
        messages: [...updated.messages, reply],
        lastMsg: reply.text,
      };
      setActiveConv(repliedConv);
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? repliedConv : c))
      );
    }, 1500);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '2rem', height: '100vh', boxSizing: 'border-box', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', height: 'calc(100vh - 6.5rem)', display: 'grid', gridTemplateColumns: '320px 1fr', gap: '1.25rem' }}>
            
            {/* Conversation sidebar */}
            <div className="card" style={{ padding: '1rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '0.75rem', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827' }}>Messages</h2>
                <span className="badge badge-green">Live Sync</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {conversations.map((conv) => {
                  const active = activeConv.id === conv.id;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => setActiveConv(conv)}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '0.75rem',
                        border: '1px solid',
                        borderColor: active ? '#111827' : '#E5E7EB',
                        backgroundColor: active ? '#F9FAFB' : '#FFFFFF',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        transition: 'all 0.15s',
                      }}
                    >
                      <div style={{ position: 'relative' }}>
                        <div style={{ width: 40, height: 40, borderRadius: '50%', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8125rem' }}>
                          {conv.avatar}
                        </div>
                        {conv.online && (
                          <span style={{ position: 'absolute', bottom: 0, right: 0, width: 10, height: 10, borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 0 2px #FFFFFF' }} />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {conv.name}
                          </span>
                          <span style={{ fontSize: '0.625rem', color: '#9CA3AF' }}>{conv.time}</span>
                        </div>
                        <p style={{ fontSize: '0.75rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                          {conv.lastMsg}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active chat window */}
            <div className="card" style={{ backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              
              {/* Header */}
              <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: 40, height: 40, borderRadius: '50%', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                    {activeConv.avatar}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827', margin: 0 }}>
                      {activeConv.name}
                    </h3>
                    <span style={{ fontSize: '0.75rem', color: activeConv.online ? '#10B981' : '#6B7280', fontWeight: 500 }}>
                      {activeConv.online ? '● Online Now' : 'Offline'} • {activeConv.role}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-secondary" style={{ padding: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>call</span>
                  </button>
                  <button className="btn btn-secondary" style={{ padding: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>videocam</span>
                  </button>
                </div>
              </div>

              {/* Message scroll area */}
              <div style={{ flex: 1, padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', backgroundColor: '#F9FAFB' }}>
                {activeConv.messages.map((m, idx) => {
                  const isMe = m.sender === 'me';
                  return (
                    <div
                      key={idx}
                      style={{
                        alignSelf: isMe ? 'flex-end' : 'flex-start',
                        maxWidth: '65%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isMe ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <div
                        style={{
                          padding: '0.75rem 1rem',
                          borderRadius: isMe ? '1rem 1rem 0.25rem 1rem' : '1rem 1rem 1rem 0.25rem',
                          backgroundColor: isMe ? '#111827' : '#FFFFFF',
                          color: isMe ? '#FFFFFF' : '#111827',
                          border: isMe ? 'none' : '1px solid #E5E7EB',
                          fontSize: '0.875rem',
                          lineHeight: 1.5,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                        }}
                      >
                        {m.text}
                      </div>
                      <span style={{ fontSize: '0.625rem', color: '#9CA3AF', marginTop: 4 }}>{m.time}</span>
                    </div>
                  );
                })}
              </div>

              {/* Input bar */}
              <form onSubmit={handleSendMessage} style={{ padding: '1rem 1.5rem', borderTop: '1px solid #E5E7EB', display: 'flex', gap: '0.75rem', backgroundColor: '#FFFFFF' }}>
                <input
                  type="text"
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  placeholder={`Message ${activeConv.name}...`}
                  className="form-input"
                  style={{ flex: 1 }}
                />
                <button type="submit" className="btn btn-primary" style={{ padding: '0 1.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>send</span>
                  Send
                </button>
              </form>

            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
