const express = require('express');
const router = express.Router();
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const mongoose = require('mongoose');
const problems = require('../data/problems');
const User = require('../models/User');
const { authentication } = require('../middleware/auth');
const { findFallbackById } = require('../utils/fallbackUsers');
const { computeNextStreak, getLocalDateStr } = require('../utils/streak');

// Locate g++ compiler executable on Windows / Linux / macOS
function findGppPath() {
  const candidates = [
    process.env.GPP_PATH,
    'C:\\Program Files (x86)\\Dev-Cpp\\MinGW64\\bin\\g++.exe',
    'C:\\MinGW\\bin\\g++.exe',
    'C:\\TDM-GCC-64\\bin\\g++.exe',
    'C:\\msys64\\mingw64\\bin\\g++.exe',
    'C:\\msys64\\ucrt64\\bin\\g++.exe',
    'C:\\Program Files\\CodeBlocks\\MinGW\\bin\\g++.exe',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return 'g++'; // Fallback to PATH
}

function escapeCppString(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function inferCppType(val) {
  if (Array.isArray(val)) return 'vector<int>';
  if (typeof val === 'string') return 'string';
  if (typeof val === 'boolean') return 'bool';
  return 'long long';
}

function toCppLiteral(val, type) {
  if (type === 'vector<int>') {
    return `{${val.map((n) => Number(n)).join(', ')}}`;
  }
  if (type === 'string') {
    return `"${escapeCppString(val)}"`;
  }
  if (type === 'bool') {
    return val ? 'true' : 'false';
  }
  return `${Number(val)}LL`;
}

function buildCppHarness(code, problem, testCasesToRun) {
  const fnName = problem.functionName;
  const sampleTc = problem.testCases[0];
  const argTypes = sampleTc.input.map(inferCppType);
  const returnType = inferCppType(sampleTc.expected);

  // Hoist user #include directives above `using namespace std;` to avoid header conflicts
  const userLines = String(code || '').split(/\r?\n/);
  const userIncludes = [];
  const userBodyLines = [];
  for (const line of userLines) {
    if (/^\s*#\s*include\b/.test(line)) {
      userIncludes.push(line);
    } else {
      userBodyLines.push(line);
    }
  }
  const cleanUserIncludes = userIncludes.join('\n');
  const cleanUserCode = userBodyLines.join('\n');

  let tcBlocks = '';
  testCasesToRun.forEach((tc, idx) => {
    const argDecls = tc.input
      .map((val, aIdx) => {
        const t = argTypes[aIdx];
        if (t === 'vector<int>') {
          return `    std::vector<int> arg_${idx}_${aIdx} = ${toCppLiteral(val, t)};`;
        }
        if (t === 'string') {
          return `    std::string arg_${idx}_${aIdx} = ${toCppLiteral(val, t)};`;
        }
        return `    ${t} arg_${idx}_${aIdx} = ${toCppLiteral(val, t)};`;
      })
      .join('\n');

    const callArgs = tc.input.map((_, aIdx) => `arg_${idx}_${aIdx}`).join(', ');
    const expectedDecl =
      returnType === 'vector<int>'
        ? `    std::vector<int> expected_${idx} = ${toCppLiteral(tc.expected, returnType)};`
        : returnType === 'string'
        ? `    std::string expected_${idx} = ${toCppLiteral(tc.expected, returnType)};`
        : `    ${returnType} expected_${idx} = ${toCppLiteral(tc.expected, returnType)};`;

    tcBlocks += `
  {
${argDecls}
${expectedDecl}
    auto actual_${idx} = ${fnName}(${callArgs});
    if (!__uv_equals(actual_${idx}, expected_${idx})) {
      std::cout << "\\n__UNIVIBE_RESULT__:{\\"status\\":\\"Wrong Answer\\",\\"failedIndex\\":${idx + 1},\\"actual\\":" << __uv_json(actual_${idx}) << ",\\"passed\\":${idx},\\"total\\":${testCasesToRun.length}}" << std::endl;
      return 0;
    }
  }
`;
  });

  return `#include <iostream>
#include <vector>
#include <string>
#include <algorithm>
#include <numeric>
#include <unordered_map>
#include <map>
#include <set>
#include <unordered_set>
#include <cmath>
#include <cctype>
#include <climits>
#include <sstream>
${cleanUserIncludes}
using namespace std;

// --- USER SOLUTION ---
${cleanUserCode}
// --- END USER SOLUTION ---

static std::string __uv_escape(const std::string& s) {
  std::string out;
  for (size_t i = 0; i < s.size(); ++i) {
    char c = s[i];
    if (c == '\\\\') out += "\\\\\\\\";
    else if (c == '"') out += "\\\\\\"";
    else if (c == '\\n') out += "\\\\n";
    else if (c == '\\r') out += "\\\\r";
    else out += c;
  }
  return out;
}

static std::string __uv_json(bool v) { return v ? "true" : "false"; }
static std::string __uv_json(int v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(long v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(long long v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(unsigned int v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(unsigned long v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(unsigned long long v) { std::ostringstream oss; oss << v; return oss.str(); }
static std::string __uv_json(const std::string& s) {
  return "\\"" + __uv_escape(s) + "\\"";
}
static std::string __uv_json(const std::vector<int>& v) {
  std::ostringstream oss;
  oss << "[";
  for (size_t i = 0; i < v.size(); ++i) {
    if (i > 0) oss << ",";
    oss << v[i];
  }
  oss << "]";
  return oss.str();
}

static bool __uv_equals(bool a, bool b) { return a == b; }
static bool __uv_equals(int a, long long b) { return (long long)a == b; }
static bool __uv_equals(long a, long long b) { return (long long)a == b; }
static bool __uv_equals(long long a, long long b) { return a == b; }
static bool __uv_equals(unsigned int a, long long b) { return (long long)a == b; }
static bool __uv_equals(unsigned long a, long long b) { return (long long)a == b; }
static bool __uv_equals(unsigned long long a, long long b) { return (long long)a == b; }
static bool __uv_equals(const std::string& a, const std::string& b) { return a == b; }
static bool __uv_equals(const std::vector<int>& a, const std::vector<int>& b) { return a == b; }

int main() {
${tcBlocks}
  std::cout << "\\n__UNIVIBE_RESULT__:{\\"status\\":\\"Passed\\",\\"passed\\":${testCasesToRun.length},\\"total\\":${testCasesToRun.length}}" << std::endl;
  return 0;
}
`;
}

function runCppCompiler(code, problem, isSampleOnly = false) {
  return new Promise((resolve) => {
    const testCasesToRun = isSampleOnly ? problem.testCases.slice(0, 1) : problem.testCases;
    const fnName = problem.functionName;

    if (/\bint\s+main\s*\(/.test(code)) {
      return resolve({
        status: 'Compilation Error',
        error: `Do not define 'main()' in your solution. Please implement only the function '${fnName}' — CodeArena compiles your code with an automated test harness.`,
        passed: 0,
        total: testCasesToRun.length,
      });
    }

    const gppPath = findGppPath();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'univibe-cpp-'));
    const cppPath = path.join(tmpDir, 'solution.cpp');
    const exeName = process.platform === 'win32' ? 'solution.exe' : 'solution';
    const exePath = path.join(tmpDir, exeName);

    const cleanup = () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch (e) {}
    };

    try {
      const source = buildCppHarness(code, problem, testCasesToRun);
      fs.writeFileSync(cppPath, source, 'utf8');
    } catch (writeErr) {
      cleanup();
      return resolve({
        status: 'Error',
        error: `Failed to prepare C++ source: ${writeErr.message}`,
        passed: 0,
        total: testCasesToRun.length,
      });
    }

    const gppDir = path.dirname(gppPath);
    const execEnv = {
      ...process.env,
      PATH: gppDir !== '.' ? `${gppDir}${path.delimiter}${process.env.PATH || ''}` : process.env.PATH,
    };

    const compileArgs = ['-std=c++11', '-O2', '-static-libgcc', '-static-libstdc++', cppPath, '-o', exePath];

    execFile(gppPath, compileArgs, { timeout: 10000, maxBuffer: 1024 * 512, env: execEnv }, (compileErr, _cOut, compileStderr) => {
      if (compileErr) {
        cleanup();
        const rawErr = (compileStderr || compileErr.message || 'Compilation failed').replaceAll(cppPath, 'solution.cpp');
        return resolve({
          status: 'Compilation Error',
          error: rawErr.trim(),
          passed: 0,
          total: testCasesToRun.length,
        });
      }

      const startTime = Date.now();
      execFile(exePath, [], { timeout: 3500, maxBuffer: 1024 * 512, env: execEnv }, (runErr, stdout, stderr) => {
        const elapsed = Math.max(8, Date.now() - startTime);
        cleanup();

        if (runErr && runErr.killed) {
          return resolve({
            status: 'Time Limit Exceeded',
            error: 'Time Limit Exceeded: Program execution exceeded 3.5 seconds (possible infinite loop).',
            passed: 0,
            total: testCasesToRun.length,
          });
        }

        if (runErr) {
          return resolve({
            status: 'Runtime Error',
            error: (stderr || runErr.message || 'Program crashed during execution.').trim(),
            passed: 0,
            total: testCasesToRun.length,
          });
        }

        const lines = String(stdout || '').split(/\r?\n/);
        const markerLine = lines.find((l) => l.startsWith('__UNIVIBE_RESULT__:'));
        if (!markerLine) {
          return resolve({
            status: 'Error',
            error: (stdout || stderr || 'Could not capture program output.').trim(),
            passed: 0,
            total: testCasesToRun.length,
          });
        }

        try {
          const parsed = JSON.parse(markerLine.replace('__UNIVIBE_RESULT__:', ''));
          if (parsed.status === 'Wrong Answer') {
            const failedTc = testCasesToRun[(parsed.failedIndex || 1) - 1] || {};
            const inputStr = JSON.stringify(
              failedTc.input && failedTc.input.length === 1 ? failedTc.input[0] : failedTc.input
            );
            const expectedStr = JSON.stringify(failedTc.expected);
            const actualStr = JSON.stringify(parsed.actual);
            return resolve({
              status: 'Wrong Answer',
              error: `Test Case ${parsed.failedIndex} Failed:\n• Input: ${inputStr}\n• Expected: ${expectedStr}\n• Your Output: ${actualStr}`,
              passed: parsed.passed,
              total: parsed.total,
            });
          }

          return resolve({
            status: 'Passed',
            passed: parsed.passed,
            total: parsed.total,
            runtime: `${elapsed} ms`,
            memory: '6.4 MB',
          });
        } catch (parseErr) {
          return resolve({
            status: 'Error',
            error: `Output parse error: ${parseErr.message}`,
            passed: 0,
            total: testCasesToRun.length,
          });
        }
      });
    });
  });
}

// GET all DSA problems
router.get('/problems', authentication, (req, res) => {
  res.json(problems);
});

// GET single problem by ID
router.get('/problems/:id', authentication, (req, res) => {
  const prob = problems.find((p) => p.id === Number(req.params.id));
  if (!prob) return res.status(404).json({ message: 'Problem not found' });
  res.json(prob);
});

// POST /api/code/run - compiles C++ and runs sample test case
router.post('/run', authentication, async (req, res) => {
  try {
    const { problemId, language = 'C++', code = '' } = req.body;
    const problem = problems.find((p) => p.id === Number(problemId));
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    if (language !== 'C++') {
      return res.json({
        status: 'Error',
        error: 'CodeArena supports C++ only. Please write your solution in C++.',
        passed: 0,
        total: 1,
      });
    }

    if (!code || !code.trim()) {
      return res.json({
        status: 'Error',
        error: 'Empty code submitted. Please write your C++ solution.',
        passed: 0,
        total: 1,
      });
    }

    const result = await runCppCompiler(code, problem, true);
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'Error', error: err.message, passed: 0, total: 1 });
  }
});

// POST /api/code/submit - compiles C++ and runs all test cases, updates XP & daily streak
router.post('/submit', authentication, async (req, res) => {
  try {
    const { problemId, language = 'C++', code = '' } = req.body;
    const problem = problems.find((p) => p.id === Number(problemId));
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    if (language !== 'C++') {
      return res.json({
        status: 'Error',
        error: 'CodeArena supports C++ only. Please write your solution in C++.',
        passed: 0,
        total: problem.testCases.length,
      });
    }

    if (!code || !code.trim()) {
      return res.json({
        status: 'Error',
        error: 'Empty code submitted. Please write your C++ solution.',
        passed: 0,
        total: problem.testCases.length,
      });
    }

    const result = await runCppCompiler(code, problem, false);

    if (result.status === 'Passed') {
      result.status = 'Accepted';
      const today = getLocalDateStr();
      const numId = Number(problem.id);

      if (mongoose.connection.readyState === 1 && req.user?._id) {
        const userDoc = await User.findById(req.user._id);
        if (userDoc) {
          const solved = Array.isArray(userDoc.solvedProblems) ? userDoc.solvedProblems : [];
          const isNew = !solved.includes(numId);
          const nextStreak = computeNextStreak(userDoc.streak, userDoc.lastProblemSolvedDate, today);

          if (isNew) {
            userDoc.solvedProblems = [...solved, numId];
            userDoc.problemsSolved = (userDoc.problemsSolved || 0) + 1;
            userDoc.xp = (userDoc.xp || 0) + problem.xp;
          }
          userDoc.streak = nextStreak.streak;
          userDoc.lastProblemSolvedDate = nextStreak.lastProblemSolvedDate;
          await userDoc.save();

          result.earnedXp = isNew ? problem.xp : 0;
          result.userStats = {
            xp: userDoc.xp,
            streak: userDoc.streak,
            lastProblemSolvedDate: userDoc.lastProblemSolvedDate,
            problemsSolved: userDoc.problemsSolved,
            solvedProblems: userDoc.solvedProblems,
          };
        }
      } else if (req.user?._id) {
        const fbUser = findFallbackById(req.user._id);
        if (fbUser) {
          const solved = Array.isArray(fbUser.solvedProblems) ? fbUser.solvedProblems : [];
          const isNew = !solved.includes(numId);
          const nextStreak = computeNextStreak(fbUser.streak, fbUser.lastProblemSolvedDate, today);

          if (isNew) {
            fbUser.solvedProblems = [...solved, numId];
            fbUser.problemsSolved = (fbUser.problemsSolved || 0) + 1;
            fbUser.xp = (fbUser.xp || 0) + problem.xp;
          }
          fbUser.streak = nextStreak.streak;
          fbUser.lastProblemSolvedDate = nextStreak.lastProblemSolvedDate;

          result.earnedXp = isNew ? problem.xp : 0;
          result.userStats = {
            xp: fbUser.xp,
            streak: fbUser.streak,
            lastProblemSolvedDate: fbUser.lastProblemSolvedDate,
            problemsSolved: fbUser.problemsSolved,
            solvedProblems: fbUser.solvedProblems,
          };
        }
      }
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'Error', error: err.message, passed: 0, total: 0 });
  }
});

module.exports = router;
