// frontend/src/components/EventSettings.js
import React, { useState } from 'react';

function EventSettings({ onSave, onCancel, event = null }) {
  const [formData, setFormData] = useState({
    name: event?.name || '',
    startDate: event?.startDate
      ? new Date(event.startDate).toISOString().slice(0, 16)
      : '',
    endDate: event?.endDate
      ? new Date(event.endDate).toISOString().slice(0, 16)
      : '',
    maxPhotos: event?.maxPhotos || 10,
    maxVideos: event?.maxVideos || 3,
  });

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validare: start < end
    if (new Date(formData.startDate) >= new Date(formData.endDate)) {
      alert('Data de început trebuie să fie înainte de data de sfârșit!');
      return;
    }

    onSave(formData);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        name === 'maxPhotos' || name === 'maxVideos'
          ? Number(value)
          : value,
    }));
  };

  return (
    <div className="event-settings">
      <div className="settings-card">
        <h2>{event ? 'Editează Eveniment' : 'Eveniment Nou'}</h2>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="name">Nume Eveniment *</label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              placeholder="ex: Nunta Andreea & Mihai"
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Data și Ora Început *</label>
              <input
                type="datetime-local"
                id="startDate"
                name="startDate"
                value={formData.startDate}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="endDate">Data și Ora Sfârșit *</label>
              <input
                type="datetime-local"
                id="endDate"
                name="endDate"
                value={formData.endDate}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="maxPhotos">Max. poze / invitat</label>
              <input
                type="number"
                id="maxPhotos"
                name="maxPhotos"
                min="0"
                value={formData.maxPhotos}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="maxVideos">Max. video / invitat</label>
              <input
                type="number"
                id="maxVideos"
                name="maxVideos"
                min="0"
                value={formData.maxVideos}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onCancel}
            >
              Anulează
            </button>
            <button type="submit" className="btn-primary">
              Salvează Evenimentul
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default EventSettings;
