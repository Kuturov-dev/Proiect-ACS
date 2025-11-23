
import React, { useState } from 'react';
import axios from 'axios';
import Papa from 'papaparse';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

function QRGenerator({ event, onUpdate }) {
  const [csvFile, setCsvFile] = useState(null);
  const [guestsData, setGuestsData] = useState([]);
  const [qrType, setQrType] = useState('individual');
  const [loading, setLoading] = useState(false);
  const [guests, setGuests] = useState([]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };
  };

  React.useEffect(() => {
    loadGuests();
  }, [event]);

  const loadGuests = async () => {
    try {
      const response = await axios.get(`${API_URL}/admin/events/${event._id}/guests`, getAuthHeaders());
      setGuests(response.data.guests);
    } catch (err) {
      console.error('Eroare la încărcarea invitaților:', err);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      complete: (results) => {
        const data = results.data.filter(row => row.nume && row.masa);
        setGuestsData(data);
        setCsvFile(file);
      },
      error: (error) => {
        alert('Eroare la parsarea CSV: ' + error.message);
      }
    });
  };

  const handleGenerateQR = async () => {
    if (guestsData.length === 0) {
      alert('Încarcă mai întâi un fișier CSV cu invitații!');
      return;
    }

    try {
      setLoading(true);
      
      const response = await axios.post(
        `${API_URL}/admin/events/${event._id}/qrcodes/generate`,
        {
          guests: guestsData,
          qrType: qrType
        },
        getAuthHeaders()
      );

      if (response.data.success) {
        alert(`Succes! ${response.data.qrCodesCount} QR code-uri generate pentru ${response.data.guestsCount} invitați.`);
        await loadGuests();
        onUpdate();
      }
    } catch (err) {
      alert('Eroare la generarea QR codurilor: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadQR = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/events/${event._id}/qrcodes/download`,
        {
          ...getAuthHeaders(),
          responseType: 'blob'
        }
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `QRCodes-${event.name}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Eroare la descărcarea QR codurilor: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div className="qr-generator">
      <div className="qr-section">
        <h2>Generare QR Coduri</h2>

        {/* Upload CSV */}
        <div className="qr-card">
          <h3>1. Încarcă Lista Invitați (CSV)</h3>
          <p>Fișierul CSV trebuie să conțină coloanele: <strong>nume, masa, email</strong></p>
          
          <div className="csv-example">
            <h4>Exemplu CSV:</h4>
            <pre>
nume,masa,email
Ion Popescu,Masa 1,ion@email.com
Maria Ionescu,Masa 1,maria@email.com
Andrei Vasilescu,Masa 2,andrei@email.com
            </pre>
          </div>

          <input
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="csv-input"
          />

          {guestsData.length > 0 && (
            <div className="csv-preview">
              <p>✅ {guestsData.length} invitați încărcați</p>
              <div className="preview-list">
                {guestsData.slice(0, 5).map((guest, index) => (
                  <div key={index} className="preview-item">
                    {guest.nume} - {guest.masa}
                  </div>
                ))}
                {guestsData.length > 5 && (
                  <div className="preview-more">
                    ... și încă {guestsData.length - 5} invitați
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* QR Type Selection */}
        <div className="qr-card">
          <h3>2. Selectează Tipul QR</h3>
          
          <div className="qr-type-options">
            <label className={`qr-type-option ${qrType === 'individual' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="qrType"
                value="individual"
                checked={qrType === 'individual'}
                onChange={(e) => setQrType(e.target.value)}
              />
              <div className="option-content">
                <h4>👤 QR Individual</h4>
                <p>Un QR code pentru fiecare invitat</p>
                <ul>
                  <li>✅ Control precis per invitat</li>
                  <li>✅ Statistici individuale</li>
                  <li>⚠️ Mai multe QR-uri de distribuit</li>
                </ul>
              </div>
            </label>

            <label className={`qr-type-option ${qrType === 'table' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="qrType"
                value="table"
                checked={qrType === 'table'}
                onChange={(e) => setQrType(e.target.value)}
              />
              <div className="option-content">
                <h4>🪑 QR per Masă</h4>
                <p>Un QR code pentru fiecare masă</p>
                <ul>
                  <li>✅ Mai puține QR-uri de gestionat</li>
                  <li>✅ Ușor de plasat pe mese</li>
                  <li>⚠️ Limite împărtășite între invitați</li>
                </ul>
              </div>
            </label>
          </div>
        </div>

        {/* Generate Button */}
        <div className="qr-actions">
          <button
            className="btn-primary btn-large"
            onClick={handleGenerateQR}
            disabled={loading || guestsData.length === 0}
          >
            {loading ? 'Se generează...' : '🔲 Generează QR Coduri'}
          </button>
        </div>

        {/* Guests List */}
        {guests.length > 0 && (
          <div className="qr-card">
            <div className="card-header">
              <h3>Invitați Înregistrați ({guests.length})</h3>
              <button className="btn-secondary" onClick={handleDownloadQR}>
                📥 Descarcă QR Coduri
              </button>
            </div>

            <div className="guests-table-wrapper">
              <table className="guests-table">
                <thead>
                  <tr>
                    <th>Nume</th>
                    <th>Masă</th>
                    <th>Email</th>
                    <th>Tip QR</th>
                    <th>Poze</th>
                    <th>Video</th>
                  </tr>
                </thead>
                <tbody>
                  {guests.map(guest => (
                    <tr key={guest._id}>
                      <td>{guest.name}</td>
                      <td>{guest.table}</td>
                      <td>{guest.email || '-'}</td>
                      <td>
                        <span className={`badge badge-${guest.qrType}`}>
                          {guest.qrType === 'individual' ? '👤 Individual' : '🪑 Masă'}
                        </span>
                      </td>
                      <td>{guest.uploadedPhotos} / {event.maxPhotos}</td>
                      <td>{guest.uploadedVideos} / {event.maxVideos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default QRGenerator;


