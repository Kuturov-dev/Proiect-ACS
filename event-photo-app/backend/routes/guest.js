// backend/routes/guest.js
const express = require('express');
const router = express.Router();
const Guest = require('../models/Guest');
const Event = require('../models/Event');
const Upload = require('../models/Upload');

// Verifică QR code și returnează informații despre invitat
router.get('/verify/:qrCode', async (req, res) => {
  try {
    const { qrCode } = req.params;
    
    const guest = await Guest.findOne({ qrCode }).populate('eventId');
    
    if (!guest) {
      return res.status(404).json({ 
        success: false,
        error: 'QR code invalid' 
      });
    }
    
    const event = guest.eventId;
    await event.updateStatus();
    
    // Verifică dacă evenimentul este activ
    if (event.status !== 'active') {
      return res.json({
        success: false,
        error: 'Evenimentul nu este activ momentan',
        eventStatus: event.status,
        eventStart: event.startDate,
        eventEnd: event.endDate
      });
    }
    
    // Calculează câte fișiere mai poate încărca
    const remainingPhotos = event.maxPhotos - guest.uploadedPhotos;
    const remainingVideos = event.maxVideos - guest.uploadedVideos;
    
    res.json({
      success: true,
      guest: {
        id: guest._id,
        name: guest.name,
        table: guest.table,
        qrType: guest.qrType
      },
      event: {
        id: event._id,
        name: event.name,
        startDate: event.startDate,
        endDate: event.endDate
      },
      limits: {
        maxPhotos: event.maxPhotos,
        maxVideos: event.maxVideos,
        uploadedPhotos: guest.uploadedPhotos,
        uploadedVideos: guest.uploadedVideos,
        remainingPhotos: Math.max(0, remainingPhotos),
        remainingVideos: Math.max(0, remainingVideos)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obține statistici pentru un invitat
router.get('/:qrCode/stats', async (req, res) => {
  try {
    const guest = await Guest.findOne({ qrCode: req.params.qrCode });
    
    if (!guest) {
      return res.status(404).json({ error: 'Guest not found' });
    }
    
    const uploads = await Upload.find({ guestId: guest._id })
      .sort({ uploadedAt: -1 });
    
    res.json({
      uploadedPhotos: guest.uploadedPhotos,
      uploadedVideos: guest.uploadedVideos,
      recentUploads: uploads.slice(0, 10)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
