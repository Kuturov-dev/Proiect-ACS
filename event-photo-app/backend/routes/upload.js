// ==========================================

// backend/routes/upload.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Guest = require('../models/Guest');
const Event = require('../models/Event');
const Upload = require('../models/Upload');
const rateLimit = require('express-rate-limit');

// Rate limiting - max 10 request-uri per minut per IP
const uploadLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minut
  max: 10,
  message: 'Prea multe încărcări. Te rog așteaptă un minut.'
});

// Configurare storage pentru Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/files');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

// Validare fișiere
const fileFilter = (req, file, cb) => {
  // Tipuri acceptate
  const allowedImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  const allowedVideoTypes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
  
  if (allowedImageTypes.includes(file.mimetype) || allowedVideoTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Tip de fișier invalid. Doar poze (JPG, PNG, GIF, WebP) și videoclipuri (MP4, MOV, AVI, WebM) sunt permise.'));
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 50000000 // 50MB default
  }
});

// Endpoint pentru încărcare fișiere
router.post('/', uploadLimiter, upload.array('files', 10), async (req, res) => {
  try {
    const { qrCode } = req.body;
    
    if (!qrCode) {
      return res.status(400).json({ error: 'QR code lipsește' });
    }
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Nu au fost selectate fișiere' });
    }
    
    // Găsește invitatul
    const guest = await Guest.findOne({ qrCode }).populate('eventId');
    
    if (!guest) {
      // Șterge fișierele încărcate
      req.files.forEach(file => fs.unlinkSync(file.path));
      return res.status(404).json({ error: 'QR code invalid' });
    }
    
    const event = guest.eventId;
    await event.updateStatus();
    
    // Verifică dacă evenimentul este activ
    if (event.status !== 'active') {
      req.files.forEach(file => fs.unlinkSync(file.path));
      return res.status(403).json({ 
        error: 'Încărcarea este permisă doar în timpul evenimentului',
        eventStatus: event.status
      });
    }
    
    // Separă fișierele în poze și videoclipuri
    const photos = [];
    const videos = [];
    
    req.files.forEach(file => {
      if (file.mimetype.startsWith('image/')) {
        photos.push(file);
      } else if (file.mimetype.startsWith('video/')) {
        videos.push(file);
      }
    });
    
    // Verifică limitele
    const remainingPhotos = event.maxPhotos - guest.uploadedPhotos;
    const remainingVideos = event.maxVideos - guest.uploadedVideos;
    
    if (photos.length > remainingPhotos) {
      req.files.forEach(file => fs.unlinkSync(file.path));
      return res.status(403).json({ 
        error: `Poți încărca doar încă ${remainingPhotos} poze. Ai încercat să încarci ${photos.length}.` 
      });
    }
    
    if (videos.length > remainingVideos) {
      req.files.forEach(file => fs.unlinkSync(file.path));
      return res.status(403).json({ 
        error: `Poți încărca doar încă ${remainingVideos} videoclipuri. Ai încercat să încarci ${videos.length}.` 
      });
    }
    
    // Salvează fișierele în baza de date
    const uploadedFiles = [];
    
    for (let file of req.files) {
      const fileType = file.mimetype.startsWith('image/') ? 'photo' : 'video';
      
      const upload = new Upload({
        eventId: event._id,
        guestId: guest._id,
        fileName: file.filename,
        originalName: file.originalname,
        filePath: `uploads/files/${file.filename}`,
        fileType: fileType,
        mimeType: file.mimetype,
        fileSize: file.size,
        ipAddress: req.ip
      });
      
      await upload.save();
      uploadedFiles.push(upload);
      
      // Actualizează contorul invitatului
      if (fileType === 'photo') {
        guest.uploadedPhotos += 1;
      } else {
        guest.uploadedVideos += 1;
      }
    }
    
    await guest.save();
    
    res.json({
      success: true,
      message: `${req.files.length} fișier(e) încărcat(e) cu succes!`,
      uploaded: {
        photos: photos.length,
        videos: videos.length
      },
      remaining: {
        photos: event.maxPhotos - guest.uploadedPhotos,
        videos: event.maxVideos - guest.uploadedVideos
      },
      files: uploadedFiles
    });
    
  } catch (error) {
    // Șterge fișierele dacă apare o eroare
    if (req.files) {
      req.files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
    
    res.status(500).json({ error: error.message });
  }
});

// Șterge un fișier (doar admin)
router.delete('/:id', async (req, res) => {
  try {
    const upload = await Upload.findById(req.params.id);
    
    if (!upload) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    // Șterge fișierul fizic
    const filePath = path.join(__dirname, '..', upload.filePath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    
    // Actualizează contorul invitatului
    const guest = await Guest.findById(upload.guestId);
    if (guest) {
      if (upload.fileType === 'photo') {
        guest.uploadedPhotos = Math.max(0, guest.uploadedPhotos - 1);
      } else {
        guest.uploadedVideos = Math.max(0, guest.uploadedVideos - 1);
      }
      await guest.save();
    }
    
    // Șterge din baza de date
    await Upload.findByIdAndDelete(req.params.id);
    
    res.json({
      success: true,
      message: 'File deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;