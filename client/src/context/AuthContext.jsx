import { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext();
const API = 'http://localhost:5000/api';

const defaultStudentUser = {
  _id: 'demo-student-id-101',
  name: 'Aarav Sharma',
  email: 'aarav@mit.edu',
  role: 'student',
  university: 'Stanford University',
  department: 'Computer Science',
  year: 'CS 26 • Undergrad',
  xp: 3840,
  streak: 18,
  verified: true,
  gpa: 3.88,
  bio: 'Building distributed systems and algorithmic solvers. Competitive programmer & TA aspirant.',
};

const defaultTeacherUser = {
  _id: 'demo-teacher-id-202',
  name: 'Prof. Arjun Mehta',
  email: 'mehta@mit.edu',
  role: 'teacher',
  university: 'MIT',
  department: 'Computer Science',
  designation: 'Associate Professor',
  xp: 1200,
  streak: 28,
  verified: true,
  bio: 'CS faculty teaching Advanced Algorithms, Graph Theory, and Distributed Systems.',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('uvUser');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return defaultStudentUser;
      }
    }
    return defaultStudentUser;
  });
  const [token, setToken] = useState(localStorage.getItem('uvToken') || 'demo-token');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (token && token !== 'demo-token') {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      axios
        .get(`${API}/auth/me`)
        .then((r) => {
          setUser(r.data);
          localStorage.setItem('uvUser', JSON.stringify(r.data));
        })
        .catch(() => {
          // Keep current user state
        });
    }
  }, [token]);

  const login = async (email, password) => {
    try {
      const { data } = await axios.post(`${API}/auth/login`, { email, password });
      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('uvToken', data.token);
      localStorage.setItem('uvUser', JSON.stringify(data.user));
      axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
      return data;
    } catch (err) {
      // Fallback demo login if server is offline
      const isTeacher = email.includes('teacher') || email.includes('prof') || email.includes('mehta');
      const fallbackUser = isTeacher
        ? { ...defaultTeacherUser, email }
        : { ...defaultStudentUser, email };
      setToken('demo-token');
      setUser(fallbackUser);
      localStorage.setItem('uvToken', 'demo-token');
      localStorage.setItem('uvUser', JSON.stringify(fallbackUser));
      return { user: fallbackUser, token: 'demo-token' };
    }
  };

  const loginAsDemo = (role = 'student') => {
    const targetUser = role === 'teacher' ? defaultTeacherUser : defaultStudentUser;
    setToken('demo-token');
    setUser(targetUser);
    localStorage.setItem('uvToken', 'demo-token');
    localStorage.setItem('uvUser', JSON.stringify(targetUser));
    return targetUser;
  };

  const register = async (payload) => {
    try {
      const { data } = await axios.post(`${API}/auth/register`, payload);
      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('uvToken', data.token);
      localStorage.setItem('uvUser', JSON.stringify(data.user));
      axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
      return data;
    } catch (err) {
      // Fallback local registration
      const newUser = {
        _id: 'user-' + Date.now(),
        name: payload.name || 'New User',
        email: payload.email,
        role: payload.role || 'student',
        university: payload.university || 'Stanford University',
        department: payload.department || 'Computer Science',
        xp: 100,
        streak: 1,
        verified: true,
        gpa: 3.8,
      };
      setToken('demo-token');
      setUser(newUser);
      localStorage.setItem('uvToken', 'demo-token');
      localStorage.setItem('uvUser', JSON.stringify(newUser));
      return { user: newUser, token: 'demo-token' };
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('uvToken');
    localStorage.removeItem('uvUser');
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ user, setUser, token, loading, login, loginAsDemo, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export { API };
