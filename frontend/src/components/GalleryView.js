// frontend/src/components/GalleryView.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';

import { getApiUrl } from '../utils/api';

// Obține URL-ul backend-ului fără /api pentru fișiere statice
const getBaseUrl = () => {
  if (typeof window === 'undefined') {
    return 'http://localhost:5000';
  }
  
  const apiUrl = getApiUrl();
  // Elimină /api din URL pentru a obține base URL-ul backend-ului
  let baseUrl = apiUrl.replace('/api', '').replace(/\/$/, ''); // Elimină și trailing slash
  
  // Pentru fișiere statice, folosește același hostname ca frontend-ul, dar cu portul backend-ului (5000)
  const currentHost = window.location.hostname;
  
  // Dacă accesezi de pe IP (nu localhost), folosește același IP pentru backend
  if (currentHost !== 'localhost' && currentHost !== '127.0.0.1') {
    baseUrl = `http://${currentHost}:5000`;
  } else {
    // Pentru localhost, folosește localhost:5000
    baseUrl = 'http://localhost:5000';
  }
  
  console.log('[GalleryView] BASE_URL pentru fișiere statice:', baseUrl);
  console.log('[GalleryView] API_URL:', apiUrl);
  console.log('[GalleryView] Current hostname:', currentHost);
  return baseUrl;
};

function GalleryView({ event, initialFilter = 'all' }) {
  // Recalculează baseUrl la fiecare render pentru a detecta IP-ul corect
  const [baseUrl, setBaseUrl] = useState(() => getBaseUrl());
  
  // Recalculează baseUrl când se schimbă hostname-ul (pentru acces din rețea)
  React.useEffect(() => {
    const newBaseUrl = getBaseUrl();
    setBaseUrl(newBaseUrl);
  }, []);
  const [uploads, setUploads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(initialFilter); // 'all', 'photo', 'video'
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedGuests, setSelectedGuests] = useState([]); // Array de ID-uri guest
  const [selectedFiles, setSelectedFiles] = useState([]); // Array de ID-uri upload pentru descărcare
  const [selectionMode, setSelectionMode] = useState(false); // Mod selecție activ/inactiv

  // Ascunde header-ul când modal-ul este deschis
  useEffect(() => {
    if (selectedFile) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    // Cleanup când componenta este demontată
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [selectedFile]);

  // Actualizează filtrul când se schimbă initialFilter
  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);
  
  // Recalculează URL-ul când se schimbă hostname-ul (pentru schimbarea rețelei)
  useEffect(() => {
    const newBaseUrl = getBaseUrl();
    if (newBaseUrl !== baseUrl) {
      setBaseUrl(newBaseUrl);
    }
    // baseUrl este intenționat omis din dependency array - vrem să verificăm doar la mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  const BASE_URL = baseUrl;

  useEffect(() => {
    if (event?._id) {
      loadUploads();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);


  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const loadUploads = async () => {
    try {
      setLoading(true);
      const API_URL = getApiUrl();
      const res = await axios.get(
        `${API_URL}/admin/events/${event._id}/uploads`,
        getAuthHeaders()
      );
      setUploads(res.data.uploads);
    } catch (err) {
      console.error('Eroare la încărcarea fișierelor:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadAll = async () => {
    try {
      const API_URL = getApiUrl();
      const res = await axios.get(
        `${API_URL}/admin/events/${event._id}/uploads/download`,
        {
          ...getAuthHeaders(),
          responseType: 'blob',
        }
      );

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${event.name}-Files.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert(
        'Eroare la descărcarea fișierelor: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const handleDownloadSelected = async () => {
    if (selectedFiles.length === 0) {
      alert('Selectează cel puțin un fișier pentru descărcare!');
      return;
    }

    try {
      const API_URL = getApiUrl();
      const res = await axios.post(
        `${API_URL}/admin/events/${event._id}/uploads/download-selected`,
        { fileIds: selectedFiles },
        {
          ...getAuthHeaders(),
          responseType: 'blob',
        }
      );

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${event.name}-Selected-${selectedFiles.length}-Files.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      // Resetează selecția după descărcare
      setSelectedFiles([]);
      setSelectionMode(false);
    } catch (err) {
      alert(
        'Eroare la descărcarea fișierelor selectate: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const handleDownloadIndividual = async (upload) => {
    try {
      console.log('[DOWNLOAD-INDIVIDUAL] Starting download for:', upload.originalName);
      const authHeaders = getAuthHeaders();
      console.log('[DOWNLOAD-INDIVIDUAL] Auth headers:', {
        hasToken: !!authHeaders.headers.Authorization,
        tokenStart: authHeaders.headers.Authorization?.substring(0, 20)
      });

      const API_URL = getApiUrl();
      const res = await axios.get(
        `${API_URL}/admin/uploads/${upload._id}/download`,
        {
          ...authHeaders,
          responseType: 'blob',
        }
      );

      console.log('[DOWNLOAD-INDIVIDUAL] Download successful, creating blob');
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', upload.originalName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url); // Clean up
    } catch (err) {
      console.error('[DOWNLOAD-INDIVIDUAL] Error:', err);
      console.error('[DOWNLOAD-INDIVIDUAL] Response:', err.response?.data);
      alert(
        'Eroare la descărcarea fișierului: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const toggleFileSelection = (fileId) => {
    setSelectedFiles(prev => {
      if (prev.includes(fileId)) {
        return prev.filter(id => id !== fileId);
      } else {
        return [...prev, fileId];
      }
    });
  };

  const toggleGuestSelection = (guestId) => {
    setSelectedGuests(prev => {
      if (prev.includes(guestId)) {
        return prev.filter(id => id !== guestId);
      } else {
        return [...prev, guestId];
      }
    });
  };

  const selectAllFiltered = () => {
    const filteredIds = filteredUploads.map(upload => upload._id);
    setSelectedFiles(prev => {
      // Dacă toate sunt deja selectate, deselectează-le
      const allSelected = filteredIds.every(id => prev.includes(id));
      if (allSelected) {
        return prev.filter(id => !filteredIds.includes(id));
      } else {
        // Adaugă toate celelalte
        const newIds = filteredIds.filter(id => !prev.includes(id));
        return [...prev, ...newIds];
      }
    });
  };

  // Obține lista unică de invitați
  const uniqueGuests = React.useMemo(() => {
    const guestsMap = new Map();
    uploads.forEach(upload => {
      if (upload.guestId && upload.guestId._id) {
        const guestId = upload.guestId._id;
        if (!guestsMap.has(guestId)) {
          guestsMap.set(guestId, {
            id: guestId,
            name: upload.guestId.name || 'Necunoscut',
            table: upload.guestId.table || 'Necunoscută'
          });
        }
      }
    });
    return Array.from(guestsMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [uploads]);

  const filteredUploads = uploads.filter((upload) => {
    // Filtrare după tip (photo/video/all)
    if (filter !== 'all' && upload.fileType !== filter) {
      return false;
    }
    
    // Filtrare după invitați (suportă multipli)
    if (selectedGuests.length > 0) {
      if (!upload.guestId || !selectedGuests.includes(upload.guestId._id)) {
        return false;
      }
    }
    
    return true;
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
      {/* Header - Segmented Control Design */}
      <div className="gallery-header-modern">
        <h2 className="gallery-title">Galerie - {event.name}</h2>
        <div className="gallery-controls">
          <div className="gallery-segmented-control">
            <button
              className={`segment-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Toate ({uploads.length})
            </button>
            <button
              className={`segment-btn ${filter === 'photo' ? 'active' : ''}`}
              onClick={() => setFilter('photo')}
            >
              Poze ({uploads.filter((u) => u.fileType === 'photo').length})
            </button>
            <button
              className={`segment-btn ${filter === 'video' ? 'active' : ''}`}
              onClick={() => setFilter('video')}
            >
              Video ({uploads.filter((u) => u.fileType === 'video').length})
            </button>
          </div>
          <button 
            className={selectionMode ? "gallery-selection-mode active" : "gallery-selection-mode"}
            onClick={() => {
              const newMode = !selectionMode;
              setSelectionMode(newMode);
              if (!newMode) {
                setSelectedFiles([]); // Resetează selecția când dezactivezi modul
              }
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #0057ff',
              backgroundColor: selectionMode ? '#0057ff' : 'transparent',
              color: selectionMode ? '#fff' : '#0057ff',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              marginLeft: '12px'
            }}
          >
            {selectionMode ? '✓ Mod selecție activ' : '☐ Mod selecție'}
          </button>
          {uploads.length > 0 && (
            <button className="gallery-download-all" onClick={handleDownloadAll}>
              📥 Descarcă Toate
            </button>
          )}
        </div>
        
        {/* Filtru invitați cu checkbox-uri */}
        {uniqueGuests.length > 0 && (
          <div style={{ 
            marginTop: '12px', 
            padding: '12px 16px', 
            background: '#f8f9fa', 
            borderRadius: '8px',
            border: '1px solid #e0e0e0'
          }}>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              marginBottom: '8px'
            }}>
              <strong style={{ fontSize: '14px', color: '#333' }}>👥 Filtrare după invitați:</strong>
              {selectedGuests.length > 0 && (
                <button 
                  onClick={() => setSelectedGuests([])}
                  style={{ 
                    padding: '4px 8px', 
                    background: 'transparent', 
                    border: '1px solid #dc3545', 
                    color: '#dc3545', 
                    borderRadius: '4px', 
                    cursor: 'pointer',
                    fontSize: '12px'
                  }}
                >
                  Șterge filtru
                </button>
              )}
            </div>
            <div style={{ 
              display: 'flex', 
              flexWrap: 'wrap', 
              gap: '8px',
              maxHeight: '100px',
              overflowY: 'auto'
            }}>
              {uniqueGuests.map((guest) => (
                <label
                  key={guest.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: selectedGuests.includes(guest.id) 
                      ? '2px solid #0057ff' 
                      : '1px solid #ddd',
                    backgroundColor: selectedGuests.includes(guest.id) 
                      ? '#e7f3ff' 
                      : '#fff',
                    cursor: 'pointer',
                    fontSize: '13px',
                    userSelect: 'none'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedGuests.includes(guest.id)}
                    onChange={() => toggleGuestSelection(guest.id)}
                    style={{ marginRight: '6px', cursor: 'pointer' }}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span>
                    {guest.name} {guest.table ? `(${guest.table})` : ''}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        
        {/* Indicator selecție fișiere */}
        {selectionMode && selectedFiles.length > 0 && (
          <div style={{ 
            marginTop: '12px', 
            padding: '8px 16px', 
            background: '#fff3cd', 
            borderRadius: '8px', 
            fontSize: '14px', 
            color: '#856404',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <span>
              📌 <strong>{selectedFiles.length}</strong> {selectedFiles.length === 1 ? 'fișier selectat' : 'fișiere selectate'}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={selectAllFiltered}
                style={{
                  padding: '4px 12px',
                  background: 'transparent',
                  border: '1px solid #856404',
                  color: '#856404',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px'
                }}
              >
                {filteredUploads.every(u => selectedFiles.includes(u._id)) 
                  ? 'Deselectează toate' 
                  : 'Selectează toate'}
              </button>
              <button
                onClick={handleDownloadSelected}
                style={{
                  padding: '4px 12px',
                  background: '#0057ff',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '500'
                }}
              >
                📥 Descarcă selectate ({selectedFiles.length})
              </button>
              <button
                onClick={() => {
                  setSelectedFiles([]);
                  setSelectionMode(false);
                }}
                style={{
                  padding: '4px 12px',
                  background: 'transparent',
                  border: '1px solid #856404',
                  color: '#856404',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px'
                }}
              >
                Anulează
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Grid */}
      {filteredUploads.length === 0 ? (
        <div className="empty-state">
          <p>Nu există fișiere încărcate momentan</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filteredUploads.map((upload) => (
            <div
              key={upload._id}
              className={`gallery-item ${selectionMode ? 'selection-mode' : ''} ${selectedFiles.includes(upload._id) ? 'selected' : ''}`}
              onClick={() => {
                if (selectionMode) {
                  toggleFileSelection(upload._id);
                } else {
                  setSelectedFile(upload);
                }
              }}
              style={{
                position: 'relative',
                cursor: selectionMode ? 'pointer' : 'pointer'
              }}
            >
              {/* Checkbox pentru selecție */}
              {selectionMode && (
                <div
                  className="gallery-item-checkbox"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFileSelection(upload._id);
                  }}
                  style={{
                    position: 'absolute',
                    top: '8px',
                    left: '8px',
                    zIndex: 10,
                    width: '24px',
                    height: '24px',
                    borderRadius: '4px',
                    backgroundColor: selectedFiles.includes(upload._id) 
                      ? '#0057ff' 
                      : 'rgba(255, 255, 255, 0.9)',
                    border: '2px solid',
                    borderColor: selectedFiles.includes(upload._id) 
                      ? '#0057ff' 
                      : '#ccc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                  }}
                >
                  {selectedFiles.includes(upload._id) && (
                    <span style={{ color: '#fff', fontSize: '16px', fontWeight: 'bold' }}>✓</span>
                  )}
                </div>
              )}
              {upload.fileType === 'photo' ? (
                <div className="gallery-thumbnail-wrapper">
                  <img
                    src={`${BASE_URL}/uploads/files/${encodeURIComponent(upload.fileName)}`}
                    alt={upload.originalName || 'Imagine'}
                    className="gallery-thumbnail"
                    loading="lazy"
                    onLoad={() => {
                      console.log('[GalleryView] Imagine încărcată cu succes:', `${BASE_URL}/uploads/files/${upload.fileName}`);
                    }}
                    onError={(e) => {
                      const imageUrl = `${BASE_URL}/uploads/files/${encodeURIComponent(upload.fileName)}`;
                      console.error('[GalleryView] Eroare la încărcarea imaginii:', {
                        url: imageUrl,
                        fileName: upload.fileName,
                        baseUrl: BASE_URL,
                        upload: upload
                      });
                      e.target.style.display = 'none';
                      const placeholder = e.target.parentElement;
                      if (placeholder && !placeholder.querySelector('.image-placeholder')) {
                        const placeholderDiv = document.createElement('div');
                        placeholderDiv.className = 'image-placeholder';
                        placeholderDiv.innerHTML = '<span>📷</span><span>Imagine indisponibilă</span>';
                        placeholder.appendChild(placeholderDiv);
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="video-thumbnail">
                  <span className="video-icon">🎥</span>
                </div>
              )}

              <div className="gallery-item-info">
                <p className="file-name" title={upload.originalName}>
                  {upload.originalName}
                </p>
                <p className="file-meta">
                  {upload.guestId?.name || 'Necunoscut'} - {upload.guestId?.table || 'Necunoscută'}
                </p>
                <p className="file-size">
                  {formatFileSize(upload.fileSize)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {selectedFile && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedFile(null)}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedFile(null)}
            >
              ✕
            </button>

            <div className="modal-body">
              {selectedFile.fileType === 'photo' ? (
                <img
                  src={`${BASE_URL}/uploads/files/${encodeURIComponent(selectedFile.fileName)}`}
                  alt={selectedFile.originalName || 'Imagine'}
                  className="modal-image"
                  onError={(e) => {
                    const imageUrl = `${BASE_URL}/uploads/files/${selectedFile.fileName}`;
                    console.error('[GalleryView] Eroare la încărcarea imaginii în modal:', {
                      url: imageUrl,
                      fileName: selectedFile.fileName,
                      baseUrl: BASE_URL
                    });
                    e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="300"%3E%3Crect fill="%23f0f0f0" width="400" height="300"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999"%3EImagine indisponibilă%3C/text%3E%3C/svg%3E';
                  }}
                />
              ) : (
                <video
                  src={`${BASE_URL}/uploads/files/${encodeURIComponent(selectedFile.fileName)}`}
                  controls
                  preload="metadata"
                  className="modal-video"
                  crossOrigin="anonymous"
                  onError={(e) => {
                    console.error('[GalleryView] Eroare la încărcarea video:', {
                      url: `${BASE_URL}/uploads/files/${selectedFile.fileName}`,
                      fileName: selectedFile.fileName,
                      baseUrl: BASE_URL,
                      error: e.target.error
                    });
                    const errorMsg = document.createElement('p');
                    errorMsg.textContent = 'Video indisponibil. Eroare: ' + (e.target.error?.message || 'necunoscută');
                    errorMsg.style.padding = '20px';
                    errorMsg.style.color = '#dc3545';
                    e.target.parentNode.replaceChild(errorMsg, e.target);
                  }}
                >
                  Browser-ul tău nu suportă tag-ul video.
                </video>
              )}
            </div>

            {/* Panou informații și acțiuni - fără dropdown */}
            <div className="modal-info-panel">
              <div className="modal-info-content">
                <div className="modal-info-row">
                  <span className="info-label">Fișier:</span>
                  <span className="info-value" title={selectedFile.originalName}>
                    {selectedFile.originalName}
                  </span>
                </div>
                <div className="modal-info-row">
                  <span className="info-label">Încărcat de:</span>
                  <span className="info-value">{selectedFile.guestId?.name || 'Necunoscut'}</span>
                </div>
                <div className="modal-info-row">
                  <span className="info-label">Masă:</span>
                  <span className="info-value">{selectedFile.guestId?.table || 'Necunoscută'}</span>
                </div>
                <div className="modal-info-row">
                  <span className="info-label">Data:</span>
                  <span className="info-value">{formatDate(selectedFile.uploadedAt)}</span>
                </div>
                <div className="modal-info-row">
                  <span className="info-label">Dimensiune:</span>
                  <span className="info-value">{formatFileSize(selectedFile.fileSize)}</span>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  className="btn-download"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadIndividual(selectedFile);
                  }}
                >
                  📥 Descarcă
                </button>
                <button
                  className="btn-copy-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    const fileUrl = `${BASE_URL}/uploads/files/${selectedFile.fileName}`;
                    navigator.clipboard.writeText(fileUrl).then(() => {
                      alert('Link copiat în clipboard!');
                    }).catch(() => {
                      alert('Nu s-a putut copia link-ul');
                    });
                  }}
                >
                  🔗 Copiază link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GalleryView;
