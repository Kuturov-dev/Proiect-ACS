import React, { useState, useEffect } from 'react';
import axios from 'axios';
import EventSettings from './EventSettings';
import QRGenerator from './QRGenerator';
import GalleryView from './GalleryView';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

function AdminDashboard({ onLogout }) {
  const [activeTab, setActiveTab] = useState('events');
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statistics, setStatistics] = useState(null);

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEvent) {
      loadEventStatistics(selectedEvent._id);
    }
  }, [selectedEvent]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };
  };

  const loadEvents = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/admin/events`, getAuthHeaders());
      setEvents(response.data.events);
      
      if (response.data.events.length > 0 && !selectedEvent) {
        setSelectedEvent(response.data.events[0]);
      }
    } catch (err) {
      console.error('Eroare la încărcarea evenimentelor:', err);
      if (err.response?.status === 401) {
        onLogout();
      }
    } finally {
      setLoading(false);
    }
  };

  const loadEventStatistics = async (eventId) => {
    try {
      const response = await axios.get(`${API_URL}/admin/events/${eventId}`, getAuthHeaders());
      setStatistics(response.data.statistics);
    } catch (err) {
      console.error('Eroare la încărcarea statisticilor:', err);
    }
  };

  const handleCreateEvent = async (eventData) => {
    try {
      const response = await axios.post(`${API_URL}/admin/events`, eventData, getAuthHeaders());
      
      if (response.data.success) {
        await loadEvents();
        alert('Eveniment creat cu succes!');
      }
    } catch (err) {
      alert('Eroare la crearea evenimentului: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Sigur dorești să ștergi acest eveniment? Toate datele asociate vor fi pierdute!')) {
      return;
    }

    try {
      await axios.delete(`${API_URL}/admin/events/${eventId}`, getAuthHeaders());
      alert('Eveniment șters cu succes!');
      await loadEvents();
      
      if (selectedEvent?._id === eventId) {
        setSelectedEvent(events[0] || null);
      }
    } catch (err) {
      alert('Eroare la ștergerea evenimentului: ' + (err.response?.data?.error || err.message));
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString('ro-RO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusBadge = (status) => {
    const badges = {
      upcoming: { text: 'Viitor', color: '#3b82f6' },
      active: { text: 'Activ', color: '#10b981' },
      ended: { text: 'Terminat', color: '#6b7280' }
    };
    
    const badge = badges[status] || badges.upcoming;
    
    return (
      <span style={{ 
        padding: '4px 12px', 
        borderRadius: '12px', 
        backgroundColor: badge.color,
        color: 'white',
        fontSize: '0.85em',
        fontWeight: '600'
      }}>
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
      {/* Header */}
      <div className="dashboard-header">
        <div className="header-left">
          <h1>🎉 Panou Admin</h1>
          <p>Gestionează evenimentele și încărcările</p>
        </div>
        <div className="header-right">
          <button className="btn-logout" onClick={onLogout}>
            Logout
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="dashboard-tabs">
        <button 
          className={activeTab === 'events' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('events')}
        >
          📅 Evenimente
        </button>
        <button 
          className={activeTab === 'qr' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('qr')}
          disabled={!selectedEvent}
        >
          🔲 QR Coduri
        </button>
        <button 
          className={activeTab === 'gallery' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('gallery')}
          disabled={!selectedEvent}
        >
          🖼️ Galerie
        </button>
      </div>

      {/* Content */}
      <div className="dashboard-content">
        {/* Evenimente Tab */}
        {activeTab === 'events' && (
          <div className="events-tab">
            {/* Lista Evenimente */}
            <div className="events-list">
              <div className="section-header">
                <h2>Evenimente</h2>
                <button 
                  className="btn-primary"
                  onClick={() => setActiveTab('createEvent')}
                >
                  + Eveniment Nou
                </button>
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
                  {events.map(event => (
                    <div 
                      key={event._id}
                      className={`event-card ${selectedEvent?._id === event._id ? 'selected' : ''}`}
                      onClick={() => setSelectedEvent(event)}
                    >
                      <div className="event-card-header">
                        <h3>{event.name}</h3>
                        {getStatusBadge(event.status)}
                      </div>
                      
                      <div className="event-card-body">
                        <p><strong>Început:</strong> {formatDate(event.startDate)}</p>
                        <p><strong>Sfârșit:</strong> {formatDate(event.endDate)}</p>
                        <p><strong>Limite:</strong> {event.maxPhotos} poze, {event.maxVideos} videoclipuri</p>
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

            {/* Statistici pentru evenimentul selectat */}
            {selectedEvent && statistics && (
              <div className="event-statistics">
                <h2>Statistici - {selectedEvent.name}</h2>
                <div className="stats-grid">
                  <div className="stat-box">
                    <span className="stat-icon">👥</span>
                    <span className="stat-number">{statistics.guests}</span>
                    <span className="stat-label">Invitați</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-icon">📸</span>
                    <span className="stat-number">{statistics.photos}</span>
                    <span className="stat-label">Poze</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-icon">🎥</span>
                    <span className="stat-number">{statistics.videos}</span>
                    <span className="stat-label">Video-uri</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-icon">📦</span>
                    <span className="stat-number">{statistics.totalUploads}</span>
                    <span className="stat-label">Total Fișiere</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Create Event Tab */}
        {activeTab === 'createEvent' && (
          <EventSettings 
            onSave={handleCreateEvent}
            onCancel={() => setActiveTab('events')}
          />
        )}

        {/* QR Tab */}
        {activeTab === 'qr' && selectedEvent && (
          <QRGenerator 
            event={selectedEvent}
            onUpdate={loadEvents}
          />
        )}

        {/* Gallery Tab */}
        {activeTab === 'gallery' && selectedEvent && (
          <GalleryView 
            event={selectedEvent}
          />
        )}
      </div>
    </div>
  );
}

export default AdminDashboard;