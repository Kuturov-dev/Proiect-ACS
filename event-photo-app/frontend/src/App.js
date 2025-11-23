// frontend/src/App.js
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import GuestUpload from './components/GuestUpload';
import AdminLogin from './components/AdminLogin';
import AdminDashboard from './components/AdminDashboard';
import './styles/App.css';

function App() {
  const [isAdmin, setIsAdmin] = React.useState(false);

  React.useEffect(() => {
    // Verifică dacă există token admin salvat
    const token = localStorage.getItem('adminToken');
    if (token) {
      setIsAdmin(true);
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
    <Router>
      <div className="App">
        <Routes>
          {/* Ruta principală - Guest Upload */}
          <Route path="/guest/:qrCode" element={<GuestUpload />} />
          
          {/* Rute Admin */}
          <Route 
            path="/admin/login" 
            element={
              isAdmin ? <Navigate to="/admin/dashboard" /> : <AdminLogin onLogin={handleLogin} />
            } 
          />
          
          <Route 
            path="/admin/dashboard" 
            element={
              isAdmin ? <AdminDashboard onLogout={handleLogout} /> : <Navigate to="/admin/login" />
            } 
          />
          
          <Route 
            path="/admin" 
            element={<Navigate to="/admin/dashboard" />} 
          />
          
          {/* Ruta default */}
          <Route path="/" element={
            <div className="welcome-screen">
              <div className="welcome-content">
                <h1>🎉 Bine ai venit!</h1>
                <p>Scanează QR code-ul pentru a încărca poze și videoclipuri de la eveniment.</p>
                <div className="welcome-actions">
                  <a href="/admin/login" className="admin-link">
                    <button className="btn-primary">Login Admin</button>
                  </a>
                </div>
              </div>
            </div>
          } />
          
          {/* 404 */}
          <Route path="*" element={
            <div className="error-screen">
              <h1>404</h1>
              <p>Pagina nu a fost găsită</p>
              <a href="/">
                <button className="btn-primary">Înapoi la Home</button>
              </a>
            </div>
          } />
        </Routes>
      </div>
    </Router>
  );
}

export default App;