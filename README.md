# UniVibe 🎓 — The Collegiate Digital Hub & Campus Nexus

UniVibe is a full-stack **MERN (MongoDB, Express, React 19, Node.js + Vite)** campus community platform, designed from the Stitch project **5977122832889538851**.

It unifies academic study resources, competitive coding, hackathons, humor, and campus networking into a single collegiate ecosystem.

---

## 🚀 Features

1. **Role-Based Onboarding & Authentication**:
   - Choose between **Student** (share notes, participate in hackathons, CodeArena XP) or **Teacher / TA** (audit & verify lecture notes, issue verified seals).
   - Institutional `.edu` email verification with live domain detection.
   - 1-Click Instant Demo login for both Student & Faculty.
   - Federated SSO redirect modal simulation.

2. **Semester Notes Vaults**:
   - Course-level vaults (`CS204`, `CS301`, `CS210`, `AI102`, `MATH201`).
   - Verified badge indicator authenticated by faculty and top TAs.
   - Instant PDF download counter and star ratings.
   - "+ Upload Study Guide" modal with tag classification and page counters.

3. **Faculty & TA Notes Verification Desk**:
   - Dedicated review console for instructors and TAs.
   - Inspect student-submitted study guides, abstracts, and syllabi alignment.
   - 1-Click "Approve & Issue Seal" or "Request Revision".

4. **Campus & Collegiate Events**:
   - Flagship **HackMIT 2025** 36-hour hackathon showcase with prize breakdown and schedule tracks.
   - Live RSVP toggle with counter and capacity status.
   - Multi-category filter: Hackathons, Tech Talks, Workshops, Cultural Fests, Debates.
   - "+ Host an Event" modal for campus organizers.

5. **CodeArena (Gamified Competitive Coding)**:
   - Curriculum progression tracker (142 / 500 problems solved, 28.4% completed).
   - Tier difficulty indicators: Easy, Medium, Hard.
   - Active streak counter (18 Days 🔥) and Academic XP tracker (3,840 XP, Tier 4 Elite Solver).
   - Inter-campus leaderboard ranking (#14 at Stanford University).
   - In-browser Code Studio editor with language selector (Python, C++, Java, TypeScript), test case execution, and confetti celebration on submit.

6. **MemeZone**:
   - Campus humor feed filtered by trending, exams, dorm life, and prof quotes.
   - Upvoting reactions with animated counter increment.
   - Meme of the Day spotlight and Top Meme Lords leaderboard.

7. **Campus Discussions & Forums**:
   - Course-specific Q&A threads with upvoting and instant reply comments.

8. **Direct Messages & Chat**:
   - Study circles and direct peer messaging with active status beacons.

9. **Notifications Center**:
   - Unread badges, categorized alerts for note audits, hackathons, streaks, and system notifications.

10. **Student Profile**:
    - GPA, Academic XP, badges, streak counter, and editable academic focus.

---

## 📦 Quick Start

### 1. Run Frontend (React 19 + Vite)
```bash
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser.

### 2. Run Backend (Node.js + Express + Socket.IO)
```bash
npm run server
```
The API starts on port `5000`. If MongoDB is running, it connects automatically; if no DB is present, it runs in **Demo Mode** with full interactivity!

### 3. Seed Database (Optional)
```bash
npm run seed
```

---

## 🔑 Demo Credentials

- **Student**: `aarav@mit.edu` / `password123` (or click **⚡ Demo Student**)
- **Teacher**: `mehta@mit.edu` / `password123` (or click **👨‍🏫 Demo Faculty**)
