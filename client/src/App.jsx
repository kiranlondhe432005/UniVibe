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
import MemeZone from './pages/MemeZone';
import CodeArena from './pages/CodeArena';
import Chat from './pages/Chat';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import { AuthProvider } from './context/AuthContext';
import './index.css';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/choose-role" element={<ChooseRole />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<ChooseRole />} />
        <Route path="/signup-student" element={<SignupStudent />} />
        <Route path="/signup-teacher" element={<SignupTeacher />} />
        
        {/* Main Application Routes */}
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/notes-verification" element={<NotesVerification />} />
        <Route path="/events" element={<Events />} />
        <Route path="/discussions" element={<Discussions />} />
        <Route path="/memes" element={<MemeZone />} />
        <Route path="/codearena" element={<CodeArena />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/profile" element={<Profile />} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
