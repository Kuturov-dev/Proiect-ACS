// frontend/src/components/GuestUpload.js
import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import ParticlesBackground from './ParticlesBackground';

import { getApiUrl } from '../utils/api';

function GuestUpload() {
  const { qrCode } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [guestInfo, setGuestInfo] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestTable, setGuestTable] = useState('');

  // Obține API URL dinamic (pentru acces din rețea locală)
  const getAPIUrl = useCallback(() => {
    return getApiUrl();
  }, []);

  const verifyQRCode = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Obține API URL dinamic (detectează automat IP-ul local)
      const API_URL = getAPIUrl();
      
      // Log pentru debugging
      console.log('[GuestUpload] Verificare QR Code:', qrCode);
      console.log('[GuestUpload] Current hostname:', window.location.hostname);
      console.log('[GuestUpload] API URL (dinamic):', API_URL);
      
      // Timeout pentru request-uri lente
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 secunde timeout
      
      console.log('[GuestUpload] Trimitere cerere către:', `${API_URL}/guest/verify/${qrCode}`);
      const response = await axios.get(`${API_URL}/guest/verify/${qrCode}`, {
        signal: controller.signal,
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
        }
      });
      
      clearTimeout(timeoutId);
      
      if (response.data.success) {
        setGuestInfo(response.data);
        setError(null);
        // Dacă QR-ul este universal, resetează numele
        if (response.data.requiresName) {
          setGuestName('');
          setGuestTable('');
        }
      } else {
        setError(response.data.error || 'QR code invalid');
      }
    } catch (err) {
      console.error('QR Code verification error:', err);
      console.error('Error details:', {
        message: err.message,
        code: err.code,
        response: err.response?.data,
        request: err.request,
        config: err.config?.url
      });
      
      let errorMessage = 'Eroare la conectare';
      
      if (err.name === 'AbortError' || err.code === 'ECONNABORTED') {
        errorMessage = 'Timeout: Serverul nu răspunde. Verifică conexiunea la internet.';
      } else if (err.code === 'ERR_NETWORK' || err.code === 'ECONNREFUSED') {
        const API_URL = getAPIUrl();
        errorMessage = `Nu s-a putut conecta la server.\n\nURL încercat: ${API_URL}\n\nVerifică:\n- Dacă backend-ul rulează\n- Dacă URL-ul este corect\n- Dacă ai conexiune la internet\n- Dacă frontend-ul și backend-ul rulează pe aceeași rețea`;
      } else if (err.response) {
        errorMessage = err.response?.data?.error || `Eroare server: ${err.response.status}`;
      } else if (err.request) {
        const API_URL = getAPIUrl();
        errorMessage = `Nu s-a putut conecta la server.\n\nURL: ${API_URL}\n\nVerifică conexiunea la internet.`;
      } else {
        errorMessage = 'Eroare neașteptată: ' + err.message;
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [qrCode, getAPIUrl]);

  useEffect(() => {
    verifyQRCode();
  }, [verifyQRCode]);

  const handleFileSelect = (e) => {
    try {
      const files = Array.from(e.target.files || []);
      if (!files || files.length === 0) {
        return;
      }
      
      // Verifică dimensiunea individuală a fiecărui fișier (max 100MB per fișier)
      const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
      const largeFiles = files.filter(file => file.size > MAX_FILE_SIZE);
      
      if (largeFiles.length > 0) {
        const largeFileNames = largeFiles.map(f => f.name).join(', ');
        const largeFileSizeMB = (largeFiles[0].size / (1024 * 1024)).toFixed(2);
        alert(`Unele fișiere sunt prea mari (max 100MB per fișier):\n${largeFileNames}\n\nDimensiune: ${largeFileSizeMB}MB`);
        // Păstrează doar fișierele valide
        const validFiles = files.filter(file => file.size <= MAX_FILE_SIZE);
        if (validFiles.length > 0) {
          setSelectedFiles(validFiles);
        }
        e.target.value = '';
        return;
      }
      
      // Adaugă fișierele noi la selecția existentă (nu înlocuiește)
      setSelectedFiles(prevFiles => {
        // Creează un Set pentru a evita duplicatele (bazat pe nume și dimensiune)
        const existingFilesMap = new Map();
        prevFiles.forEach(file => {
          const key = `${file.name}-${file.size}`;
          existingFilesMap.set(key, file);
        });
        
        // Adaugă fișierele noi (dacă nu sunt deja în selecție)
        files.forEach(file => {
          const key = `${file.name}-${file.size}`;
          if (!existingFilesMap.has(key)) {
            existingFilesMap.set(key, file);
          }
        });
        
        return Array.from(existingFilesMap.values());
      });
      setUploadSuccess(false);
      
      // Resetează input-ul pentru a permite selectarea acelorași fișiere din nou
      // IMPORTANT: Resetăm după setState pentru a evita probleme de sincronizare
      setTimeout(() => {
        if (e && e.target) {
          e.target.value = '';
        }
      }, 0);
    } catch (err) {
      console.error('Error in handleFileSelect:', err);
      alert('Eroare la selectarea fișierelor. Te rog încearcă din nou.');
    }
  };

  const handleRemoveFile = (index) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
  };

  const handleClearFiles = () => {
    setSelectedFiles([]);
    setUploadSuccess(false);
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) {
      alert('Selectează cel puțin un fișier!');
      return;
    }

    // Dacă QR-ul este universal, verifică că numele este introdus
    if (guestInfo?.requiresName) {
      if (!guestName || !guestName.trim()) {
        alert('Te rog introdu numele și prenumele pentru a putea încărca fișierele!');
        return;
      }
    }

    // Verifică tipurile de fișiere
    const photos = selectedFiles.filter(f => f.type.startsWith('image/'));
    const videos = selectedFiles.filter(f => f.type.startsWith('video/'));

    if (photos.length > guestInfo.limits.remainingPhotos) {
      alert(`Poți încărca doar ${guestInfo.limits.remainingPhotos} poze. Ai selectat ${photos.length}.`);
      return;
    }

    if (videos.length > guestInfo.limits.remainingVideos) {
      alert(`Poți încărca doar ${guestInfo.limits.remainingVideos} videoclipuri. Ai selectat ${videos.length}.`);
      return;
    }

    // Verifică dimensiunea totală a fișierelor (max 500MB total pentru toate fișierele)
    const MAX_TOTAL_SIZE = 500 * 1024 * 1024; // 500MB
    const totalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);
    
    if (totalSize > MAX_TOTAL_SIZE) {
      const totalSizeMB = (totalSize / (1024 * 1024)).toFixed(2);
      alert(`Dimensiunea totală a fișierelor este prea mare: ${totalSizeMB}MB. Maxim permis: 500MB. Te rog selectează mai puține fișiere sau reduce dimensiunea lor.`);
      return;
    }

    // Verifică dimensiunea individuală a fiecărui fișier (max 100MB per fișier)
    const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
    const largeFiles = selectedFiles.filter(file => file.size > MAX_FILE_SIZE);
    
    if (largeFiles.length > 0) {
      const largeFileNames = largeFiles.map(f => f.name).join(', ');
      const largeFileSizeMB = (largeFiles[0].size / (1024 * 1024)).toFixed(2);
      alert(`Unele fișiere sunt prea mari (max 100MB per fișier):\n${largeFileNames}\n\nDimensiune: ${largeFileSizeMB}MB`);
      return;
    }

    try {
      setUploading(true);
      setUploadProgress(0);

      const formData = new FormData();
      formData.append('qrCode', qrCode);
      
      // Dacă QR-ul este universal, adaugă numele și masa
      if (guestInfo?.requiresName) {
        formData.append('guestName', guestName.trim());
        if (guestTable && guestTable.trim()) {
          formData.append('guestTable', guestTable.trim());
        }
      }
      
      selectedFiles.forEach(file => {
        formData.append('files', file);
      });

      // Obține API URL dinamic
      const API_URL = getAPIUrl();
      console.log('[GuestUpload] Upload la:', `${API_URL}/upload`);

      const response = await axios.post(`${API_URL}/upload`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        timeout: 600000, // 10 minute pentru upload-uri mari/multiple
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(progress);
          }
        }
      });

      if (response.data.success) {
        setUploadSuccess(true);
        setUploadMessage(response.data.message);
        setSelectedFiles([]);
        
        // Reîmprospătează informațiile invitatului
        await verifyQRCode();
        
        // Reset după 3 secunde
        setTimeout(() => {
          setUploadSuccess(false);
        }, 3000);
      }
    } catch (err) {
      console.error('Upload error:', err);
      
      let errorMessage = 'Eroare la încărcare';
      
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        errorMessage = 'Timeout: Upload-ul a durat prea mult. Te rog încearcă cu mai puține fișiere sau verifică conexiunea la internet.';
      } else if (err.code === 'ERR_NETWORK' || err.code === 'ECONNREFUSED') {
        const API_URL = getAPIUrl();
        errorMessage = `Nu s-a putut conecta la server.\n\nURL: ${API_URL}\n\nVerifică conexiunea la internet.`;
      } else if (err.response) {
        errorMessage = err.response?.data?.error || `Eroare server: ${err.response.status}`;
        const invalidFiles = err.response?.data?.invalidFiles;
        
        if (invalidFiles && invalidFiles.length > 0) {
          let message = errorMessage + '\n\n';
          invalidFiles.forEach((file, index) => {
            message += `${index + 1}. ${file.name}\n`;
            if (file.reason) {
              message += `   ${file.reason}\n`;
            }
          });
          errorMessage = message;
        }
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      alert(errorMessage);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  if (loading) {
    return (
      <div className="guest-upload" style={{ 
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}>
        <div className="loading">
          <div className="spinner"></div>
          <p>Se încarcă...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="guest-upload" style={{ 
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}>
        <div className="upload-container" style={{ maxWidth: '500px' }}>
          <div className="error-card">
            <h2>Eroare de Conectare</h2>
            <p style={{ 
              whiteSpace: 'pre-line',
              textAlign: 'left',
              marginBottom: '20px',
              fontSize: '14px',
              lineHeight: '1.6'
            }}>{error}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button 
                className="btn-primary" 
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  verifyQRCode();
                }}
              >
                Reîncearcă
              </button>
              <button 
                className="btn-secondary" 
                onClick={() => window.location.reload()}
              >
                Reîmprospătează Pagina
              </button>
            </div>
            <div style={{ 
              marginTop: '24px', 
              padding: '16px', 
              background: '#f5f5f5', 
              borderRadius: '8px',
              fontSize: '12px',
              color: '#666'
            }}>
              <strong>Debug Info:</strong><br/>
              API URL: {getAPIUrl()}<br/>
              Current URL: {window.location.href}
            </div>
          </div>
        </div>
      </div>
    );
  }
  
  if (!guestInfo && !loading) {
    return (
      <div className="guest-upload" style={{ 
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}>
        <div className="loading">
          <div className="spinner"></div>
          <p>Se încarcă informațiile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="guest-upload" style={{ 
      minHeight: '100vh'
    }}>
      <ParticlesBackground />
      <div className="auth-overlay"></div>
      <div className="upload-container">
        {/* Header cu gradient și animație */}
        <div className="upload-header">
          <div className="header-decoration">
            <svg className="header-wave" viewBox="0 0 1200 120" preserveAspectRatio="none">
              <path d="M0,60 Q300,20 600,60 T1200,60 L1200,120 L0,120 Z" fill="url(#gradient1)"/>
              <defs>
                <linearGradient id="gradient1" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0057ff" stopOpacity="0.1"/>
                  <stop offset="100%" stopColor="#0057ff" stopOpacity="0.05"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="header-content">
            <div className="event-icon">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="32" r="30" fill="#0057ff" opacity="0.1"/>
                <path d="M32 20L36 28L44 30L38 36L39 44L32 40L25 44L26 36L20 30L28 28Z" fill="#0057ff"/>
              </svg>
            </div>
            <h1>{guestInfo.event.name}</h1>
            {!guestInfo.requiresName && (
              <div className="guest-info">
                <div className="guest-badge">
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                    <circle cx="10" cy="10" r="9" stroke="#0057ff" strokeWidth="2"/>
                    <path d="M10 6V10L13 13" stroke="#0057ff" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <span><strong>Bună, {guestInfo.guest.name}!</strong></span>
                </div>
                <div className="table-badge">
                  <span className="table-icon">🪑</span>
                  <span>Masa: {guestInfo.guest.table}</span>
                </div>
              </div>
            )}
            {guestInfo.requiresName && (
              <div className="guest-info">
                <div className="guest-badge" style={{ background: '#fff3cd', color: '#856404' }}>
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                    <path d="M10 2L2 7L10 12L18 7L10 2Z" fill="#856404"/>
                    <path d="M2 12L10 17L18 12M2 17L10 22L18 17" stroke="#856404" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  <span><strong>QR Universal - Introdu numele și prenumele</strong></span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Statistici cu animație */}
        <div className="upload-stats">
          <div className="stat-card stat-card-photo">
            <div className="stat-icon-wrapper">
              <svg className="stat-icon-svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
                <rect x="8" y="12" width="32" height="24" rx="4" fill="#0057ff" opacity="0.1"/>
                <circle cx="20" cy="20" r="4" fill="#0057ff"/>
                <path d="M32 28L28 24L24 28L20 24L16 28V32H32V28Z" fill="#0057ff"/>
              </svg>
            </div>
            <div className="stat-info">
              <span className="stat-value">{guestInfo.limits.remainingPhotos}</span>
              <span className="stat-label">Poze rămase</span>
              <span className="stat-total">din {guestInfo.limits.maxPhotos}</span>
            </div>
          </div>
          <div className="stat-card stat-card-video">
            <div className="stat-icon-wrapper">
              <svg className="stat-icon-svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
                <rect x="12" y="14" width="24" height="20" rx="4" fill="#10b981" opacity="0.1"/>
                <path d="M20 22L28 26L20 30V22Z" fill="#10b981"/>
              </svg>
            </div>
            <div className="stat-info">
              <span className="stat-value">{guestInfo.limits.remainingVideos}</span>
              <span className="stat-label">Video rămase</span>
              <span className="stat-total">din {guestInfo.limits.maxVideos}</span>
            </div>
          </div>
        </div>

        {/* Mesaj de succes */}
        {uploadSuccess && (
          <div className="success-message">
            <span>✅</span>
            <p>{uploadMessage}</p>
          </div>
        )}

        {/* Upload Section cu design modern */}
        <div className="upload-section">
          <div className="upload-section-header">
            <h2>Încarcă amintirile tale</h2>
            <p>Selectează pozele și videoclipurile făcute la eveniment</p>
          </div>

          {/* Câmpuri pentru nume și prenume dacă QR-ul este universal */}
          {guestInfo?.requiresName && (
            <div style={{ 
              marginBottom: '24px', 
              padding: '20px', 
              background: '#f8f9fa', 
              borderRadius: '12px',
              border: '2px solid #0057ff'
            }}>
              <h3 style={{ marginBottom: '16px', color: '#0057ff' }}>
                ⚠️ Informații necesare
              </h3>
              <p style={{ marginBottom: '16px', color: '#666' }}>
                Pentru a încărca fișierele, te rugăm să introduci numele și prenumele:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label htmlFor="guestName" style={{ display: 'block', marginBottom: '6px', fontWeight: '500' }}>
                    Nume și Prenume <span style={{ color: '#dc3545' }}>*</span>
                  </label>
                  <input
                    type="text"
                    id="guestName"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Ex: Ion Popescu"
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '8px',
                      border: '1px solid #ddd',
                      fontSize: '16px'
                    }}
                    disabled={uploading}
                  />
                </div>
                <div>
                  <label htmlFor="guestTable" style={{ display: 'block', marginBottom: '6px', fontWeight: '500' }}>
                    Masă (opțional)
                  </label>
                  <input
                    type="text"
                    id="guestTable"
                    value={guestTable}
                    onChange={(e) => setGuestTable(e.target.value)}
                    placeholder="Ex: Masa 1"
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '8px',
                      border: '1px solid #ddd',
                      fontSize: '16px'
                    }}
                    disabled={uploading}
                  />
                </div>
              </div>
            </div>
          )}
          
          <div className="file-input-wrapper">
            <input
              type="file"
              id="fileInput"
              multiple
              accept="image/*,video/*"
              onChange={handleFileSelect}
              disabled={uploading}
            />
            <label htmlFor="fileInput" className="file-input-label">
              <div className="file-input-icon">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <rect x="8" y="8" width="32" height="32" rx="8" fill="#0057ff" opacity="0.1"/>
                  <path d="M24 16V32M16 24H32" stroke="#0057ff" strokeWidth="3" strokeLinecap="round"/>
                </svg>
              </div>
              <div className="file-input-text">
                <span className="file-input-title">Apasă pentru a selecta fișiere</span>
                <span className="file-input-subtitle">sau trage-le aici</span>
              </div>
            </label>
          </div>

          {/* Lista fișiere selectate */}
          {selectedFiles.length > 0 && (
            <div className="selected-files">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3>Fișiere selectate ({selectedFiles.length}):</h3>
                <button
                  type="button"
                  onClick={handleClearFiles}
                  className="btn-clear-files"
                  style={{
                    background: 'transparent',
                    border: '1px solid #dc3545',
                    color: '#dc3545',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500'
                  }}
                >
                  🗑️ Șterge toate
                </button>
              </div>
              <ul>
                {selectedFiles.map((file, index) => (
                  <li key={index}>
                    <span className="file-type">
                      {file.type.startsWith('image/') ? '📷' : '🎥'}
                    </span>
                    <span className="file-name" title={file.name}>{file.name}</span>
                    <span className="file-size">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(index)}
                      className="btn-remove-file"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#dc3545',
                        cursor: 'pointer',
                        padding: '4px 8px',
                        fontSize: '16px'
                      }}
                      title="Șterge acest fișier"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              <p style={{ marginTop: '12px', fontSize: '13px', color: '#666' }}>
                💡 Poți selecta mai multe fișiere apăsând din nou pe zona de selectare - fișierele vor fi adăugate la selecție
              </p>
            </div>
          )}

          {/* Buton Upload */}
          {selectedFiles.length > 0 && (
            <button
              className="btn-upload"
              onClick={handleUpload}
              disabled={uploading}
            >
              {uploading ? (
                <>
                  <div className="btn-spinner"></div>
                  Se încarcă... {uploadProgress}%
                </>
              ) : (
                'Încarcă fișierele'
              )}
            </button>
          )}

          {/* Progress Bar */}
          {uploading && (
            <div className="progress-bar">
              <div 
                className="progress-fill" 
                style={{ width: `${uploadProgress}%` }}
              ></div>
            </div>
          )}
        </div>

        {/* Informații despre limită */}
        <div className="upload-info">
          <p>
            💡 <strong>Informații utile:</strong>
          </p>
          <ul>
            <li>Poți încărca până la {guestInfo.limits.maxPhotos} poze și {guestInfo.limits.maxVideos} videoclipuri</li>
            <li>Dimensiunea maximă per fișier: 50 MB</li>
            <li>Formate acceptate: JPG, PNG, GIF, WebP, MP4, MOV, AVI</li>
            <li>⚠️ <strong>IMPORTANT:</strong> Doar pozele și videoclipurile făcute în timpul evenimentului pot fi încărcate!</li>
            <li>Data fișierului este verificată automat din metadatele pozei/videoclipului</li>
          </ul>
        </div>

        {/* Footer */}
        <div className="upload-footer">
          <p>Mulțumim că ne ajuți să păstrăm amintirile</p>
        </div>
      </div>
    </div>
  );
}

export default GuestUpload;