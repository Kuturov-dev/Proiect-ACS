// backend/routes/guest.js
const express = require('express');
const router = express.Router();
const Guest = require('../models/Guest');
const Event = require('../models/Event');
const Upload = require('../models/Upload');

// Verifică QR code și returnează informații despre invitat
router.get('/verify/:qrCode', async (req, res) => {
  try {
    let { qrCode } = req.params;
    
    // Sanitizează și validează QR code pentru a preveni NoSQL injection
    // QR code-urile sunt hex strings de 32 caractere
    qrCode = String(qrCode).trim();
    if (!/^[a-f0-9]{32}$/i.test(qrCode)) {
      return res.status(400).json({ 
        success: false,
        error: 'QR code invalid format' 
      });
    }
    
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
    
    // Dacă QR-ul este universal, verifică limitele la nivel de eveniment
    // Numără toate upload-urile pentru toți guest-ii cu același qrCode și qrType='universal'
    let remainingPhotos, remainingVideos;
    let uploadedPhotos, uploadedVideos;
    
    if (guest.qrType === 'universal') {
      // Pentru QR universal, calculează totalul upload-urilor pentru toți guest-ii cu același QR
      const allUniversalGuests = await Guest.find({
        eventId: event._id,
        qrCode: guest.qrCode,
        qrType: 'universal'
      });
      
      // Calculează totalul de upload-uri pentru toți guest-ii cu QR universal
      uploadedPhotos = allUniversalGuests.reduce((sum, g) => sum + (g.uploadedPhotos || 0), 0);
      uploadedVideos = allUniversalGuests.reduce((sum, g) => sum + (g.uploadedVideos || 0), 0);
      
      // Calculează cât mai poate fi încărcat la nivel de eveniment
      remainingPhotos = Math.max(0, event.maxPhotos - uploadedPhotos);
      remainingVideos = Math.max(0, event.maxVideos - uploadedVideos);
    } else {
      // Pentru QR-uri individuale sau de masă, folosim limitele guest-ului
      uploadedPhotos = guest.uploadedPhotos || 0;
      uploadedVideos = guest.uploadedVideos || 0;
      remainingPhotos = Math.max(0, event.maxPhotos - uploadedPhotos);
      remainingVideos = Math.max(0, event.maxVideos - uploadedVideos);
    }
    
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
        uploadedPhotos: uploadedPhotos,
        uploadedVideos: uploadedVideos,
        remainingPhotos: Math.max(0, remainingPhotos),
        remainingVideos: Math.max(0, remainingVideos)
      },
      requiresName: guest.qrType === 'universal'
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
