const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const User = require('./models/User');
const Note = require('./models/Note');
const Event = require('./models/Event');
const FeedPost = require('./models/FeedPost');
const Discussion = require('./models/Discussion');
const Notification = require('./models/Notification');

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB connected for seeding');

    // Clear existing
    await Promise.all([
      User.deleteMany({}),
      Note.deleteMany({}),
      Event.deleteMany({}),
      FeedPost.deleteMany({}),
      Discussion.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    console.log('🗑️  Cleared existing data');

    // Users
    const students = await User.create([
      { name: 'Kiran Londhe', email: 'kiran.londhe@univibe.in', password: 'password123', role: 'student', university: 'Savitribai Phule Pune University (SPPU), Pune', department: 'Computer Engineering', year: 'Final Year (8th Sem)', classYear: 'Class of 2026', xp: 380, streak: 0, verified: true, gpa: 3.85, cgpa: '8.85', bio: 'Computer Engineering Scholar at SPPU 🎓. Focused on distributed systems, full-stack development, and campus knowledge sharing.' },
      { name: 'Mukund Patil', email: 'mukund.patil@dypic.in', password: 'password123', role: 'student', university: 'Dr. D.Y. Patil Institute of Technology (DYPIC)', department: 'Computer Engineering', year: 'Junior (6th Sem)', classYear: 'Class of 2026', xp: 0, streak: 0, verified: true, gpa: 0, cgpa: '0.00', bio: 'Computer Engineering Student at DYPIC. Passionate about Web Applications, Algorithm Optimization, and Campus Peer Hub.' },
      { name: 'Priya Singh', email: 'priya@stanford.in', password: 'password123', role: 'student', university: 'Savitribai Phule Pune University (SPPU), Pune', department: 'Data Science', year: '3rd Year', xp: 1920, streak: 7, verified: true, gpa: 3.95 },
      { name: 'Kevin Lin', email: 'kevin@mit.in', password: 'password123', role: 'student', university: 'University of Mumbai, Mumbai', department: 'Computer Science', year: '4th Year', xp: 3200, streak: 21, verified: true, gpa: 3.72 },
      { name: 'Devon Ray', email: 'devon@ucb.in', password: 'password123', role: 'student', university: 'COEP Technological University, Pune', department: 'EECS', year: '2nd Year', xp: 980, streak: 3, gpa: 3.60 },
      { name: 'Sofia Torres', email: 'sofia@stanford.in', password: 'password123', role: 'student', university: 'Veermata Jijabai Technological Institute (VJTI), Mumbai', department: 'Computer Science', year: '4th Year', xp: 2100, streak: 10, verified: true, gpa: 3.80 },
      { name: 'Liam Kim', email: 'liam@mit.in', password: 'password123', role: 'student', university: 'Savitribai Phule Pune University (SPPU), Pune', department: 'Mathematics', year: '3rd Year', xp: 1560, streak: 5, gpa: 3.70 },
    ]);

    const [teacher1, teacher2] = await User.create([
      { name: 'Prof. Arjun Mehta', email: 'mehta@mit.in', password: 'password123', role: 'teacher', university: 'Savitribai Phule Pune University (SPPU), Pune', department: 'Computer Engineering', year: 'Faculty Lead / Academic Auditor', classYear: 'Faculty Lead', verified: true, xp: 4500, bio: 'Senior Faculty & Academic Notes Auditor. Reviewing curriculum compliance and issuing verified seals to notes.' },
      { name: 'Prof. Mukund Patil', email: 'teacher@univibe.in', password: 'password123', role: 'teacher', university: 'Dr. D.Y. Patil Institute of Technology (DYPIC)', department: 'Computer Engineering', year: 'Faculty Lead', classYear: 'Faculty Lead', verified: true, xp: 3200, bio: 'Faculty in Computer Engineering. Evaluating and certifying campus notes.' },
    ]);

    console.log('👥 Users seeded');

    // Notes
    await Note.create([
      { title: 'Data Structures & Algorithms Vault: Graph Algorithms & Dynamic Programming', description: 'Complete set of annotated dynamic programming trees, BFS/DFS proofs, and Midterm review recaps.', course: 'CS204', subject: 'Algorithms', university: 'MIT', professor: 'Prof. Leiserson', author: students[0]._id, downloads: 4210, rating: 4.9, ratingCount: 342, verified: true, verifiedBy: teacher1._id, tags: ['algorithms', 'graphs', 'DP'], pages: 64 },
      { title: 'Database Management Systems: B+ Trees, Indexing & Normalization Cheatsheet', description: 'Stanford DB systems condensed notes with SQL optimization rules and query planning diagrams.', course: 'CS301', subject: 'Databases', university: 'Stanford', professor: 'Dr. Widom', author: students[1]._id, downloads: 2940, rating: 4.8, ratingCount: 218, verified: true, verifiedBy: teacher2._id, tags: ['databases', 'SQL', 'B-trees'], pages: 48 },
      { title: 'Operating Systems: Concurrency, Semaphores & Virtual Memory Illustrated', description: 'UC Berkeley complete diagrammatic memory paging breakdowns with annotated diagrams.', course: 'CS210', subject: 'Operating Systems', university: 'UC Berkeley', professor: 'Prof. Patterson', author: students[3]._id, downloads: 3820, rating: 4.95, ratingCount: 401, verified: true, verifiedBy: teacher1._id, tags: ['OS', 'memory', 'concurrency'], pages: 72 },
      { title: 'Machine Learning Fundamentals: Neural Networks, Backprop & Loss Functions', description: 'Visual walkthrough of gradient descent, activation functions and CNN architecture diagrams.', course: 'AI102', subject: 'Machine Learning', university: 'Stanford', professor: 'Prof. Ng', author: students[4]._id, downloads: 5100, rating: 4.92, ratingCount: 512, verified: true, verifiedBy: teacher2._id, tags: ['ML', 'neural networks', 'AI'], pages: 90 },
      { title: 'Computer Networks: TCP/IP Stack, Routing Protocols & Socket Programming', description: 'Layer-by-layer breakdown of network protocols with coding examples in C++.', course: 'CS305', subject: 'Networks', university: 'MIT', professor: 'Prof. Balakrishnan', author: students[2]._id, downloads: 1820, rating: 4.7, ratingCount: 156, verified: false, tags: ['networking', 'TCP', 'sockets'], pages: 56 },
      { title: 'Linear Algebra for ML: Eigenvalues, SVD & Matrix Decomposition', description: 'MIT OCW-style notes condensed into clear derivations with visual intuition for key concepts.', course: 'MATH201', subject: 'Linear Algebra', university: 'MIT', professor: 'Prof. Strang', author: students[5]._id, downloads: 3100, rating: 4.85, ratingCount: 289, verified: true, verifiedBy: teacher1._id, tags: ['math', 'linear algebra', 'ML'], pages: 44 },
    ]);
    console.log('📝 Notes seeded');

    // Events
    await Event.create([
      { title: 'HackMIT 2025', description: 'Flagship 24-hour hackathon at MIT with $50K in prizes across 8 tracks including Web3, AI, and Sustainability.', date: new Date('2025-11-15'), time: '9:00 AM', location: 'MIT Stata Center', category: 'hackathon', createdBy: teacher1._id, rsvps: [students[0]._id, students[2]._id, students[4]._id], maxAttendees: 500, tags: ['hackathon', 'prizes', 'AI'] },
      { title: 'AI & Machine Learning Workshop', description: 'Hands-on workshop covering PyTorch, Transformer architectures, and deploying ML models to production.', date: new Date('2025-10-28'), time: '2:00 PM', location: 'Stanford AI Lab, Room 104', category: 'workshop', createdBy: teacher2._id, rsvps: [students[1]._id, students[4]._id, students[5]._id], maxAttendees: 80, tags: ['AI', 'workshop', 'PyTorch'] },
      { title: 'Campus Cultural Fest 2025', description: 'Annual multicultural celebration with performances, food stalls, and cultural exhibitions from 40+ student clubs.', date: new Date('2025-11-02'), time: '11:00 AM', location: 'Central Campus Quad', category: 'cultural', createdBy: students[3]._id, rsvps: [students[0]._id, students[1]._id, students[2]._id, students[3]._id, students[5]._id], maxAttendees: 2000, tags: ['culture', 'festival', 'community'] },
      { title: 'Competitive Programming Bootcamp', description: 'Intensive 2-day camp covering advanced algorithms, data structures, and competitive problem-solving strategies.', date: new Date('2025-11-08'), time: '10:00 AM', location: 'CSAIL Building, MIT', category: 'workshop', createdBy: teacher1._id, rsvps: [students[0]._id, students[2]._id, students[5]._id], maxAttendees: 60, tags: ['competitive programming', 'algorithms'] },
      { title: 'Stanford-MIT Debate Championship', description: 'Annual inter-university debate tournament with topics on AI ethics, tech policy, and future of education.', date: new Date('2025-11-20'), time: '6:00 PM', location: 'Memorial Auditorium', category: 'other', createdBy: teacher2._id, rsvps: [students[1]._id, students[4]._id], maxAttendees: 300, tags: ['debate', 'ethics', 'AI'] },
    ]);
    console.log('📅 Events seeded');

    // Feed Posts
    await FeedPost.create([
      { imageUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1000&q=80', caption: 'Cleared Semester 7 with 9.2 SGPA! Grateful to Prof. Mehta and my study pod for the Algorithms & DBMS revision sessions 🎓🏆', category: 'results', author: students[0]._id, likes: [students[1]._id, students[2]._id, students[3]._id, teacher1._id], tags: ['SemesterResults', 'DeanList', 'SPPU'] },
      { imageUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1000&q=80', caption: 'Our team won 1st Place at HackMIT 2025! Built an AI-powered campus study assistant in 24 hours 🚀💻', category: 'projects', author: students[1]._id, likes: [students[0]._id, students[2]._id, students[4]._id], tags: ['HackathonWinner', 'Projects', 'CampusPride'] },
      { imageUrl: '', caption: 'Faculty Announcement: End-semester practical schedules and verified reference notes for CS204 & CS301 are now live in the Notes Vault. All the best! 📚✨', category: 'faculty', author: teacher1._id, likes: [students[0]._id, students[1]._id, students[3]._id, students[4]._id, students[5]._id], tags: ['FacultyNotice', 'ExamPrep', 'CS204'] },
    ]);
    console.log('📰 Feed posts seeded');

    // Discussions
    await Discussion.create([
      { title: 'CS 2810: Midterm DP Trees revision tips & cheat sheets', body: 'Compiled recursive memoization patterns and DAG visualization notes for the Friday midterm. Best resources for dynamic programming?', course: 'CS204', category: 'Academic', author: students[1]._id, upvotes: [students[0]._id, students[2]._id, students[3]._id, students[4]._id, students[5]._id], tags: ['DP', 'midterm', 'algorithms'], replies: [{ author: students[5]._id, text: 'Does this cover DAGs with negative weights?' }, { author: students[0]._id, text: 'Check the CLRS textbook Chapter 15, has excellent memoization examples!' }] },
      { title: 'HackMIT 2025: Looking for 1 frontend dev with Three.js / React skills', body: 'We already have backend + ML infrastructure ready on GCP. Aiming for the Web3/Graphics track! DM if interested.', course: '', category: 'Team Building', author: students[2]._id, upvotes: [students[0]._id, students[1]._id, students[3]._id, students[4]._id, students[5]._id, teacher1._id], tags: ['hackathon', 'React', 'Three.js', 'teamup'], replies: [{ author: students[4]._id, text: 'Just DM me my portfolio link! Built 3 WebGL projects.' }] },
      { title: 'Best study cafes around North Campus with reliable Wi-Fi & quiet corners', body: 'Need spot recommendations that are open past 11 PM with solid espresso and plenty of wall outlets.', course: '', category: 'Campus Life', author: students[3]._id, upvotes: [students[0]._id, students[1]._id, students[2]._id, students[4]._id, students[5]._id, teacher1._id, teacher2._id], tags: ['campus', 'study', 'cafes'], replies: [{ author: students[1]._id, text: 'The Foundry Cafe on 4th Ave has Gigabit fiber & booths!' }] },
      { title: 'Tips for getting TA positions for CS courses next semester', body: 'I am a junior CS student with a 3.9 GPA. What\'s the application timeline and what do professors look for?', course: 'CS204', category: 'Academic', author: students[5]._id, upvotes: [students[0]._id, students[3]._id], tags: ['TA', 'career', 'application'], replies: [] },
    ]);
    console.log('💬 Discussions seeded');

    // Notifications
    await Notification.create([
      { user: students[0]._id, title: 'Note Verified!', message: 'Your CS204 note has been verified by Prof. Mehta', type: 'note', read: false },
      { user: students[0]._id, title: 'HackMIT RSVP Confirmed', message: 'You\'ve successfully RSVP\'d to HackMIT 2025. See you there! 🚀', type: 'event', read: false },
      { user: students[0]._id, title: 'CodeArena Ready 🔥', message: 'Solve a C++ problem daily on CodeArena to build your coding streak!', type: 'achievement', read: true },
      { user: students[0]._id, title: 'New Reply on Your Discussion', message: 'Liam Kim replied to your CS 2810 DP Trees post', type: 'discussion', read: false },
      { user: students[0]._id, title: 'Welcome to UniVibe! 🎓', message: 'Your .in account has been verified. Explore campus features!', type: 'system', read: true },
    ]);
    console.log('🔔 Notifications seeded');

    console.log('\n🎉 Database seeded successfully!');
    console.log('\n📧 Demo login credentials:');
    console.log('   Student: kiran.londhe@univibe.in / password123');
    console.log('   Teacher: mehta@mit.in / password123');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding error:', err);
    process.exit(1);
  }
};

seed();
