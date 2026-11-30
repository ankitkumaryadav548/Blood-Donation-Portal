import React, { useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { SocketContext } from '../context/SocketContext';
import ThemeToggle from './ThemeToggle';
import '../styles/Header.css';

const Header = () => {
  const { user, token, logout } = useContext(AuthContext);
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useContext(SocketContext);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      await markAsRead(notification._id);
    }
    setNotifOpen(false);
    if (notification.link) {
      navigate(notification.link);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="header">
      <div className="header-container">
        <Link to="/" className="logo">
          <span className="logo-icon">🩸</span>
          Blood Donation Portal
        </Link>

        <nav className="nav-menu">
          <Link to="/">Home</Link>
          {user?.role !== 'recipient' && <Link to="/requests">Requests</Link>}
          {user?.role !== 'recipient' && user?.role !== 'donor' && <Link to="/donors">Donors</Link>}
          <Link to="/leaderboard">🏆 Leaderboard</Link>

          <ThemeToggle />

          {token && user ? (
            <>
              {user.role === 'donor' && <Link to="/donor-dashboard">Dashboard</Link>}
              {user.role === 'recipient' && <Link to="/recipient-dashboard">Dashboard</Link>}
              {user.role === 'admin' && <Link to="/admin-dashboard">Admin Panel</Link>}

              <div className="notif-wrapper" ref={notifRef}>
                <button
                  type="button"
                  className="notif-bell-btn"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  title="Notifications"
                >
                  🔔
                  {unreadCount > 0 && (
                    <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
                  )}
                </button>

                {notifOpen && (
                  <div className="notif-dropdown">
                    <div className="notif-dropdown-header">
                      <span>Notifications</span>
                      {unreadCount > 0 && (
                        <button type="button" className="notif-mark-all" onClick={markAllAsRead}>
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="notif-list">
                      {notifications.length === 0 ? (
                        <div className="notif-empty">No notifications yet</div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n._id}
                            type="button"
                            className={`notif-item ${n.read ? 'read' : 'unread'}`}
                            onClick={() => handleNotificationClick(n)}
                          >
                            <div className="notif-item-title">{n.title}</div>
                            <div className="notif-item-msg">{n.message}</div>
                            <div className="notif-item-time">
                              {new Date(n.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="user-menu">
                <Link to="/profile" className="user-name-link">
                  <span className="user-avatar-mini">{user.name?.charAt(0)?.toUpperCase()}</span>
                  <div className="user-info-stack">
                    <span className="user-name">{user.name}</span>
                    {user.points !== undefined && (
                      <span className="user-points">🪙 {user.points} pts</span>
                    )}
                  </div>
                </Link>
                <span className="user-role-tag">{user.role}</span>
                <button onClick={handleLogout} className="logout-btn">
                  Logout
                </button>
              </div>
            </>
          ) : (
            <div className="auth-links">
              <Link to="/login" className="nav-login-btn">User Login</Link>
              <Link to="/admin-login" className="nav-admin-btn">🛡️ Admin</Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
};

export default Header;
