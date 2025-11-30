import React, { useState } from 'react';
import axios from 'axios';
import { getApiUrl } from '../utils/api';
import ParticlesBackground from './ParticlesBackground';

function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const API_URL = getApiUrl();
      const res = await axios.post(`${API_URL}/admin/login`, {
        username,
        password,
      });

      if (res.data.success && res.data.token) {
        onLogin(res.data.token);
      } else {
        setError(res.data.message || 'Eroare la autentificare');
      }
    } catch (err) {
      console.error('Login error:', err);
      if (err.response) {
        // Server responded with error
        setError(err.response.data?.message || `Eroare ${err.response.status}: ${err.response.statusText}`);
      } else if (err.request) {
        // Request made but no response
        const API_URL = getApiUrl();
        setError(`Nu s-a putut conecta la server. Verifică dacă backend-ul rulează pe ${API_URL}`);
      } else {
        // Something else happened
        setError(err.message || 'Eroare de rețea');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container login-page">
      <ParticlesBackground />
      <div className="auth-overlay"></div>
      <div className="auth-container">
        <div className="center-card login-card auth-card">
          <div className="login-header">
            <div className="login-icon">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <rect x="8" y="8" width="48" height="48" rx="12" fill="url(#loginGradient)"/>
                <path d="M32 20L36 28L44 30L38 36L39 44L32 40L25 44L26 36L20 30L28 28Z" fill="white"/>
                <defs>
                  <linearGradient id="loginGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0057ff"/>
                    <stop offset="100%" stopColor="#0047cc"/>
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <h1>Admin Login</h1>
            <p className="text-muted">
              Autentifică-te pentru a administra evenimentul și pozele invitaților.
            </p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} className="form">
            <div className="form-group">
              <label>Utilizator</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
              />
            </div>
            <div className="form-group">
              <label>Parolă</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Se autentifică...' : 'Login'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default AdminLogin;
