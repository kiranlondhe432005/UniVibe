import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const defaultMemes = [
  {
    _id: 'm1',
    author: { name: 'Marcus Vance', university: "UC Berkeley '25", dept: 'EECS' },
    timeAgo: '2 hrs ago • Viral on Campus',
    caption: 'When the professor says "The exam will be straightforward and covers only the basics taught in lecture 1" 💀😭',
    imageUrl: 'https://lh3.googleusercontent.com/aida/AEtjO1UrhwqYNMZUMuB-jlKJ2MhP8jDGqTvEOn4jJuiF4KwTI6S-0HyZ9YTuyQQ58y0jM8-dZiTpH2h0DQ0OmhTnbRzRHPym_mXXxSdfcx75YNt52ASdctLQ8WxXMv1a3wHckZeU-nMX_eQBwl0RwfFg_8XPoyLJ1pITjFnbhiLSVscXKqB-NA3NYfYwB8am84ANgLK7if2hJkgTA5PZO_5qnrVkVSdT8Pg286q_FVBJzrIUaLn_7hZwWvrycv0',
    tags: ['#MidtermMadness', '#CSMajorTears', '#ProfQuotes'],
    category: 'exams',
    likesCount: 2420,
    commentsCount: 348,
    isLiked: false,
    isBookmarked: false,
  },
  {
    _id: 'm2',
    author: { name: 'Rhea Kapoor', university: "Stanford '26", dept: 'Pre-Med' },
    timeAgo: '4 hrs ago • Green Library',
    caption: 'POV: You walked into Green Library at 8 PM for "quick light revision" and suddenly it\'s 5:30 AM with 4 empty Red Bulls and 0 memory retention 🫠📚',
    imageUrl: 'https://lh3.googleusercontent.com/aida/AEtjO1V5K2NmwRECvbTK_rpVBpBpgcR4flFz5KDV7r17tETGmD-U_BkoDUZdLgtUPxBXKFOHvOPvb3_EO6UBx3MZ4H_lsbkavxusmkewWN-jlyxGqpMCbZDPnBukdsMJgfnAtI81dLZmoeOQmbDugw6DVd3RIjd4R_9x4s4tVW6COV00kE3lLFoiyAwKRjb4BFCPSLPtC1QekcI97ATrTrWZLqFExU9T8abLi5X43QtPc701C_97k57Fs4D9Dgw',
    tags: ['#HostelLife', '#FinalsWeek', '#StanfordAllNighter'],
    category: 'dorms',
    likesCount: 1890,
    commentsCount: 195,
    isLiked: false,
    isBookmarked: false,
  },
  {
    _id: 'm3',
    author: { name: 'Dev Patel', university: "MIT '25", dept: 'CompSci' },
    timeAgo: '7 hrs ago • Tech Shallows',
    caption: '"One missing semicolon won\'t ruin my whole weekend..." The compiler had other plans 🤡💻',
    imageUrl: 'https://lh3.googleusercontent.com/aida/AEtjO1UTCgIFqNjUPC1docnuj9q6xzq_Lv7nexjV6DvTwSAZvfsKPEPQZf7GdL7fOsnTOf7jIBuUlRm7-rZ7Z1tD5602RRkATweR592FJEkjd9cLP9Pe1-cCzPLfnrX4v820eJIPRyKUGUlVX54d3fQLwFtgcgQrGvuuLRlFrSebNa4LNlQOUABSOPZwhSMJDLz7NweFjPVl3biMe64UZ8zF250ayDwieWfoyhyhQ-kfegNOnqRhvIZoQZ2Snlc',
    tags: ['#DebuggingHell', '#CodeArena', '#StateUnivCS'],
    category: 'cs',
    likesCount: 3105,
    commentsCount: 412,
    isLiked: false,
    isBookmarked: false,
  },
];

export default function MemeZone() {
  const { user, incrementStat } = useAuth();
  const [memes, setMemes] = useState(() => {
    const saved = localStorage.getItem('uvCampusMemes');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return defaultMemes;
  });
  const [category, setCategory] = useState('trending');
  const [showPostModal, setShowPostModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Post form
  const [newCaption, setNewCaption] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newTags, setNewTags] = useState('#CampusLife, #Midterms');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleLike = async (id) => {
    try {
      await axios.post(`${API}/memes/${id}/like`).catch(() => {});
    } catch (e) {}

    setMemes((prev) =>
      prev.map((m) => {
        if (m._id === id) {
          const nextLiked = !m.isLiked;
          return {
            ...m,
            isLiked: nextLiked,
            likesCount: nextLiked ? m.likesCount + 1 : m.likesCount - 1,
          };
        }
        return m;
      })
    );
  };

  const handleBookmark = (id) => {
    setMemes((prev) =>
      prev.map((m) => (m._id === id ? { ...m, isBookmarked: !m.isBookmarked } : m))
    );
    showToast('Saved to your Meme Vault 🔖');
  };

  const handleCreateMeme = async (e) => {
    e.preventDefault();
    const memeItem = {
      _id: 'm-' + Date.now(),
      author: { name: user?.name || 'Campus Scholar', university: user?.university || 'SPPU', dept: user?.department || 'Computer Engineering' },
      timeAgo: 'Just now',
      caption: newCaption,
      imageUrl: newImageUrl || 'https://lh3.googleusercontent.com/aida/AEtjO1UTCgIFqNjUPC1docnuj9q6xzq_Lv7nexjV6DvTwSAZvfsKPEPQZf7GdL7fOsnTOf7jIBuUlRm7-rZ7Z1tD5602RRkATweR592FJEkjd9cLP9Pe1-cCzPLfnrX4v820eJIPRyKUGUlVX54d3fQLwFtgcgQrGvuuLRlFrSebNa4LNlQOUABSOPZwhSMJDLz7NweFjPVl3biMe64UZ8zF250ayDwieWfoyhyhQ-kfegNOnqRhvIZoQZ2Snlc',
      tags: newTags.split(',').map((t) => t.trim()),
      category: 'trending',
      likesCount: 1,
      commentsCount: 0,
      isLiked: true,
      isBookmarked: false,
    };

    try {
      await axios.post(`${API}/memes`, {
        imageUrl: memeItem.imageUrl,
        caption: memeItem.caption,
        tags: memeItem.tags,
      }).catch(() => {});
    } catch (e) {}

    const updatedMemes = [memeItem, ...memes];
    setMemes(updatedMemes);
    localStorage.setItem('uvCampusMemes', JSON.stringify(updatedMemes));
    incrementStat('memesCount', 1);
    incrementStat('xp', 10);
    setShowPostModal(false);
    showToast('🚀 Meme published to campus feed (+10 XP)!');
    setNewCaption('');
    setNewImageUrl('');
  };

  const filterChips = [
    { id: 'trending', label: '🔥 Trending' },
    { id: 'exams', label: '📚 Exams & Midterms' },
    { id: 'dorms', label: '🍕 Hostel Life & Dorms' },
    { id: 'prof', label: '👨‍🏫 Prof Quotes' },
    { id: 'cs', label: '💻 CS & Bug Fixes' },
  ];

  const filteredMemes = memes.filter((m) => {
    if (category === 'trending') return true;
    return m.category === category;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header Banner */}
            <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1.25rem' }}>
              <div style={{ maxWidth: 640 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-amber">
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>mood</span> CAMPUS NEXUS
                  </span>
                  <span className="badge badge-amber streak-halo">
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>local_fire_department</span> 3,420 Memes This Week
                  </span>
                </div>
                <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: '0.375rem' }}>
                  MemeZone
                </h1>
                <p style={{ fontSize: '0.875rem', color: '#6B7280', lineHeight: 1.5 }}>
                  Campus humor, relatable dorm struggles, prof quotes, and exam therapy across 40+ universities.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button
                  onClick={() => setShowPostModal(true)}
                  className="btn btn-primary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                  <span>+ Post a Meme</span>
                </button>
              </div>
            </div>

            {/* Filter Chips Bar */}
            <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  onClick={() => setCategory(chip.id)}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '0.75rem',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid',
                    backgroundColor: category === chip.id ? '#111827' : '#FFFFFF',
                    color: category === chip.id ? '#FFFFFF' : '#4B5563',
                    borderColor: category === chip.id ? '#111827' : '#E5E7EB',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s',
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Main 2-column feed layout */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem', alignItems: 'flex-start' }}>
              
              {/* Left Column: Meme Feed */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {filteredMemes.map((m) => (
                  <article
                    key={m._id}
                    className="card hover-lift anim-fade-in-up"
                    style={{ padding: '1.5rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '1rem' }}
                  >
                    {/* Author header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ width: 40, height: 40, borderRadius: '50%', backgroundColor: '#EDE9FE', color: '#6D28D9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8125rem' }}>
                          {m.author.name.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>{m.author.name}</span>
                            <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>• {m.author.university}</span>
                            <span className="badge badge-gray">{m.author.dept}</span>
                          </div>
                          <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>{m.timeAgo}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => showToast(`Followed @${m.author.name.toLowerCase().replace(' ', '_')}!`)}
                        className="btn btn-secondary btn-press"
                        style={{ height: 30, fontSize: '0.6875rem', padding: '0 0.75rem' }}
                      >
                        + Follow
                      </button>
                    </div>

                    {/* Caption */}
                    <p style={{ fontSize: '0.9375rem', color: '#111827', lineHeight: 1.5, margin: 0 }}>
                      {m.caption}
                    </p>

                    {/* Image */}
                    <div style={{ borderRadius: '0.75rem', overflow: 'hidden', backgroundColor: '#F3F4F6', border: '1px solid #E5E7EB', maxHeight: 480, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <img
                        src={m.imageUrl}
                        alt="Campus Meme"
                        style={{ width: '100%', height: 'auto', maxHeight: 480, objectFit: 'cover' }}
                      />
                    </div>

                    {/* Tags */}
                    <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
                      {m.tags.map((t) => (
                        <span key={t} style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 500 }}>
                          {t}
                        </span>
                      ))}
                    </div>

                    {/* Interaction footer */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem' }}>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => handleLike(m._id)}
                          className="btn-press"
                          aria-label={m.isLiked ? 'Unlike meme' : 'Like meme'}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            padding: '0.375rem 0.875rem',
                            borderRadius: 9999,
                            border: '1px solid',
                            borderColor: m.isLiked ? '#FCA5A5' : '#E5E7EB',
                            backgroundColor: m.isLiked ? '#FEF2F2' : '#F3F4F6',
                            color: m.isLiked ? '#DC2626' : '#111827',
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{
                              fontSize: 17,
                              color: '#EF4444',
                              fontVariationSettings: m.isLiked ? "'FILL' 1" : "'FILL' 0",
                            }}
                          >
                            favorite
                          </span>
                          <span>{m.likesCount.toLocaleString()}</span>
                        </button>

                        <button
                          onClick={() => showToast('💬 Opened 348 student comments!')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            padding: '0.375rem 0.875rem',
                            borderRadius: 9999,
                            backgroundColor: '#F3F4F6',
                            color: '#4B5563',
                            fontSize: '0.8125rem',
                            fontWeight: 500,
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chat_bubble</span>
                          <span>{m.commentsCount}</span>
                        </button>
                      </div>

                      <button
                        onClick={() => handleBookmark(m._id)}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: m.isBookmarked ? '#F59E0B' : '#6B7280',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 20, fontVariationSettings: m.isBookmarked ? "'FILL' 1" : "'FILL' 0" }}>
                          bookmark
                        </span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {/* Right Column: Sticky Stats & Leaders */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* Meme of the Day */}
                <div className="card anim-fade-in-up" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#B45309', fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>workspace_premium</span>
                      MEME OF THE DAY
                    </div>
                    <span className="badge badge-amber">4.8k Upvotes ★</span>
                  </div>

                  <div style={{ borderRadius: '0.5rem', overflow: 'hidden', height: 140, marginBottom: '0.75rem' }}>
                    <img
                      src="https://lh3.googleusercontent.com/aida/AEtjO1UrhwqYNMZUMuB-jlKJ2MhP8jDGqTvEOn4jJuiF4KwTI6S-0HyZ9YTuyQQ58y0jM8-dZiTpH2h0DQ0OmhTnbRzRHPym_mXXxSdfcx75YNt52ASdctLQ8WxXMv1a3wHckZeU-nMX_eQBwl0RwfFg_8XPoyLJ1pITjFnbhiLSVscXKqB-NA3NYfYwB8am84ANgLK7if2hJkgTA5PZO_5qnrVkVSdT8Pg286q_FVBJzrIUaLn_7hZwWvrycv0"
                      alt="MOTD"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#6B7280' }}>
                    <span>Selected by Campus Vote</span>
                    <strong style={{ color: '#111827' }}>Creator: @campus_creator</strong>
                  </div>
                </div>

                {/* Top Meme Lords Leaderboard */}
                <div className="card anim-fade-in-up delay-1" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="material-symbols-outlined">military_tech</span>
                      <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Top Meme Lords</h3>
                    </div>
                    <span className="badge badge-gray">This Week</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    {[
                      { medal: '🥇', handle: '@campus_clown', uni: 'Stanford', karma: '48.2k' },
                      { medal: '🥈', handle: '@code_monkey', uni: 'MIT', karma: '39.5k' },
                      { medal: '🥉', handle: '@caffeine_overflow', uni: 'UC Berkeley', karma: '31.8k' },
                      { medal: '4th', handle: '@hostel_survivor', uni: 'Carnegie Mellon', karma: '24.1k' },
                    ].map((lord) => (
                      <div key={lord.handle} style={{ padding: '0.625rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '1.125rem' }}>{lord.medal}</span>
                          <div>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>{lord.handle}</div>
                            <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{lord.uni}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>{lord.karma}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Trending Campus Tags */}
                <div className="card anim-fade-in-up delay-2" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.75rem', color: '#B45309' }}>
                    <span className="material-symbols-outlined">local_fire_department</span>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827' }}>Trending Tags</h3>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.8125rem' }}>
                    {[
                      { tag: '#HackMIT2025', count: '1.2k posts' },
                      { tag: '#BellmanFordMemes', count: '850 posts' },
                      { tag: '#DiningHallMysteryMeat', count: '620 posts' },
                      { tag: '#8amLecturePain', count: '540 posts' },
                    ].map((t) => (
                      <div key={t.tag} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.375rem 0', borderBottom: '1px solid #F3F4F6' }}>
                        <span style={{ fontWeight: 600, color: '#111827' }}>{t.tag}</span>
                        <span style={{ color: '#6B7280' }}>{t.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>

          </div>
        </main>
      </div>

      {/* Post Meme Modal */}
      {showPostModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 480, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#EA580C', fontSize: 24 }}>sentiment_satisfied</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Post Campus Meme</h3>
              </div>
              <button onClick={() => setShowPostModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateMeme} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Caption / Punchline</label>
                <textarea
                  rows="3"
                  required
                  placeholder="When the compiler throws 100 errors on your first build..."
                  value={newCaption}
                  onChange={(e) => setNewCaption(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Image URL (or leave blank for campus default)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Tags</label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowPostModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Publish Meme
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
