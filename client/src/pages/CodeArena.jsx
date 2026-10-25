import { useState } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';
import confetti from 'canvas-confetti';

const problems = [
  {
    id: 207,
    title: '207. Course Schedule & Prerequisite DAG',
    difficulty: 'Medium',
    topic: 'Graphs',
    xp: 10,
    endorsed: 'Stanford CS161 Endorsed',
    description: `There are a total of numCourses courses you have to take, labeled from 0 to numCourses - 1. You are given an array prerequisites where prerequisites[i] = [a_i, b_i] indicates that you must take course b_i first if you want to take course a_i.\n\nReturn true if you can finish all courses in your academic semester. Otherwise, return false (cycle detected in prerequisite graph).`,
    sampleInput: 'numCourses = 2, prerequisites = [[1,0]]',
    sampleOutput: 'true',
    explanation: 'To take course 1 you should have finished course 0. So it is possible.',
    starterCode: `class Solution:
    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:
        # Build adjacency graph and compute in-degrees
        adj = defaultdict(list)
        in_degree = [0] * numCourses
        for dest, src in prerequisites:
            adj[src].append(dest)
            in_degree[dest] += 1

        # Kahn's algorithm using queue of zero in-degree courses
        queue = deque([i for i in range(numCourses) if in_degree[i] == 0])
        visited_count = 0
        while queue:
            curr = queue.popleft()
            visited_count += 1
            for neighbor in adj[curr]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        return visited_count == numCourses`,
  },
  {
    id: 1,
    title: '1. Two Sum (Campus Roommates)',
    difficulty: 'Easy',
    topic: 'Hash Map',
    xp: 10,
    endorsed: 'Freshman Core',
    description: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.`,
    sampleInput: 'nums = [2,7,11,15], target = 9',
    sampleOutput: '[0,1]',
    explanation: 'Because nums[0] + nums[1] == 9, we return [0, 1].',
    starterCode: `class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        seen = {}
        for i, n in enumerate(nums):
            diff = target - n
            if diff in seen:
                return [seen[diff], i]
            seen[n] = i
        return []`,
  },
  {
    id: 146,
    title: '146. LRU Cache for Student Vault',
    difficulty: 'Medium',
    topic: 'Linked List',
    xp: 10,
    endorsed: 'Systems Core',
    description: `Design a data structure that follows the constraints of a Least Recently Used (LRU) cache.\n\nImplement the LRUCache class with get and put operations in O(1) average time complexity.`,
    sampleInput: '["LRUCache", "put", "put", "get"]\n[[2], [1, 1], [2, 2], [1]]',
    sampleOutput: '[null, null, null, 1]',
    explanation: 'Cache capacity is 2. Key 1 is accessed and placed at head.',
    starterCode: `class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache:
            return -1
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.cap:
            self.cache.popitem(last=False)`,
  },
  {
    id: 42,
    title: '42. Trapping Rain Water',
    difficulty: 'Hard',
    topic: 'Two Pointers',
    xp: 25,
    endorsed: 'Varsity Benchmark',
    description: `Given n non-negative integers representing an elevation map where the width of each bar is 1, compute how much water it can trap after raining.`,
    sampleInput: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]',
    sampleOutput: '6',
    explanation: 'The above elevation map is represented by array [0,1,0,2,1,0,1,3,2,1,2,1]. In this case, 6 units of rain water are being trapped.',
    starterCode: `class Solution:
    def trap(self, height: List[int]) -> int:
        if not height: return 0
        l, r = 0, len(height) - 1
        left_max, right_max = height[l], height[r]
        water = 0
        while l < r:
            if left_max < right_max:
                l += 1
                left_max = max(left_max, height[l])
                water += left_max - height[l]
            else:
                r -= 1
                right_max = max(right_max, height[r])
                water += right_max - height[r]
        return water`,
  },
];

export default function CodeArena() {
  const { user } = useAuth();
  const [selectedProblem, setSelectedProblem] = useState(problems[0]);
  const [code, setCode] = useState(problems[0].starterCode);
  const [language, setLanguage] = useState('Python 3');
  const [testResult, setTestResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [showRankModal, setShowRankModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleSelectProblem = (prob) => {
    setSelectedProblem(prob);
    setCode(prob.starterCode);
    setTestResult(null);
  };

  const handleRunCode = () => {
    setRunning(true);
    setTimeout(() => {
      setRunning(false);
      setTestResult({
        status: 'Passed',
        passed: 2,
        total: 2,
        runtime: '48 ms',
        memory: '17.2 MB',
      });
      showToast('All sample test cases passed! ✨');
    }, 600);
  };

  const handleSubmit = () => {
    setRunning(true);
    setTimeout(() => {
      setRunning(false);
      setTestResult({
        status: 'Accepted',
        passed: 48,
        total: 48,
        runtime: '36 ms (beats 92.4% peers)',
        memory: '16.8 MB (beats 88.1%)',
        earnedXp: selectedProblem.xp,
      });

      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });

      showToast(`🎉 Accepted! +${selectedProblem.xp} Academic XP added to your Stanford rank!`);
    }, 900);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Top Section: Gamified Bento Progress & Stats */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#B45309' }}>terminal</span>
                    <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>CodeArena</h1>
                    <span className="badge badge-amber">Collegiate v2.4</span>
                  </div>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginTop: 2 }}>
                    Collegiate Competitive Coding, Algorithmic Challenges & Inter-Campus Leaderboards
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ padding: '0.5rem 1rem', borderRadius: '0.75rem', backgroundColor: '#FFFFFF', border: '1px solid #E5E7EB', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ color: '#B45309', fontSize: 18 }}>workspace_premium</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>Division I</span>
                    <span style={{ color: '#D1D5DB' }}>•</span>
                    <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>Stanford League</span>
                  </div>
                </div>
              </div>

              {/* Bento Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '7fr 5fr', gap: '1rem' }}>
                
                {/* Main Progress Overview */}
                <div className="card anim-fade-in-up" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <div>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6B7280' }}>
                        Curriculum Progression
                      </span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: 2 }}>
                        <span style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827' }}>142</span>
                        <span style={{ fontSize: '0.875rem', color: '#6B7280' }}>/ 500 problems solved</span>
                      </div>
                    </div>
                    <span className="badge badge-green">28.4% Completed</span>
                  </div>

                  <div>
                    <div className="progress-bar-track" style={{ height: 10, marginBottom: 6 }}>
                      <div className="progress-bar-fill bar-shimmer" style={{ width: '28.4%', backgroundColor: '#F59E0B' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#6B7280' }}>
                      <span>Freshman Core (0)</span>
                      <span style={{ fontWeight: 600, color: '#111827' }}>Varsity Benchmark (250)</span>
                      <span>Algorithmic Fellow (500)</span>
                    </div>
                  </div>

                  {/* Tier Badges */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                    <div style={{ padding: '0.625rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Easy</span>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#16A34A' }} />
                      </div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 700, marginTop: 4 }}>84 <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 400 }}>/ 150</span></div>
                    </div>
                    <div style={{ padding: '0.625rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Medium</span>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#2563EB' }} />
                      </div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 700, marginTop: 4 }}>46 <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 400 }}>/ 250</span></div>
                    </div>
                    <div style={{ padding: '0.625rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Hard</span>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#7C3AED' }} />
                      </div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 700, marginTop: 4 }}>12 <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 400 }}>/ 100</span></div>
                    </div>
                  </div>
                </div>

                {/* Right: Metrics Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  
                  {/* Streak */}
                  <div className="card anim-fade-in-up delay-1" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Active Streak</span>
                      <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#FFEDD5', color: '#EA580C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>local_fire_department</span>
                      </span>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#EA580C' }}>18 Days 🔥</div>
                      <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Consecutive Daily Solver</span>
                    </div>
                    <div className="progress-bar-track" style={{ height: 6 }}>
                      <div className="progress-bar-fill" style={{ width: '85%', backgroundColor: '#EA580C' }} />
                    </div>
                  </div>

                  {/* XP */}
                  <div className="card anim-fade-in-up delay-2" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280' }}>Academic XP</span>
                      <span style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>stars</span>
                      </span>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>3,840 XP</div>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#B45309' }}>Tier 4 Elite Solver</span>
                    </div>
                    <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>+140 XP this week</span>
                  </div>

                  {/* Campus Rank Span 2 */}
                  <div className="card anim-fade-in-up delay-3" style={{ gridColumn: 'span 2', padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div style={{ width: 40, height: 40, borderRadius: '0.625rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 22 }}>military_tech</span>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>#14 at Stanford University</div>
                        <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Top 4% Inter-Collegiate Cohort • 2,420 Active Peers</div>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowRankModal(true)}
                      className="btn btn-secondary btn-press"
                      style={{ fontSize: '0.75rem' }}
                    >
                      Rank Details
                    </button>
                  </div>

                </div>
              </div>

              {/* Gamification Boost Banner */}
              <div style={{ padding: '0.75rem 1.25rem', borderRadius: '0.75rem', backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#B45309' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem' }}>
                  <span className="material-symbols-outlined" style={{ color: '#F59E0B' }}>bolt</span>
                  <span><strong>Gamification Boost:</strong> Each accepted problem solution awards <strong>+10 XP</strong> (+25 XP for Hard). Daily streak multipliers active!</span>
                </div>
                <span style={{ padding: '2px 8px', borderRadius: 9999, backgroundColor: '#FFFFFF', fontSize: '0.6875rem', fontWeight: 800, border: '1px solid #FDE68A' }}>
                  2x Multiplier Active
                </span>
              </div>
            </section>

            {/* Problem Workspace: 2 Column Layout */}
            <section style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: '1.25rem', alignItems: 'flex-start' }}>
              
              {/* Problem List Archive */}
              <div className="card anim-fade-in-up" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#111827' }}>Curated Archive</h3>
                  <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>500 Total</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {problems.map((p) => {
                    const active = selectedProblem.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => handleSelectProblem(p)}
                        style={{
                          padding: '0.875rem',
                          borderRadius: '0.75rem',
                          border: active ? '2px solid #111827' : '1px solid #E5E7EB',
                          backgroundColor: active ? '#FFFFFF' : '#F9FAFB',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                          <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', lineHeight: 1.2 }}>
                            {p.title}
                          </span>
                          <span style={{ fontSize: '0.625rem', fontWeight: 800, padding: '1px 5px', borderRadius: 4, backgroundColor: '#FEF3C7', color: '#B45309' }}>
                            +{p.xp} XP
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.6875rem' }}>
                          <span style={{ color: p.difficulty === 'Easy' ? '#16A34A' : p.difficulty === 'Medium' ? '#2563EB' : '#7C3AED', fontWeight: 600 }}>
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
                      <span className={`badge ${selectedProblem.difficulty === 'Easy' ? 'badge-green' : selectedProblem.difficulty === 'Medium' ? 'badge-blue' : 'badge-purple'}`}>
                        {selectedProblem.difficulty}
                      </span>
                      <span className="badge badge-amber">{selectedProblem.endorsed}</span>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>Acceptance: 46.8% • 1,840 Solvers</span>
                  </div>

                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', marginBottom: '0.5rem' }}>
                    {selectedProblem.title}
                  </h2>
                  <p style={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6, whiteSpace: 'pre-line', marginBottom: '1rem' }}>
                    {selectedProblem.description}
                  </p>

                  <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                    <div><strong>Input:</strong> {selectedProblem.sampleInput}</div>
                    <div><strong>Output:</strong> {selectedProblem.sampleOutput}</div>
                    <div style={{ color: '#6B7280', marginTop: 4 }}><strong>Explanation:</strong> {selectedProblem.explanation}</div>
                  </div>
                </div>

                {/* Editor Container */}
                <div style={{ borderRadius: '1rem', overflow: 'hidden', backgroundColor: '#111827', border: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column' }}>
                  {/* Editor Header Toolbar */}
                  <div style={{ padding: '0.625rem 1rem', backgroundColor: '#0F172A', borderBottom: '1px solid #1F2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        style={{ backgroundColor: '#1F2937', color: '#FFFFFF', padding: '0.25rem 0.625rem', borderRadius: '0.375rem', fontSize: '0.75rem', border: '1px solid #374151', outline: 'none' }}
                      >
                        <option value="Python 3">Python 3 (v3.11)</option>
                        <option value="C++">C++ (GCC 12)</option>
                        <option value="Java">Java (OpenJDK 17)</option>
                        <option value="TypeScript">TypeScript (v5.2)</option>
                      </select>
                      <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>Auto-save on</span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={handleRunCode}
                        disabled={running}
                        className="btn-press"
                        style={{ backgroundColor: '#1F2937', color: '#FFFFFF', border: '1px solid #374151', borderRadius: '0.5rem', padding: '0.375rem 0.875rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {running ? 'Running...' : 'Run Code'}
                      </button>
                      <button
                        onClick={handleSubmit}
                        disabled={running}
                        className="btn-press"
                        style={{ backgroundColor: '#16A34A', color: '#FFFFFF', borderRadius: '0.5rem', padding: '0.375rem 1rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Submit Solution
                      </button>
                    </div>
                  </div>

                  {/* Code Area */}
                  <textarea
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    rows="14"
                    style={{
                      width: '100%',
                      padding: '1rem',
                      backgroundColor: '#0B0F17',
                      color: '#E2E8F0',
                      fontFamily: 'Consolas, monospace',
                      fontSize: '0.8125rem',
                      lineHeight: 1.6,
                      border: 'none',
                      outline: 'none',
                      resize: 'vertical',
                    }}
                  />

                  {/* Testcase Console Drawer */}
                  {testResult && (
                    <div style={{ padding: '0.75rem 1rem', backgroundColor: '#0F172A', borderTop: '1px solid #1F2937', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: '#E2E8F0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <span style={{ padding: '2px 8px', borderRadius: 4, backgroundColor: '#DCFCE7', color: '#15803D', fontWeight: 800 }}>
                          ✓ {testResult.status} ({testResult.passed}/{testResult.total})
                        </span>
                        <span>Runtime: {testResult.runtime}</span>
                        <span>Memory: {testResult.memory}</span>
                      </div>
                      {testResult.earnedXp && (
                        <span style={{ color: '#FBBF24', fontWeight: 700 }}>
                          +{testResult.earnedXp} XP Awarded!
                        </span>
                      )}
                    </div>
                  )}
                </div>

              </div>
            </section>

          </div>
        </main>
      </div>

      {/* Rank Details Leaderboard Modal */}
      {showRankModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 520, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#D97706', fontSize: 24 }}>military_tech</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Stanford University Leaderboard</h3>
              </div>
              <button onClick={() => setShowRankModal(false)}><span className="material-symbols-outlined">close</span></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
              {[
                { rank: '#1', name: 'Alex Rivera', xp: '5,210 XP', streak: '34d', dept: 'CS Masters' },
                { rank: '#2', name: 'Elena Rostova', xp: '4,890 XP', streak: '28d', dept: 'EE' },
                { rank: '#14', name: 'Aarav Sharma (You)', xp: '3,840 XP', streak: '18d', dept: 'CS Undergrad', you: true },
                { rank: '#15', name: 'Priya Singh', xp: '3,780 XP', streak: '14d', dept: 'Data Science' },
                { rank: '#16', name: 'Liam Chen', xp: '3,620 XP', streak: '12d', dept: 'Symbolic Systems' },
              ].map((row) => (
                <div
                  key={row.rank}
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '0.5rem',
                    backgroundColor: row.you ? '#FEF3C7' : '#F9FAFB',
                    border: row.you ? '1px solid #FDE68A' : '1px solid #E5E7EB',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.8125rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: 800, color: row.you ? '#B45309' : '#111827', width: 32 }}>{row.rank}</span>
                    <div>
                      <div style={{ fontWeight: 700, color: '#111827' }}>{row.name}</div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{row.dept}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, color: '#111827' }}>{row.xp}</div>
                    <div style={{ fontSize: '0.6875rem', color: '#EA580C' }}>{row.streak} streak</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowRankModal(false)} className="btn btn-primary">
                Close
              </button>
            </div>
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
