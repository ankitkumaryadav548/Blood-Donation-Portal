import React, { useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthContext, AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import Header from './components/Header';
import Footer from './components/Footer';
import Loading from './components/Loading';
import Chatbot from './components/Chatbot';

// Pages
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import DonorsList from './pages/DonorsList';
import RequestsList from './pages/RequestsList';
import DonorDashboard from './pages/DonorDashboard';
import RecipientDashboard from './pages/RecipientDashboard';
import AdminDashboard from './pages/AdminDashboard';
import AdminLogin from './pages/AdminLogin';
import Profile from './pages/Profile';
import Leaderboard from './pages/Leaderboard';
import RequestDetails from './pages/RequestDetails';
import Chat from './pages/Chat';

import './App.css';

// Protected Route Component
const ProtectedRoute = ({ children, requiredRole }) => {
  const { token, user, initializing } = useContext(AuthContext);

  if (initializing) {
    return <Loading />;
  }

  if (!token) {
    return <Navigate to="/login" />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    return <Navigate to="/" />;
  }

  return children;
};

function AppContent() {
  const { initializing, user } = useContext(AuthContext);

  if (initializing) {
    return <Loading />;
  }

  return (
    <Router>
      <div className="app">
        <Header />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/admin-login" element={<AdminLogin />} />
            <Route
              path="/donors"
              element={
                user?.role === 'recipient' ? (
                  <Navigate to="/recipient-dashboard" replace />
                ) : user?.role === 'donor' ? (
                  <Navigate to="/donor-dashboard" replace />
                ) : (
                  <DonorsList />
                )
              }
            />
            <Route
              path="/requests"
              element={
                user?.role === 'recipient' ? (
                  <Navigate to="/recipient-dashboard" replace />
                ) : (
                  <RequestsList />
                )
              }
            />
            <Route path="/requests/:id" element={<RequestDetails />} />
            <Route path="/leaderboard" element={<Leaderboard />} />

            <Route
              path="/donor-dashboard"
              element={
                <ProtectedRoute requiredRole="donor">
                  <DonorDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/recipient-dashboard"
              element={
                <ProtectedRoute requiredRole="recipient">
                  <RecipientDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin-dashboard"
              element={
                <ProtectedRoute requiredRole="admin">
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />

            <Route
              path="/chat/:partnerId"
              element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
        <Chatbot />
        <Footer />
      </div>
    </Router>
  );
}

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <AppContent />
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;
