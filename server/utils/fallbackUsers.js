const bcrypt = require('bcryptjs');

// In-memory fallback store used ONLY when MongoDB is unavailable (dev/demo mode).
const defaultPasswordHash = bcrypt.hashSync('password123', 10);

const fallbackUsers = [
  {
    _id: 'user-kiran',
    name: 'Kiran Londhe',
    username: 'kiran_londhe',
    email: 'kiran.londhe@univibe.in',
    password: defaultPasswordHash,
    role: 'student',
    university: 'Savitribai Phule Pune University (SPPU), Pune',
    school: 'Department of Computer Engineering',
    department: 'Computer Engineering',
    year: 'Final Year (8th Sem)',
    classYear: 'Class of 2026',
    designation: 'Undergraduate Scholar',
    bio: 'Computer Engineering Scholar at SPPU. Focused on distributed systems, full-stack development, and campus knowledge sharing.',
    followers: 14,
    following: 8,
    cgpa: '8.85',
    gpa: 3.85,
    xp: 380,
    streak: 5,
    notesUploaded: 4,
    notesAudited: 0,
    vaultCount: 4,
    memesCount: 2,
    eventsCount: 3,
    discussionsCount: 2,
    problemsSolved: 6,
    solvedProblems: [1, 2, 3],
    verified: true,
  },
  {
    _id: 'user-mukund',
    name: 'Mukund Patil',
    username: 'mukund_patil',
    email: 'mukund.patil@dypic.in',
    password: defaultPasswordHash,
    role: 'student',
    university: 'Savitribai Phule Pune University (SPPU), Pune',
    school: 'DYPIC Engineering Faculty',
    department: 'Computer Engineering',
    year: 'Junior (6th Sem)',
    classYear: 'Class of 2026',
    designation: 'Undergraduate Scholar',
    bio: 'Computer Engineering Scholar at DYPIC. Focused on full-stack web applications and algorithmic optimization.',
    followers: 0,
    following: 0,
    cgpa: '0.00',
    gpa: 0,
    xp: 0,
    streak: 0,
    notesUploaded: 0,
    notesAudited: 0,
    vaultCount: 0,
    memesCount: 0,
    eventsCount: 0,
    discussionsCount: 0,
    problemsSolved: 0,
    solvedProblems: [],
    verified: true,
  },
  {
    _id: 'teacher-mehta',
    name: 'Prof. Arjun Mehta',
    username: 'arjun_mehta',
    email: 'mehta@mit.in',
    password: defaultPasswordHash,
    role: 'teacher',
    university: 'Savitribai Phule Pune University (SPPU), Pune',
    school: 'Faculty of Computer Engineering & Technology',
    department: 'Computer Engineering',
    designation: 'Senior Professor & Academic Auditor',
    year: 'Faculty Lead / Academic Auditor',
    classYear: 'Faculty Lead',
    bio: 'Senior Faculty & Academic Notes Auditor. Reviewing curriculum compliance and issuing verified seals to notes.',
    followers: 120,
    following: 15,
    cgpa: '4.00',
    gpa: 4.0,
    xp: 4500,
    streak: 30,
    notesUploaded: 25,
    notesAudited: 18,
    vaultCount: 25,
    memesCount: 0,
    eventsCount: 8,
    discussionsCount: 14,
    problemsSolved: 40,
    solvedProblems: [],
    verified: true,
  },
  {
    _id: 'teacher-mukund',
    name: 'Prof. Mukund Patil',
    username: 'prof_mukund',
    email: 'teacher@univibe.in',
    password: defaultPasswordHash,
    role: 'teacher',
    university: 'Savitribai Phule Pune University (SPPU), Pune',
    school: 'Faculty Desk',
    department: 'Computer Engineering',
    designation: 'Associate Professor & Academic Auditor',
    year: 'Faculty Lead / Academic Auditor',
    classYear: 'Faculty Lead',
    bio: 'Faculty Lead in Computer Engineering. Evaluating and certifying campus notes.',
    followers: 85,
    following: 10,
    cgpa: '4.00',
    gpa: 4.0,
    xp: 3200,
    streak: 15,
    notesUploaded: 15,
    notesAudited: 12,
    vaultCount: 15,
    memesCount: 0,
    eventsCount: 6,
    discussionsCount: 10,
    problemsSolved: 20,
    solvedProblems: [],
    verified: true,
  },
];

const findFallbackByEmail = (email) =>
  fallbackUsers.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase()) || null;

const findFallbackById = (id) =>
  fallbackUsers.find((u) => String(u._id) === String(id)) || null;

const createFallbackUser = async (payload) => {
  const hash = await bcrypt.hash(payload.password, 12);
  const newUser = {
    ...payload,
    _id: `user-${Date.now()}`,
    email: String(payload.email).trim().toLowerCase(),
    password: hash,
  };
  fallbackUsers.push(newUser);
  return newUser;
};

const verifyFallbackPassword = async (user, enteredPassword) => {
  return bcrypt.compare(enteredPassword, user.password);
};

module.exports = {
  fallbackUsers,
  findFallbackByEmail,
  findFallbackById,
  createFallbackUser,
  verifyFallbackPassword,
};
