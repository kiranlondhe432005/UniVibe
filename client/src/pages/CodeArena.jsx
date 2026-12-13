import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { getEffectiveStreak } from '../utils/streak';
import confetti from 'canvas-confetti';
import axios from 'axios';
import { problems } from '../data/dsaProblems';

export default function CodeArena() {
  const { user, markProblemSolved } = useAuth();
  const [selectedProblem, setSelectedProblem] = useState(problems[0]);
  const language = 'C++';

  // Blank by default for every problem (user writes their own C++ code)
  const [codeMap, setCodeMap] = useState({});
  const currentCode = codeMap[selectedProblem.id] ?? '';

  const [testResult, setTestResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [showRankModal, setShowRankModal] = useState(false);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    if (!showRankModal) return;
    let cancelled = false;
    setLoadingLeaderboard(true);
    axios
      .get(`${API}/users/leaderboard`)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data)) {
          setLeaderboard(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingLeaderboard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showRankModal]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleSelectProblem = (prob) => {
    setSelectedProblem(prob);
    setTestResult(null);
  };

  const handleCodeChange = (newVal) => {
    setCodeMap((prev) => ({
      ...prev,
      [selectedProblem.id]: newVal,
    }));
  };

  const handleClearCode = () => {
    handleCodeChange('');
    setTestResult(null);
    showToast('Editor cleared');
  };

  // RUN CODE (Compiles C++ with g++ and tests sample test case)
  const handleRunCode = async () => {
    if (!currentCode.trim()) {
      setTestResult({
        status: 'Error',
        error: 'Editor is empty. Please write your C++ solution before running.',
        passed: 0,
        total: 1,
      });
      return;
    }

    setRunning(true);
    setTestResult(null);

    try {
      const res = await axios.post(`${API}/code/run`, {
        problemId: selectedProblem.id,
        language,
        code: currentCode,
      });

      const result = res.data;
      setTestResult(result);

      if (result.status === 'Passed') {
        showToast('✓ Compiled & passed sample test case!');
      } else if (result.status === 'Wrong Answer') {
        showToast('✗ Rejected: Wrong Answer on sample test case');
      } else if (result.status === 'Compilation Error') {
        showToast('✗ Compilation Error: Check g++ output below');
      } else {
        showToast('✗ Execution Error: Check console below');
      }
    } catch (err) {
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'C++ Compiler Service unreachable. Please ensure the UniVibe server (with g++) is running and you are logged in.';
      setTestResult({
        status: 'Error',
        error: errMsg,
        passed: 0,
        total: 1,
      });
      showToast('✗ Compiler check failed');
    } finally {
      setRunning(false);
    }
  };

  // SUBMIT SOLUTION (Compiles C++ with g++ and checks all test cases)
  const handleSubmit = async () => {
    if (!currentCode.trim()) {
      setTestResult({
        status: 'Error',
        error: 'Editor is empty. Please write your C++ solution before submitting.',
        passed: 0,
        total: selectedProblem.testCases.length,
      });
      return;
    }

    setRunning(true);
    setTestResult(null);

    try {
      const res = await axios.post(`${API}/code/submit`, {
        problemId: selectedProblem.id,
        language,
        code: currentCode,
      });

      const finalResult = res.data;
      setTestResult(finalResult);

      if (finalResult.status === 'Accepted' || finalResult.status === 'Passed') {
        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.6 },
        });

        const awardedXp =
          finalResult.earnedXp !== undefined ? finalResult.earnedXp : selectedProblem.xp;
        markProblemSolved(selectedProblem.id, awardedXp, finalResult.userStats || null);

        if (awardedXp > 0) {
          showToast(`🎉 Compiled & Accepted! +${awardedXp} Academic XP added!`);
        } else {
          showToast('✓ Compiled & Accepted! Daily streak updated.');
        }
      } else if (finalResult.status === 'Wrong Answer') {
        showToast('✗ Solution Rejected: Wrong Answer');
      } else if (finalResult.status === 'Compilation Error') {
        showToast('✗ Solution Rejected: C++ Compilation Error');
      } else {
        showToast('✗ Submission Rejected: Check compiler output');
      }
    } catch (err) {
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        'C++ Compiler Service unreachable. Please ensure the UniVibe server (with g++) is running and you are logged in.';
      setTestResult({
        status: 'Error',
        error: errMsg,
        passed: 0,
        total: selectedProblem.testCases.length,
      });
      showToast('✗ Compiler check failed');
    } finally {
      setRunning(false);
    }
  };

  const solvedIds = Array.isArray(user?.solvedProblems) ? user.solvedProblems : [];
  const solvedCount = Number(user?.problemsSolved) || 0;
  const xp = Number(user?.xp) || 0;
  const streak = getEffectiveStreak(user?.streak, user?.lastProblemSolvedDate);

  // Filter problems
  const topics = ['All', 'Arrays', 'Strings', 'Math', 'Searching', 'Hash Map', 'Dynamic Programming', 'Bit Manipulation'];
  const filteredProblems = problems.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.topic.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    const matchesTopic = selectedTopic === 'All' || p.topic === selectedTopic;
    return matchesSearch && matchesTopic;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Top Section: Bento Progress & Stats */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#B45309' }}>terminal</span>
                    <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>CodeArena</h1>
                    <span className="badge badge-amber">25 Core DSA Problems</span>
                  </div>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginTop: 2 }}>
                    C++ Algorithmic Arena • Real GCC (g++) Compilation &amp; Test Case Verification
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  <span className="badge badge-green" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#16A34A', display: 'inline-block' }} />
                    Live Compiler: C++ (g++ GCC)
                  </span>
                </div>
              </div>

              {/* Bento Grid */}
              <div className="uv-grid-4">
                {/* Solved Problems */}
                <div className="card anim-fade-in-up" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Problems Solved</span>
                    <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#DCFCE7', color: '#15803D', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>task_alt</span>
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>
                      {solvedCount} <span style={{ fontSize: '0.875rem', color: '#6B7280', fontWeight: 500 }}>/ 25</span>
                    </div>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#15803D' }}>
                      {Math.round((solvedCount / 25) * 100)}% Curriculum Complete
                    </span>
                  </div>
                  <div className="progress-bar-track" style={{ height: 6 }}>
                    <div className="progress-bar-fill" style={{ width: `${Math.min(100, (solvedCount / 25) * 100)}%`, backgroundColor: '#16A34A' }} />
                  </div>
                </div>

                {/* Daily Streak */}
                <div className="card anim-fade-in-up delay-1" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Daily Streak</span>
                    <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#FFEDD5', color: '#EA580C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>local_fire_department</span>
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>
                      {streak} {streak === 1 ? 'Day' : 'Days'}
                    </div>
                    <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                      +1/day (1+ solved). Miss a day = 0
                    </span>
                  </div>
                  <div className="progress-bar-track" style={{ height: 6 }}>
                    <div className="progress-bar-fill" style={{ width: `${Math.min(100, streak * 10)}%`, backgroundColor: '#EA580C' }} />
                  </div>
                </div>

                {/* Academic XP */}
                <div className="card anim-fade-in-up delay-2" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Academic XP</span>
                    <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>stars</span>
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>{xp.toLocaleString()} XP</div>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#B45309' }}>
                      {xp === 0 ? 'Tier 0 Candidate' : xp < 200 ? 'Tier 1 Novice' : xp < 1000 ? 'Tier 2 Intermediate' : 'Tier 4 Elite Solver'}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>+10 XP per accepted solution</span>
                </div>

                {/* Campus Leaderboard Status */}
                <div className="card anim-fade-in-up delay-3" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Campus Standing</span>
                    <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>military_tech</span>
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827' }}>
                      {xp === 0 ? 'Unranked' : `#${Math.max(1, 100 - Math.floor(xp / 40))} Standing`}
                    </div>
                    <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{user?.university || 'University'}</span>
                  </div>
                  <button
                    onClick={() => setShowRankModal(true)}
                    className="btn btn-secondary btn-press"
                    style={{ fontSize: '0.6875rem', padding: '0.25rem 0.5rem', height: 26, alignSelf: 'flex-start' }}
                  >
                    View Leaderboard
                  </button>
                </div>
              </div>

              {/* Compiler Info Banner */}
              <div style={{ padding: '0.75rem 1.25rem', borderRadius: '0.75rem', backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', color: '#B45309' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem' }}>
                  <span className="material-symbols-outlined" style={{ color: '#F59E0B' }}>bolt</span>
                  <span>
                    <strong>Real C++ Compiler Verification:</strong> Every submission is compiled with <code>g++</code> and tested against hidden &amp; sample test cases. Compilation or logic errors are rejected immediately.
                  </span>
                </div>
                <span style={{ padding: '2px 8px', borderRadius: 9999, backgroundColor: '#FFFFFF', fontSize: '0.6875rem', fontWeight: 800, border: '1px solid #FDE68A', whiteSpace: 'nowrap' }}>
                  C++ Only (g++)
                </span>
              </div>
            </section>

            {/* Problem Workspace: 2 Column Layout */}
            <section className="uv-grid-arena">
              {/* Problem List Archive (1 to 25) */}
              <div className="card anim-fade-in-up" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#111827' }}>
                    Curated Archive ({filteredProblems.length} / 25)
                  </h3>
                  <span style={{ fontSize: '0.6875rem', color: '#16A34A', fontWeight: 600 }}>
                    {solvedCount} Solved
                  </span>
                </div>

                {/* Search */}
                <input
                  type="text"
                  placeholder="Search DSA problems (e.g. reverse, fibonacci)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="form-input"
                  style={{ fontSize: '0.75rem', padding: '0.375rem 0.625rem' }}
                />

                {/* Topic Filter Chips */}
                <div style={{ display: 'flex', gap: '0.375rem', overflowX: 'auto', paddingBottom: 4 }}>
                  {topics.map((t) => (
                    <button
                      key={t}
                      onClick={() => setSelectedTopic(t)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 9999,
                        fontSize: '0.6875rem',
                        fontWeight: 600,
                        border: '1px solid',
                        backgroundColor: selectedTopic === t ? '#111827' : '#F9FAFB',
                        color: selectedTopic === t ? '#FFFFFF' : '#4B5563',
                        borderColor: selectedTopic === t ? '#111827' : '#E5E7EB',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {/* Problem Cards List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', maxHeight: '580px', overflowY: 'auto', paddingRight: 4 }}>
                  {filteredProblems.map((p) => {
                    const active = selectedProblem.id === p.id;
                    const isSolved = solvedIds.includes(p.id);

                    return (
                      <div
                        key={p.id}
                        onClick={() => handleSelectProblem(p)}
                        style={{
                          padding: '0.75rem',
                          borderRadius: '0.625rem',
                          border: active ? '2px solid #111827' : '1px solid #E5E7EB',
                          backgroundColor: active ? '#FFFFFF' : '#F9FAFB',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 }}>
                          <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', lineHeight: 1.3 }}>
                            {p.title}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                            {isSolved && (
                              <span style={{ color: '#16A34A', display: 'flex', alignItems: 'center' }} title="Solved">
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check_circle</span>
                              </span>
                            )}
                            <span style={{ fontSize: '0.625rem', fontWeight: 800, padding: '1px 5px', borderRadius: 4, backgroundColor: '#FEF3C7', color: '#B45309' }}>
                              +{p.xp} XP
                            </span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.6875rem' }}>
                          <span style={{ color: p.difficulty === 'Easy' ? '#16A34A' : '#2563EB', fontWeight: 600 }}>
                            ● {p.difficulty}
                          </span>
                          <span style={{ color: '#6B7280' }}>{p.topic}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Code Studio Editor & Execution */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Problem Statement Card */}
                <div className="card anim-fade-in-up" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className={`badge ${selectedProblem.difficulty === 'Easy' ? 'badge-green' : 'badge-blue'}`}>
                        {selectedProblem.difficulty}
                      </span>
                      <span className="badge badge-amber">{selectedProblem.endorsed}</span>
                      <span className="badge badge-gray">{selectedProblem.topic}</span>
                    </div>
                    {solvedIds.includes(selectedProblem.id) && (
                      <span className="badge badge-green">
                        <span className="material-symbols-outlined" style={{ fontSize: 13 }}>verified</span>
                        Solved by You
                      </span>
                    )}
                  </div>

                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', marginBottom: '0.5rem' }}>
                    {selectedProblem.title}
                  </h2>
                  <p style={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6, whiteSpace: 'pre-line', marginBottom: '1rem' }}>
                    {selectedProblem.description}
                  </p>

                  <div style={{ padding: '0.625rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', fontSize: '0.75rem', fontFamily: 'monospace', color: '#1E3A8A', marginBottom: '0.75rem' }}>
                    <strong>Required C++ Function Signature:</strong>{' '}
                    <code>{selectedProblem.cppSignature}</code>
                  </div>

                  <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                    <div><strong>Sample Input:</strong> {selectedProblem.sampleInput}</div>
                    <div style={{ marginTop: 2 }}><strong>Expected Output:</strong> {selectedProblem.sampleOutput}</div>
                    <div style={{ color: '#6B7280', marginTop: 4 }}><strong>Explanation:</strong> {selectedProblem.explanation}</div>
                  </div>
                </div>

                {/* Editor Container */}
                <div style={{ borderRadius: '1rem', overflow: 'hidden', backgroundColor: '#111827', border: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column' }}>
                  {/* Editor Header Toolbar */}
                  <div style={{ padding: '0.625rem 1rem', backgroundColor: '#0F172A', borderBottom: '1px solid #1F2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span
                        style={{
                          backgroundColor: '#1F2937',
                          color: '#FFFFFF',
                          padding: '0.35rem 0.75rem',
                          borderRadius: '0.375rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          border: '1px solid #374151',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                        }}
                      >
                        <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#3B82F6', display: 'inline-block' }} />
                        C++ (GCC Compiler)
                      </span>

                      <button
                        type="button"
                        onClick={handleClearCode}
                        title="Clear editor"
                        style={{ background: 'transparent', border: '1px solid #374151', color: '#9CA3AF', borderRadius: '0.375rem', padding: '0.25rem 0.5rem', fontSize: '0.6875rem', cursor: 'pointer' }}
                      >
                        Clear Code
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={handleRunCode}
                        disabled={running}
                        className="btn-press"
                        style={{ backgroundColor: '#1F2937', color: '#FFFFFF', border: '1px solid #374151', borderRadius: '0.5rem', padding: '0.375rem 0.875rem', fontSize: '0.75rem', fontWeight: 600, cursor: running ? 'not-allowed' : 'pointer' }}
                      >
                        {running ? 'Compiling...' : 'Compile & Run'}
                      </button>
                      <button
                        onClick={handleSubmit}
                        disabled={running}
                        className="btn-press"
                        style={{ backgroundColor: '#16A34A', color: '#FFFFFF', borderRadius: '0.5rem', padding: '0.375rem 1rem', fontSize: '0.75rem', fontWeight: 700, cursor: running ? 'not-allowed' : 'pointer' }}
                      >
                        {running ? 'Compiling...' : 'Submit Solution'}
                      </button>
                    </div>
                  </div>

                  {/* Blank-by-default C++ Code Area */}
                  <textarea
                    value={currentCode}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    placeholder={`// Write your C++ solution here (do not define main())\n// Required function signature:\n${selectedProblem.cppSignature} {\n    \n}`}
                    rows="15"
                    spellCheck="false"
                    style={{
                      width: '100%',
                      padding: '1rem',
                      backgroundColor: '#0B0F17',
                      color: '#E2E8F0',
                      fontFamily: 'Consolas, "Fira Code", monospace',
                      fontSize: '0.8125rem',
                      lineHeight: 1.6,
                      border: 'none',
                      outline: 'none',
                      resize: 'vertical',
                    }}
                  />

                  {/* Compiler & Testcase Console Drawer */}
                  {testResult && (
                    <div
                      style={{
                        padding: '0.875rem 1.25rem',
                        backgroundColor: testResult.status === 'Accepted' || testResult.status === 'Passed' ? '#064E3B' : '#450A0A',
                        borderTop: '1px solid #1F2937',
                        color: '#E2E8F0',
                        fontSize: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: testResult.error ? '0.5rem' : 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              backgroundColor: testResult.status === 'Accepted' || testResult.status === 'Passed' ? '#DCFCE7' : '#FEE2E2',
                              color: testResult.status === 'Accepted' || testResult.status === 'Passed' ? '#15803D' : '#DC2626',
                              fontWeight: 800,
                            }}
                          >
                            {testResult.status === 'Accepted' || testResult.status === 'Passed' ? '✓ ' : '✗ '}
                            {testResult.status} ({testResult.passed}/{testResult.total})
                          </span>
                          {testResult.runtime && <span>Runtime: {testResult.runtime}</span>}
                          {testResult.memory && <span>Memory: {testResult.memory}</span>}
                        </div>

                        {testResult.earnedXp > 0 && (
                          <span style={{ color: '#FBBF24', fontWeight: 800 }}>
                            +{testResult.earnedXp} Academic XP Awarded! 🎉
                          </span>
                        )}
                      </div>

                      {testResult.error && (
                        <pre
                          style={{
                            margin: 0,
                            padding: '0.625rem',
                            borderRadius: '0.375rem',
                            backgroundColor: '#1E1E1E',
                            color: '#F87171',
                            fontFamily: 'Consolas, monospace',
                            fontSize: '0.75rem',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            border: '1px solid #7F1D1D',
                          }}
                        >
                          {testResult.error}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>

      {/* Leaderboard Modal */}
      {showRankModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 520, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#D97706', fontSize: 24 }}>military_tech</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Campus Coding Leaderboard</h3>
              </div>
              <button onClick={() => setShowRankModal(false)}><span className="material-symbols-outlined">close</span></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
              {loadingLeaderboard ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
                  Loading live rankings...
                </div>
              ) : leaderboard.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
                  No live rankings available yet.
                </div>
              ) : leaderboard.map((row, idx) => {
                const isYou = user?._id && String(row._id) === String(user._id);
                return (
                <div
                  key={row._id || idx}
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '0.5rem',
                    backgroundColor: isYou ? '#FEF3C7' : '#F9FAFB',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    border: isYou ? '1px solid #F59E0B' : '1px solid #E5E7EB',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.875rem', width: 32, color: isYou ? '#B45309' : '#111827' }}>
                      #{idx + 1}
                    </span>
                    <div>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>
                        {row.name}{isYou ? ' (You)' : ''}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                        {row.problemsSolved || 0} solved • {row.department || row.university || 'UniVibe'}
                      </div>
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, fontSize: '0.8125rem', color: '#111827' }}>
                    {row.xp || 0} XP
                  </span>
                </div>
                );
              })}
            </div>

            <button onClick={() => setShowRankModal(false)} className="btn btn-secondary" style={{ width: '100%' }}>
              Close Leaderboard
            </button>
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
