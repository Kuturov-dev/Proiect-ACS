// frontend/src/App.js
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import GuestUpload from './components/GuestUpload';
import AdminLogin from './components/AdminLogin';
import AdminDashboard from './components/AdminDashboard';
import ErrorBoundary from './components/ErrorBoundary';

function App() {
  const [isAdmin, setIsAdmin] = React.useState(false);

  React.useEffect(() => {
    const token = localStorage.getItem('adminToken');
    if (token) {
      // Validează token-ul cu serverul (sesiune persistentă - nu expiră automat)
      const validateToken = async () => {
        try {
          const axios = (await import('axios')).default;
          const { getApiUrl } = await import('./utils/api');
          const API_URL = getApiUrl();
          const res = await axios.get(`${API_URL}/admin/verify-token`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.data.success) {
            setIsAdmin(true);
          } else {
            // Doar dacă serverul răspunde explicit că token-ul este invalid
            localStorage.removeItem('adminToken');
            setIsAdmin(false);
          }
        } catch (error) {
          // Verifică dacă eroarea este 401 (token invalid) sau altă eroare
          // Nu șterge token-ul pentru erori de rețea sau server indisponibil
          if (error.response?.status === 401) {
            // Token invalid sau corupt - șterge doar în acest caz
            localStorage.removeItem('adminToken');
            setIsAdmin(false);
          } else {
            // Eroare de rețea sau server indisponibil - păstrează token-ul
            // Utilizatorul rămâne logat și poate încerca din nou
            console.warn('Eroare de rețea la validarea token-ului, păstrăm sesiunea:', error.message);
            setIsAdmin(true); // Păstrează starea de admin pentru sesiune persistentă
          }
        }
      };
      validateToken();
    }
  }, []);

  const handleLogin = (token) => {
    localStorage.setItem('adminToken', token);
    setIsAdmin(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    setIsAdmin(false);
  };

  return (
    <ErrorBoundary>
      <Router>
        <div className="app-container">
          <Routes>
            {/* Pagina de upload pentru invitați (din QR) */}
            <Route path="/guest/:qrCode" element={<GuestUpload />} />

          {/* Login admin */}
          <Route
            path="/admin/login"
            element={
              isAdmin ? (
                <Navigate to="/admin/dashboard" replace />
              ) : (
                <AdminLogin onLogin={handleLogin} />
              )
            }
          />

          {/* Dashboard admin */}
          <Route
            path="/admin/dashboard"
            element={
              isAdmin ? (
                <AdminDashboard onLogout={handleLogout} />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />

          {/* Redirect root către login admin (poți schimba după preferință) */}
          <Route path="/" element={<Navigate to="/admin/login" replace />} />

          {/* 404 simplu */}
          <Route
            path="*"
            element={
              <div className="error-screen">
                <h1>404</h1>
                <p>Pagina nu a fost găsită</p>
                <a href="/admin/login">
                  <button className="btn-primary">Înapoi la login</button>
                </a>
              </div>
            }
          />
          </Routes>
        </div>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
