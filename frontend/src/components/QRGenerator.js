// frontend/src/components/QRGenerator.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Papa from 'papaparse';

import { getApiUrl } from '../utils/api';

function QRGenerator({ event, onUpdate }) {
  // csvFile este setat în handleFileUpload dar nu este folosit explicit
  // Păstrăm doar setCsvFile pentru a păstra comportamentul, dar nu declarăm variabila neutilizată
  const [, setCsvFile] = useState(null);
  const [guestsData, setGuestsData] = useState([]);
  const [qrType, setQrType] = useState('individual');
  const [loading, setLoading] = useState(false);
  const [guests, setGuests] = useState([]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  useEffect(() => {
    if (event?._id) {
      loadGuests();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);

  const loadGuests = async () => {
    try {
      const API_URL = getApiUrl();
      const res = await axios.get(
        `${API_URL}/admin/events/${event._id}/guests`,
        getAuthHeaders()
      );
      setGuests(res.data.guests);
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
        const data = results.data.filter(
          (row) => row.nume && row.masa
        );
        setGuestsData(data);
        setCsvFile(file);
      },
      error: (error) => {
        alert('Eroare la parsarea CSV: ' + error.message);
      },
    });
  };

  const handleGenerateQR = async () => {
    // Pentru QR Universal nu este necesar CSV-ul
    if (qrType !== 'universal' && guestsData.length === 0) {
      alert('Încarcă mai întâi un fișier CSV cu invitații!');
      return;
    }

    try {
      setLoading(true);
      const API_URL = getApiUrl();

      const res = await axios.post(
        `${API_URL}/admin/events/${event._id}/qrcodes/generate`,
        {
          guests: qrType === 'universal' ? [] : guestsData, // Pentru universal trimitem array gol
          qrType: qrType,
        },
        getAuthHeaders()
      );

      if (res.data.success) {
        if (qrType === 'universal') {
          alert(
            `✅ Succes! QR Universal generat! Invitații se vor crea automat când vor încărca materiale.`
          );
        } else {
          alert(
            `Succes! ${res.data.qrCodesCount} QR code-uri generate pentru ${res.data.guestsCount} invitați.`
          );
        }
        await loadGuests();
        onUpdate && onUpdate();
      }
    } catch (err) {
      alert(
        'Eroare la generarea QR codurilor: ' +
          (err.response?.data?.error || err.message)
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadQR = async () => {
    try {
      const API_URL = getApiUrl();
      const res = await axios.get(
        `${API_URL}/admin/events/${event._id}/qrcodes/download`,
        {
          ...getAuthHeaders(),
          responseType: 'blob',
        }
      );

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `QRCodes-${event.name}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert(
        'Eroare la descărcarea QR codurilor: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  const handleRegenerateQR = async () => {
    if (
      !window.confirm(
        'Sigur dorești să regenerezi toate QR-urile? Toate QR-urile vor fi actualizate cu URL-uri corecte.'
      )
    ) {
      return;
    }

    try {
      setLoading(true);
      const API_URL = getApiUrl();
      const res = await axios.post(
        `${API_URL}/admin/events/${event._id}/qrcodes/regenerate`,
        {},
        getAuthHeaders()
      );

      if (res.data.success) {
        alert(
          `✅ Succes! ${res.data.regenerated} QR-uri regenerate cu URL: ${res.data.baseUrl}`
        );
        onUpdate && onUpdate();
      }
    } catch (err) {
      alert(
        'Eroare la regenerarea QR-urilor: ' +
          (err.response?.data?.error || err.message)
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteGuest = async (guestId, guestName) => {
    if (
      !window.confirm(
        `Sigur dorești să ștergi invitatul "${guestName}" și QR code-ul asociat? Această acțiune nu poate fi anulată!`
      )
    ) {
      return;
    }

    try {
      const API_URL = getApiUrl();
      await axios.delete(
        `${API_URL}/admin/guests/${guestId}`,
        getAuthHeaders()
      );
      alert('Invitat și QR code șterse cu succes!');
      await loadGuests();
      onUpdate && onUpdate();
    } catch (err) {
      alert(
        'Eroare la ștergerea invitatului: ' +
          (err.response?.data?.error || err.message)
      );
    }
  };

  return (
    <div className="qr-generator">
      <div className="qr-section">
        <h2>Generare QR Coduri</h2>

        {/* Upload CSV - nu este necesar pentru QR Universal */}
        {qrType !== 'universal' && (
          <div className="qr-card">
            <h3>1. Încarcă Lista Invitați (CSV)</h3>
            <p>
              Fișierul CSV trebuie să conțină coloanele:{' '}
              <strong>nume, masa, email</strong>
            </p>

            <div className="csv-example">
              <h4>Exemplu CSV:</h4>
              <pre>
                {`nume,masa,email
Ion Popescu,Masa 1,ion@email.com
Maria Ionescu,Masa 1,maria@email.com
Andrei Vasilescu,Masa 2,andrei@email.com`}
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
        )}

        {/* Tip QR */}
        <div className="qr-card">
          <h3>{qrType === 'universal' ? '1.' : '2.'} Selectează Tipul QR</h3>

          <div className="qr-type-options">
            <label
              className={
                'qr-type-option ' +
                (qrType === 'individual' ? 'selected' : '')
              }
            >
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

            <label
              className={
                'qr-type-option ' + (qrType === 'table' ? 'selected' : '')
              }
            >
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

            <label
              className={
                'qr-type-option ' + (qrType === 'universal' ? 'selected' : '')
              }
            >
              <input
                type="radio"
                name="qrType"
                value="universal"
                checked={qrType === 'universal'}
                onChange={(e) => setQrType(e.target.value)}
              />
              <div className="option-content">
                <h4>🌐 QR Universal</h4>
                <p>Un singur QR code pentru toți invitații</p>
                <ul>
                  <li>✅ Un singur QR de distribuit</li>
                  <li>✅ NU este nevoie de CSV - invitații se creează automat</li>
                  <li>✅ Utilizatorii introduc numele la încărcare</li>
                  <li>✅ Ideal pentru evenimente mari</li>
                  <li>⚠️ Fiecare utilizator trebuie să introducă numele</li>
                </ul>
              </div>
            </label>
          </div>
        </div>

        <div className="qr-actions">
          <button
            className="btn-primary btn-large"
            onClick={handleGenerateQR}
            disabled={loading || (qrType !== 'universal' && guestsData.length === 0)}
          >
            {loading ? 'Se generează...' : '🔲 Generează QR Coduri'}
          </button>
        </div>

        {guests.length > 0 && (
          <div className="qr-card">
            <div className="card-header">
              <h3>Invitați Înregistrați ({guests.length})</h3>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  className="btn-secondary"
                  onClick={handleRegenerateQR}
                  disabled={loading}
                  title="Regenerează toate QR-urile cu URL-uri corecte"
                >
                  🔄 Regenerează QR-uri
                </button>
                <button
                  className="btn-secondary"
                  onClick={handleDownloadQR}
                >
                  📥 Descarcă QR Coduri
                </button>
              </div>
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
                    <th>Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {guests.map((guest) => (
                    <tr key={guest._id}>
                      <td>{guest.name}</td>
                      <td>{guest.table}</td>
                      <td>{guest.email || '-'}</td>
                      <td>
                        <span
                          className={
                            'badge badge-' + guest.qrType
                          }
                        >
                          {guest.qrType === 'individual'
                            ? '👤 Individual'
                            : guest.qrType === 'universal'
                            ? '🌐 Universal'
                            : '🪑 Masă'}
                        </span>
                      </td>
                      <td>
                        {guest.uploadedPhotos} / {event.maxPhotos}
                      </td>
                      <td>
                        {guest.uploadedVideos} / {event.maxVideos}
                      </td>
                      <td>
                        <button
                          className="btn-danger-small"
                          onClick={() => handleDeleteGuest(guest._id, guest.name)}
                          title="Șterge invitat și QR code"
                        >
                          🗑️ Șterge
                        </button>
                      </td>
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
