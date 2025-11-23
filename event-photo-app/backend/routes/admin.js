// backend/routes/admin.js
const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const Guest = require('../models/Guest');
const Upload = require('../models/Upload');
const { authenticateAdmin } = require('../middleware/auth');
const { generateQRCodes, generateQRZip } = require('../utils/qrcode');
const { parseCSV } = require('../utils/csvParser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const archiver = require('archiver');

// Configurare multer pentru CSV
const csvStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/temp');
  },
  filename: (req, file, cb) => {
    cb(null, `guests-${Date.now()}.csv`);
  }
});

const csvUpload = multer({ 
  storage: csvStorage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// Creează directorul temp dacă nu există
const tempDir = path.join(__dirname, '../uploads/temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

// Login Admin
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (username === process.env.ADMIN_USERNAME && 
        password === process.env.ADMIN_PASSWORD) {
      
      // Generează token simplu (în producție, folosește JWT)
      const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');
      
      res.json({
        success: true,
        token,
        message: 'Login successful'
      });
    } else {
      res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Creează eveniment nou
router.post('/events', authenticateAdmin, async (req, res) => {
  try {
    const { name, startDate, endDate, maxPhotos, maxVideos } = req.body;
    
    const event = new Event({
      name,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      maxPhotos: maxPhotos || 10,
      maxVideos: maxVideos || 3
    });
    
    await event.save();
    await event.updateStatus();
    
    res.json({
      success: true,
      event
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obține toate evenimentele
router.get('/events', authenticateAdmin, async (req, res) => {
  try {
    const events = await Event.find().sort({ createdAt: -1 });
    
    // Actualizează statusul fiecărui eveniment
    for (let event of events) {
      await event.updateStatus();
    }
    
    res.json({ events });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obține un eveniment specific cu statistici
router.get('/events/:id', authenticateAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    await event.updateStatus();
    
    const guestsCount = await Guest.countDocuments({ eventId: event._id });
    const uploadsCount = await Upload.countDocuments({ eventId: event._id });
    const photosCount = await Upload.countDocuments({ 
      eventId: event._id, 
      fileType: 'photo' 
    });
    const videosCount = await Upload.countDocuments({ 
      eventId: event._id, 
      fileType: 'video' 
    });
    
    res.json({
      event,
      statistics: {
        guests: guestsCount,
        totalUploads: uploadsCount,
        photos: photosCount,
        videos: videosCount
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Actualizează eveniment
router.put('/events/:id', authenticateAdmin, async (req, res) => {
  try {
    const { name, startDate, endDate, maxPhotos, maxVideos } = req.body;
    
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      {
        name,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        maxPhotos,
        maxVideos
      },
      { new: true }
    );
    
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    await event.updateStatus();
    
    res.json({
      success: true,
      event
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Încarcă lista de invitați din CSV
router.post('/events/:id/guests/upload', authenticateAdmin, csvUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const eventId = req.params.id;
    const event = await Event.findById(eventId);
    
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    // Parsează CSV
    const guests = await parseCSV(req.file.path);
    
    // Șterge fișierul temporar
    fs.unlinkSync(req.file.path);
    
    res.json({
      success: true,
      count: guests.length,
      guests: guests.slice(0, 5), // Returnează primii 5 pentru preview
      message: `${guests.length} invitați pregătiți pentru import`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generează QR codes
router.post('/events/:id/qrcodes/generate', authenticateAdmin, async (req, res) => {
  try {
    const { guests, qrType } = req.body; // qrType: 'individual' sau 'table'
    const eventId = req.params.id;
    
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    // Generează QR codes și salvează invitații
    const result = await generateQRCodes(eventId, guests, qrType);
    
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Descarcă QR codes ca ZIP
router.get('/events/:id/qrcodes/download', authenticateAdmin, async (req, res) => {
  try {
    const eventId = req.params.id;
    const event = await Event.findById(eventId);
    
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    const zipPath = await generateQRZip(eventId, event.name);
    
    res.download(zipPath, `QRCodes-${event.name}.zip`, (err) => {
      if (err) {
        console.error('Download error:', err);
      }
      // Șterge ZIP-ul după descărcare
      fs.unlinkSync(zipPath);
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obține toți invitații unui eveniment
router.get('/events/:id/guests', authenticateAdmin, async (req, res) => {
  try {
    const guests = await Guest.find({ eventId: req.params.id })
      .sort({ table: 1, name: 1 });
    
    res.json({ guests });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obține toate încărcările unui eveniment
router.get('/events/:id/uploads', authenticateAdmin, async (req, res) => {
  try {
    const uploads = await Upload.find({ eventId: req.params.id })
      .populate('guestId', 'name table')
      .sort({ uploadedAt: -1 });
    
    res.json({ uploads });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Descarcă toate fișierele unui eveniment ca ZIP
router.get('/events/:id/uploads/download', authenticateAdmin, async (req, res) => {
  try {
    const eventId = req.params.id;
    const event = await Event.findById(eventId);
    
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    
    const uploads = await Upload.find({ eventId });
    
    if (uploads.length === 0) {
      return res.status(404).json({ error: 'No files to download' });
    }
    
    const zipFileName = `${event.name}-Files-${Date.now()}.zip`;
    const zipPath = path.join(__dirname, '../uploads/temp', zipFileName);
    
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    
    output.on('close', () => {
      res.download(zipPath, zipFileName, (err) => {
        if (err) {
          console.error('Download error:', err);
        }
        fs.unlinkSync(zipPath);
      });
    });
    
    archive.on('error', (err) => {
      throw err;
    });
    
    archive.pipe(output);
    
    // Adaugă fiecare fișier în ZIP
    for (let upload of uploads) {
      const filePath = path.join(__dirname, '..', upload.filePath);
      if (fs.existsSync(filePath)) {
        archive.file(filePath, { name: upload.originalName });
      }
    }
    
    await archive.finalize();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Șterge un eveniment
router.delete('/events/:id', authenticateAdmin, async (req, res) => {
  try {
    const eventId = req.params.id;
    
    // Șterge toate fișierele asociate
    const uploads = await Upload.find({ eventId });
    for (let upload of uploads) {
      const filePath = path.join(__dirname, '..', upload.filePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    // Șterge din baza de date
    await Upload.deleteMany({ eventId });
    await Guest.deleteMany({ eventId });
    await Event.findByIdAndDelete(eventId);
    
    res.json({
      success: true,
      message: 'Event deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;