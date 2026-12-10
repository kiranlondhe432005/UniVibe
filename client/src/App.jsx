import { Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
import ChooseRole from './pages/ChooseRole';
import Login from './pages/Login';
import SignupStudent from './pages/SignupStudent';
import SignupTeacher from './pages/SignupTeacher';
import Dashboard from './pages/Dashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import Notes from './pages/Notes';
import NotesVerification from './pages/NotesVerification';
import Events from './pages/Events';
import Discussions from './pages/Discussions';
import Feed from './pages/Feed';
import CodeArena from './pages/CodeArena';
import Chat from './pages/Chat';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import RequireAuth from './components/RequireAuth';
import UserProfileModal from './components/UserProfileModal';
import CallOverlay from './components/CallOverlay';
import LiveNotificationToast from './components/LiveNotificationToast';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import './index.css';

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/choose-role" element={<ChooseRole />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<ChooseRole />} />
        <Route path="/signup-student" element={<SignupStudent />} />
        <Route path="/signup-teacher" element={<SignupTeacher />} />

        {/* Protected Application Routes (JWT Authentication Middleware) */}
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/teacher-dashboard" element={<RequireAuth teacherOnly><TeacherDashboard /></RequireAuth>} />
        <Route path="/notes" element={<RequireAuth><Notes /></RequireAuth>} />
        <Route path="/notes-verification" element={<RequireAuth teacherOnly><NotesVerification /></RequireAuth>} />
        <Route path="/events" element={<RequireAuth><Events /></RequireAuth>} />
        <Route path="/discussions" element={<RequireAuth><Discussions /></RequireAuth>} />
        <Route path="/feed" element={<RequireAuth><Feed /></RequireAuth>} />
        <Route path="/codearena" element={<RequireAuth><CodeArena /></RequireAuth>} />
        <Route path="/chat" element={<RequireAuth><Chat /></RequireAuth>} />
        <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/profile/:id" element={<RequireAuth><Profile /></RequireAuth>} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
        <UserProfileModal />
        <CallOverlay />
        <LiveNotificationToast />
      </SocketProvider>
    </AuthProvider>
  );
}
