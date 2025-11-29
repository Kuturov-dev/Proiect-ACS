// frontend/src/components/AdminDashboard.js
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import EventSettings from './EventSettings';
import QRGenerator from './QRGenerator';
import GalleryView from './GalleryView';
import ParticlesBackground from './ParticlesBackground';

import { API_URL } from '../utils/api';

function AdminDashboard({ onLogout }) {
  const [activeTab, setActiveTab] = useState('events');
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statistics, setStatistics] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState('all'); // Pentru filtrul galeriei

  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_URL}/admin/events`, getAuthHeaders());
      setEvents(res.data.events);

      if (res.data.events.length > 0 && !selectedEvent) {
        setSelectedEvent(res.data.events[0]);
      }
    } catch (err) {
      console.error('Eroare la încărcarea evenimentelor:', err);
      // Doar dacă primim 401 (Unauthorized) și token-ul este invalid
      // Nu delogăm automat pentru erori de rețea sau server indisponibil
      if (err.response?.status === 401) {
        // Verifică dacă token-ul există încă în localStorage
        const token = localStorage.getItem('adminToken');
        if (!token) {
          // Token-ul a fost șters - delogăm
          onLogout();
        } else {
          // Token există dar serverul respinge - poate fi o problemă temporară
          // Nu delogăm automat pentru sesiune persistentă
          console.warn('Token respins de server, dar păstrăm sesiunea pentru reîncercare');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedEvent, onLogout]);

  const loadEventStatistics = useCallback(async (eventId) => {
    try {
      const res = await axios.get(
        `${API_URL}/admin/events/${eventId}`,
        getAuthHeaders()
      );
      setStatistics(res.data.statistics);
    } catch (err) {
      console.error('Eroare la încărcarea statisticilor:', err);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (selectedEvent) {
      loadEventStatistics(selectedEvent._id);
    }
  }, [selectedEvent, loadEventStatistics]);

  const handleCreateEvent = async (formData) => {
    try {
      const res = await axios.post(
        `${API_URL}/admin/events`,
        formData,
        getAuthHeaders()
      );

      if (res.data.success) {
        await loadEvents();
        alert('Eveniment creat cu succes!');
        setActiveTab('events');
      }
    } catch (err) {
      alert(
        'Eroare la crearea evenimentului: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (
      !window.confirm(
        'Sigur dorești să ștergi acest eveniment? Toate datele asociate vor fi pierdute!'
      )
    ) {
      return;
    }

    try {
      await axios.delete(
        `${API_URL}/admin/events/${eventId}`,
        getAuthHeaders()
      );
      alert('Eveniment șters cu succes!');
      await loadEvents();

      if (selectedEvent?._id === eventId) {
        setSelectedEvent((prev) =>
          events.length > 0 ? events[0] : null
        );
      }
    } catch (err) {
      alert(
        'Eroare la ștergerea evenimentului: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString('ro-RO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    const badges = {
      upcoming: { text: 'Viitor', color: '#3b82f6' },
      active: { text: 'Activ', color: '#10b981' },
      ended: { text: 'Terminat', color: '#6b7280' },
    };

    const badge = badges[status] || badges.upcoming;

    return (
      <span
        style={{
          padding: '4px 12px',
          borderRadius: '12px',
          backgroundColor: badge.color,
          color: 'white',
          fontSize: '0.85em',
          fontWeight: '600',
        }}
      >
        {badge.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="admin-dashboard">
        <div className="loading">
          <div className="spinner"></div>
          <p>Se încarcă...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <ParticlesBackground />
      <div className="auth-overlay"></div>
      {/* Header cu design modern - stil exemplu */}
      <header className="admin-header">
        <div className="admin-header__wrapper">
          <div className="admin-header__logo">
            <div className="admin-header__title">
              <h1>Panou Admin</h1>
              <p>Gestionează evenimentele și încărcările</p>
            </div>
            <button 
              className="admin-header__menu-toggle"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle menu"
            >
              <span className={menuOpen ? 'active' : ''}>+</span>
            </button>
          </div>
          <div className={`admin-header__navigation-wrapper ${menuOpen ? 'open' : ''}`}>
            <nav className="admin-header__navigation">
              <ul className="admin-header__list">
                <li className={`admin-header__list-item ${activeTab === 'events' ? 'active' : ''}`}>
                  <button onClick={() => {
                    setActiveTab('events');
                    setMenuOpen(false);
                  }}>
                    <span>📅 Evenimente</span>
                  </button>
                </li>
                <li className={`admin-header__list-item ${activeTab === 'createEvent' ? 'active' : ''}`}>
                  <button onClick={() => {
                    setActiveTab('createEvent');
                    setMenuOpen(false);
                  }}>
                    <span>➕ Eveniment Nou</span>
                  </button>
                </li>
                <li className={`admin-header__list-item ${activeTab === 'qr' ? 'active' : ''} ${!selectedEvent ? 'disabled' : ''}`}>
                  <button onClick={() => {
                    setActiveTab('qr');
                    setMenuOpen(false);
                  }} disabled={!selectedEvent}>
                    <span>🔲 QR Coduri</span>
                  </button>
                </li>
                <li className={`admin-header__list-item ${activeTab === 'gallery' ? 'active' : ''} ${!selectedEvent ? 'disabled' : ''}`}>
                  <button onClick={() => {
                    setActiveTab('gallery');
                    setMenuOpen(false);
                  }} disabled={!selectedEvent}>
                    <span>🖼️ Galerie</span>
                  </button>
                </li>
              </ul>
            </nav>
            <div className="admin-header__buttons-wrapper">
              <button className="admin-header__button" onClick={onLogout}>
                <span>Logout</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="14" viewBox="0 0 16 14" fill="none">
                  <path d="M0.5 6.99996H15.5M15.5 6.99996L9.66667 1.16663M15.5 6.99996L9.66667 12.8333" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="dashboard-content">
        {/* Tab Evenimente */}
        {activeTab === 'events' && (
          <div className="events-tab">
            <div className="events-list">
              <div className="section-header">
                <h2>Evenimente</h2>
              </div>

              {events.length === 0 ? (
                <div className="empty-state">
                  <p>Nu există evenimente create</p>
                  <button
                    className="btn-primary"
                    onClick={() => setActiveTab('createEvent')}
                  >
                    Creează primul eveniment
                  </button>
                </div>
              ) : (
                <div className="events-grid">
                  {events.map((event) => (
                    <div
                      key={event._id}
                      className={
                        'event-card ' +
                        (selectedEvent?._id === event._id ? 'selected' : '')
                      }
                      onClick={() => setSelectedEvent(event)}
                    >
                      <div className="event-card-header">
                        <h3>{event.name}</h3>
                        {getStatusBadge(event.status)}
                      </div>

                      <div className="event-card-body">
                        <p>
                          <strong>Început:</strong>{' '}
                          {formatDate(event.startDate)}
                        </p>
                        <p>
                          <strong>Sfârșit:</strong>{' '}
                          {formatDate(event.endDate)}
                        </p>
                        <p>
                          <strong>Limite:</strong> {event.maxPhotos} poze,{' '}
                          {event.maxVideos} videoclipuri
                        </p>
                      </div>

                      <div className="event-card-actions">
                        <button
                          className="btn-danger-small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEvent(event._id);
                          }}
                        >
                          Șterge
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedEvent && statistics && (
              <div className="event-statistics">
                <h2>Statistici - {selectedEvent.name}</h2>
                <div className="stats-grid">
                  <div 
                    className="stat-box clickable"
                    onClick={() => {
                      setActiveTab('qr');
                      setMenuOpen(false);
                    }}
                    title="Click pentru a vedea invitații și QR coduri"
                  >
                    <span className="stat-icon">👥</span>
                    <span className="stat-number">{statistics.guests}</span>
                    <span className="stat-label">Invitați</span>
                  </div>
                  <div 
                    className="stat-box clickable"
                    onClick={() => {
                      setActiveTab('gallery');
                      setGalleryFilter('photo');
                      setMenuOpen(false);
                    }}
                    title="Click pentru a vedea pozele"
                  >
                    <span className="stat-icon">📸</span>
                    <span className="stat-number">{statistics.photos}</span>
                    <span className="stat-label">Poze</span>
                  </div>
                  <div 
                    className="stat-box clickable"
                    onClick={() => {
                      setActiveTab('gallery');
                      setGalleryFilter('video');
                      setMenuOpen(false);
                    }}
                    title="Click pentru a vedea videoclipurile"
                  >
                    <span className="stat-icon">🎥</span>
                    <span className="stat-number">{statistics.videos}</span>
                    <span className="stat-label">Video-uri</span>
                  </div>
                  <div 
                    className="stat-box clickable"
                    onClick={() => {
                      setActiveTab('gallery');
                      setGalleryFilter('all');
                      setMenuOpen(false);
                    }}
                    title="Click pentru a vedea toate fișierele"
                  >
                    <span className="stat-icon">📦</span>
                    <span className="stat-number">
                      {statistics.totalUploads}
                    </span>
                    <span className="stat-label">Total fișiere</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab Creare Eveniment */}
        {activeTab === 'createEvent' && (
          <EventSettings
            onSave={handleCreateEvent}
            onCancel={() => setActiveTab('events')}
          />
        )}

        {/* Tab QR */}
        {activeTab === 'qr' && selectedEvent && (
          <QRGenerator event={selectedEvent} onUpdate={loadEvents} />
        )}

        {/* Tab Galerie */}
        {activeTab === 'gallery' && selectedEvent && (
          <GalleryView 
            event={selectedEvent} 
            initialFilter={galleryFilter}
          />
        )}
      </div>
    </div>
  );
}

export default AdminDashboard;
