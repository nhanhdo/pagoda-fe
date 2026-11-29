import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { notification } from 'antd';
import api from '../api/axios';
import { useLanguage } from '../i18n/LanguageContext';

const AuthContext = createContext(null);

export const DUTY_CREATE_ROLES = ['admin', 'thuki'];

const IDLE_TIMEOUT   = 15 * 60 * 1000; // 15 minutes
const WARN_BEFORE    =  1 * 60 * 1000; // warn 1 minute before
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
const HEARTBEAT_MS   = 60 * 1000;      // presence ping ("đang online" = seen in the last 3 minutes)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    if (!localStorage.getItem('token')) return null;
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(() => Boolean(localStorage.getItem('token')));
  const { t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;
  const logoutTimerRef = useRef(null);
  const warnTimerRef   = useRef(null);
  const avatarVersion = useRef(0);
  const warnShownRef   = useRef(false);

  useEffect(() => {
    let request;
    const refresh = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setCheckingSession(false);
        return;
      }
      request?.abort();
      const version = avatarVersion.current;
      const currentRequest = new AbortController();
      request = currentRequest;
      const isCurrent = () => !currentRequest.signal.aborted && localStorage.getItem('token') === token;
      try {
        const { data } = await api.get('/auth/me', { signal: currentRequest.signal, timeout: 6000 });
        if (!isCurrent()) return;
        if (!data?.id || !data?.role) throw new Error('Invalid session profile');
        const { id, username, role, personnel } = data;
        const avatar = version === avatarVersion.current ? data.avatar : JSON.parse(localStorage.getItem('user'))?.avatar;
        const profile = { id, username, role, personnel, avatar };
        localStorage.setItem('user', JSON.stringify(profile));
        setUser(profile);
      } catch {
        if (isCurrent()) setUser(previous => previous?.role ? { ...previous, role: undefined } : previous);
      } finally {
        if (!currentRequest.signal.aborted) setCheckingSession(false);
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      request?.abort();
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const login = async (username, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { username, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setUser(data.user);
      return { success: true };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || tRef.current.login.invalidCredentials };
    } finally {
      setLoading(false);
    }
  };

  const logout = useCallback((reason) => {
    // Tell the server we're offline; keepalive lets it finish while the page navigates away
    const token = localStorage.getItem('token');
    if (token) {
      try {
        fetch(`${api.defaults.baseURL}/auth/logout`, {
          method: 'POST',
          keepalive: true,
          headers: { Authorization: `Bearer ${token}`, 'x-presence': 'off' },
        }).catch(() => {});
      } catch { /* ignore */ }
    }
    clearTimeout(logoutTimerRef.current);
    clearTimeout(warnTimerRef.current);
    notification.destroy('idle-warn');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    if (reason === 'idle') {
      // Store message to show on login page
      sessionStorage.setItem('logoutReason', 'idle');
    }
    window.location.href = '/login';
  }, []);

  const resetTimers = useCallback(() => {
    if (!localStorage.getItem('token')) return;
    clearTimeout(logoutTimerRef.current);
    clearTimeout(warnTimerRef.current);

    // Dismiss warning if user became active again
    if (warnShownRef.current) {
      notification.destroy('idle-warn');
      warnShownRef.current = false;
    }

    // Warn at 14 minutes
    warnTimerRef.current = setTimeout(() => {
      warnShownRef.current = true;
      notification.warning({
        key: 'idle-warn',
        message: tRef.current.auth.idleWarnTitle,
        description: tRef.current.auth.idleWarnBody,
        duration: 0,
        placement: 'topRight',
      });
    }, IDLE_TIMEOUT - WARN_BEFORE);

    // Auto-logout at 15 minutes
    logoutTimerRef.current = setTimeout(() => {
      logout('idle');
    }, IDLE_TIMEOUT);
  }, [logout]);

  // Start/stop timers based on login state
  useEffect(() => {
    if (!user) {
      clearTimeout(logoutTimerRef.current);
      clearTimeout(warnTimerRef.current);
      return;
    }

    resetTimers();

    ACTIVITY_EVENTS.forEach(evt => window.addEventListener(evt, resetTimers, { passive: true }));
    return () => {
      clearTimeout(logoutTimerRef.current);
      clearTimeout(warnTimerRef.current);
      ACTIVITY_EVENTS.forEach(evt => window.removeEventListener(evt, resetTimers));
    };
  }, [user, resetTimers]);

  // Presence heartbeat while logged in (runs in background tabs too, at browser-throttled pace)
  useEffect(() => {
    if (!user) return undefined;
    const ping = () => { if (localStorage.getItem('token')) api.post('/auth/ping').catch(() => {}); };
    ping();
    const id = setInterval(ping, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateAvatar = async photo => {
    const token = localStorage.getItem('token');
    const form = new FormData();
    form.append('avatar', photo, 'avatar.jpg');
    const { data } = await api.put('/auth/me/avatar', form);
    if (localStorage.getItem('token') !== token) return;
    avatarVersion.current += 1;
    const stored = JSON.parse(localStorage.getItem('user'));
    if (stored?.id === user.id) localStorage.setItem('user', JSON.stringify({ ...stored, avatar: data.avatar }));
    setUser(previous => previous?.id === user.id ? { ...previous, avatar: data.avatar } : previous);
  };

  const hasRole = (...roles) => roles.includes(user?.role);
  const isAdmin = () => user?.role === 'admin';
  const canManage = () => ['admin', 'truotri', 'thuki'].includes(user?.role);

  return (
    <AuthContext.Provider value={{ user, loading, checkingSession, login, logout, updateAvatar, hasRole, isAdmin, canManage }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng trong AuthProvider');
  return ctx;
};
