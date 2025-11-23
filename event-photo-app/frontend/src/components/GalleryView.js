
import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const BASE_URL = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';

function GalleryView({ event }) {
  const [uploads, setUploads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all', 'photo', 'video'
  const [selectedFile, setSelectedFile] = useState(null);

  useEffect(() => {
    loadUploads();
  }, [event]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };
  };

  const loadUploads = async () => {
    try {
      setLoading(true);
      const response = await axios.get(
        `${API_URL}/admin/events/${event._id}/uploads`,
        getAuthHeaders()
      );
      setUploads(response.data.uploads);
    } catch (err) {
      console.error('Eroare la încărcarea fișierelor:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadAll = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/events/${event._id}/uploads/download`,
        {
          ...getAuthHeaders(),
          responseType: 'blob'
        }
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${event.name}-Files.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Eroare la descărcarea fișierelor: ' + (err.response?.data?.error || err.message));
    }
  };

  const filteredUploads = uploads.filter(upload => {
    if (filter === 'all') return true;
    return upload.fileType === filter;
  });

  const formatFileSize = (bytes) => {
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString('ro-RO');
  };

  if (loading) {
    return (
      <div className="gallery-view">
        <div className="loading">
          <div className="spinner"></div>
          <p>Se încarcă...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="gallery-view">
      {/* Header */}
      <div className="gallery-header">
        <h2>Galerie - {event.name}</h2>
        <div className="gallery-actions">
          <div className="filter-buttons">
            <button
              className={filter === 'all' ? 'active' : ''}
              onClick={() => setFilter('all')}
            >
              Toate ({uploads.length})
            </button>
            <button
              className={filter === 'photo' ? 'active' : ''}
              onClick={() => setFilter('photo')}
            >
              📷 Poze ({uploads.filter(u => u.fileType === 'photo').length})
            </button>
            <button
              className={filter === 'video' ? 'active' : ''}
              onClick={() => setFilter('video')}
            >
              🎥 Video ({uploads.filter(u => u.fileType === 'video').length})
            </button>
          </div>
          
          {uploads.length > 0 && (
            <button className="btn-primary" onClick={handleDownloadAll}>
              📥 Descarcă Toate
            </button>
          )}
        </div>
      </div>

      {/* Gallery Grid */}
      {filteredUploads.length === 0 ? (
        <div className="empty-state">
          <p>Nu există fișiere încărcate momentan</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filteredUploads.map(upload => (
            <div 
              key={upload._id} 
              className="gallery-item"
              onClick={() => setSelectedFile(upload)}
            >
              {upload.fileType === 'photo' ? (
                <img 
                  src={`${BASE_URL}/${upload.filePath}`}
                  alt={upload.originalName}
                  className="gallery-thumbnail"
                />
              ) : (
                <div className="video-thumbnail">
                  <span className="video-icon">🎥</span>
                  <video 
                    src={`${BASE_URL}/${upload.filePath}`}
                    className="gallery-thumbnail"
                  />
                </div>
              )}
              
              <div className="gallery-item-info">
                <p className="file-name">{upload.originalName}</p>
                <p className="file-meta">
                  {upload.guestId?.name} - {upload.guestId?.table}
                </p>
                <p className="file-size">{formatFileSize(upload.fileSize)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal pentru preview */}
      {selectedFile && (
        <div className="modal-overlay" onClick={() => setSelectedFile(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedFile(null)}>
              ✕
            </button>
            
            <div className="modal-body">
              {selectedFile.fileType === 'photo' ? (
                <img 
                  src={`${BASE_URL}/${selectedFile.filePath}`}
                  alt={selectedFile.originalName}
                  className="modal-image"
                />
              ) : (
                <video 
                  src={`${BASE_URL}/${selectedFile.filePath}`}
                  controls
                  className="modal-video"
                />
              )}
            </div>
            
            <div className="modal-info">
              <h3>{selectedFile.originalName}</h3>
              <p><strong>Încărcat de:</strong> {selectedFile.guestId?.name}</p>
              <p><strong>Masă:</strong> {selectedFile.guestId?.table}</p>
              <p><strong>Data:</strong> {formatDate(selectedFile.uploadedAt)}</p>
              <p><strong>Dimensiune:</strong> {formatFileSize(selectedFile.fileSize)}</p>
              
              <a 
                href={`${BASE_URL}/${selectedFile.filePath}`}
                download={selectedFile.originalName}
                className="btn-primary"
              >
                📥 Descarcă
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GalleryView;