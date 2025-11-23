// frontend/src/components/GuestUpload.js
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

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

  useEffect(() => {
    verifyQRCode();
  }, [qrCode]);

  const verifyQRCode = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/guest/verify/${qrCode}`);
      
      if (response.data.success) {
        setGuestInfo(response.data);
        setError(null);
      } else {
        setError(response.data.error || 'QR code invalid');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Eroare la verificarea QR code-ului');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    setSelectedFiles(files);
    setUploadSuccess(false);
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) {
      alert('Selectează cel puțin un fișier!');
      return;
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

    try {
      setUploading(true);
      setUploadProgress(0);

      const formData = new FormData();
      formData.append('qrCode', qrCode);
      
      selectedFiles.forEach(file => {
        formData.append('files', file);
      });

      const response = await axios.post(`${API_URL}/upload`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(progress);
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
      alert(err.response?.data?.error || 'Eroare la încărcare');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  if (loading) {
    return (
      <div className="guest-upload">
        <div className="loading">
          <div className="spinner"></div>
          <p>Se încarcă...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="guest-upload">
        <div className="error-card">
          <h2>❌ Eroare</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="guest-upload">
      <div className="upload-container">
        {/* Header */}
        <div className="upload-header">
          <h1>📸 {guestInfo.event.name}</h1>
          <div className="guest-info">
            <p><strong>Bună, {guestInfo.guest.name}!</strong></p>
            <p>Masa: {guestInfo.guest.table}</p>
          </div>
        </div>

        {/* Statistici */}
        <div className="upload-stats">
          <div className="stat-card">
            <span className="stat-icon">📷</span>
            <div className="stat-info">
              <span className="stat-value">{guestInfo.limits.remainingPhotos}</span>
              <span className="stat-label">Poze disponibile</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">🎥</span>
            <div className="stat-info">
              <span className="stat-value">{guestInfo.limits.remainingVideos}</span>
              <span className="stat-label">Video-uri disponibile</span>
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

        {/* Upload Section */}
        <div className="upload-section">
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
              <span className="file-icon">📁</span>
              <span>Alege Fișiere</span>
            </label>
          </div>

          {/* Lista fișiere selectate */}
          {selectedFiles.length > 0 && (
            <div className="selected-files">
              <h3>Fișiere selectate ({selectedFiles.length}):</h3>
              <ul>
                {selectedFiles.map((file, index) => (
                  <li key={index}>
                    <span className="file-type">
                      {file.type.startsWith('image/') ? '📷' : '🎥'}
                    </span>
                    <span className="file-name">{file.name}</span>
                    <span className="file-size">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </li>
                ))}
              </ul>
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
                  Încărcare... {uploadProgress}%
                </>
              ) : (
                <>
                  <span>📤</span>
                  Încarcă Fișierele
                </>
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
            <li>Încărcările sunt permise doar în timpul evenimentului</li>
          </ul>
        </div>

        {/* Footer */}
        <div className="upload-footer">
          <p>Mulțumim că ne ajuți să păstrăm amintirile! 💝</p>
        </div>
      </div>
    </div>
  );
}

export default GuestUpload;