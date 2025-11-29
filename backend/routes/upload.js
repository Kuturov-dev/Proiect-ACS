// ==========================================

// backend/routes/upload.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const Guest = require('../models/Guest');
const Event = require('../models/Event');
const Upload = require('../models/Upload');
const rateLimit = require('express-rate-limit');
const exifr = require('exifr');

// Rate limiting - mai strict pentru upload-uri (5 request-uri / 15 minute)
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute
  max: 5, // 5 upload-uri per IP în 15 minute
  message: 'Prea multe încărcări. Te rog așteaptă 15 minute.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Funcție pentru sanitizare nume fișier (suportă caractere ruse, chineze, etc.)
function sanitizeFileName(fileName) {
  // Păstrează extensia
  const ext = path.extname(fileName);
  const nameWithoutExt = path.basename(fileName, ext);
  
  // Normalizează caracterele Unicode (NFC normalization)
  let normalized = nameWithoutExt.normalize('NFC');
  
  // Înlocuiește caracterele problematice cu underscore, dar păstrează caracterele Unicode valide
  normalized = normalized.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  
  // Limitează lungimea (max 200 caractere pentru nume)
  if (normalized.length > 200) {
    normalized = normalized.substring(0, 200);
  }
  
  // Dacă numele este gol după sanitizare, folosește un nume default
  if (!normalized || normalized.trim().length === 0) {
    normalized = 'file';
  }
  
  return normalized + ext;
}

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
    // Sanitizează numele original pentru a păstra informația
    const sanitizedOriginal = sanitizeFileName(file.originalname);
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(sanitizedOriginal);
    // Păstrează numele original (sanitizat) în numele fișierului salvat
    let baseName = path.basename(sanitizedOriginal, ext);
    
    // Asigură-te că baseName nu este gol - folosește 'file' ca fallback
    if (!baseName || baseName.trim().length === 0) {
      baseName = 'file';
    }
    
    // Limitează lungimea pentru sistemul de fișiere, dar păstrează minim 10 caractere
    // pentru a menține informația despre numele original
    let shortBaseName;
    if (baseName.length > 50) {
      // Păstrează primele 45 caractere + '...' pentru a indica trunchierea
      shortBaseName = baseName.substring(0, 45);
    } else if (baseName.length < 10 && baseName.length > 0) {
      // Dacă numele este prea scurt, păstrează-l complet
      shortBaseName = baseName;
    } else {
      shortBaseName = baseName;
    }
    
    cb(null, `${uniqueSuffix}-${shortBaseName}${ext}`);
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
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 100000000, // 100MB default (crește pentru fișiere voluminoase)
    files: 50 // Permite până la 50 de fișiere simultan
  }
});

// Endpoint pentru încărcare fișiere - permite mai multe fișiere (max 50)
router.post('/', uploadLimiter, upload.array('files', 50), async (req, res) => {
  try {
    const { qrCode, guestName, guestTable } = req.body;
    
    if (!qrCode) {
      return res.status(400).json({ error: 'QR code lipsește' });
    }
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Nu au fost selectate fișiere' });
    }
    
    // Găsește invitatul sau verifică dacă QR-ul este universal
    let guest = await Guest.findOne({ qrCode }).populate('eventId');
    let event;
    
    if (!guest) {
      // Șterge fișierele încărcate
      req.files.forEach(file => fs.unlinkSync(file.path));
      return res.status(404).json({ error: 'QR code invalid' });
    }
    
    // Obține evenimentul
    event = guest.eventId;
    if (!event || !event._id) {
      event = await Event.findById(guest.eventId);
    }
    
    // Dacă QR-ul este universal, trebuie să existe nume și prenume
    if (guest.qrType === 'universal') {
      if (!guestName || !guestName.trim()) {
        req.files.forEach(file => fs.unlinkSync(file.path));
        return res.status(400).json({ 
          error: 'Pentru QR universal, trebuie să introduci numele și prenumele',
          requiresName: true
        });
      }
      
      // Găsește sau creează un guest cu acest nume pentru acest eveniment
      const normalizedName = guestName.trim();
      const tableName = guestTable ? guestTable.trim() : 'Nespecificat';
      
      let existingGuest = await Guest.findOne({
        eventId: event._id,
        name: normalizedName,
        qrType: 'universal',
        qrCode: guest.qrCode
      });
      
      if (!existingGuest) {
        // Creează un guest nou pentru acest nume
        existingGuest = new Guest({
          name: normalizedName,
          email: '',
          table: tableName,
          eventId: event._id,
          qrCode: guest.qrCode, // Folosește același QR code universal
          qrType: 'universal'
        });
        await existingGuest.save();
      }
      
      guest = existingGuest;
    }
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
    
    // Verifică data când au fost făcute pozele/videoclipurile
    const invalidFiles = [];
    const now = new Date();
    
    for (let file of req.files) {
      let fileDate = null;
      let dateSource = 'unknown';
      
      try {
        if (file.mimetype.startsWith('image/')) {
          // Pentru poze, citește EXIF data
          let fileStream = null;
          try {
            // Folosește stream pentru a preveni memory leaks
            fileStream = fs.createReadStream(file.path);
            const exifData = await exifr.parse(fileStream, { 
              pick: ['DateTimeOriginal', 'CreateDate', 'ModifyDate', 'FileModifyDate'] 
            });
            
            if (exifData) {
              // Încearcă să obții data din EXIF (prioritizează DateTimeOriginal)
              fileDate = exifData.DateTimeOriginal || exifData.CreateDate || exifData.ModifyDate || exifData.FileModifyDate;
              if (fileDate) {
                // Parsează data EXIF (poate fi string sau Date)
                if (typeof fileDate === 'string') {
                  // Format EXIF: "2024:01:15 14:30:00"
                  const exifDate = fileDate.replace(/(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
                  fileDate = new Date(exifDate);
                } else {
                  fileDate = new Date(fileDate);
                }
                dateSource = 'exif';
              }
            }
          } catch (exifError) {
            // EXIF parsing failed, will use file stats
            console.log('EXIF parsing failed for', file.originalname, exifError.message);
          } finally {
            // Asigură-te că stream-ul este închis
            if (fileStream) {
              try {
                fileStream.close();
              } catch (closeError) {
                console.error('Error closing file stream:', closeError);
              }
            }
          }
        }
        
        // Dacă nu există EXIF sau pentru video, folosește data fișierului
        if (!fileDate || isNaN(fileDate.getTime())) {
          const stats = fs.statSync(file.path);
          // Folosește birthtime (data creării) dacă există, altfel mtime (data modificării)
          fileDate = stats.birthtime && stats.birthtime.getTime() > 0 ? stats.birthtime : stats.mtime;
          dateSource = 'file';
        }
        
        // Verifică dacă data este validă
        if (!fileDate || isNaN(fileDate.getTime())) {
          invalidFiles.push({
            name: file.originalname,
            reason: 'Nu s-a putut determina data fișierului'
          });
          continue;
        }
        
        // Verifică dacă fișierul a fost făcut în timpul evenimentului
        // Permite o toleranță de 2 ore înainte și după eveniment (pentru timezone differences și sincronizare)
        const tolerance = 2 * 60 * 60 * 1000; // 2 ore în milisecunde
        const eventStart = new Date(event.startDate.getTime() - tolerance);
        const eventEnd = new Date(event.endDate.getTime() + tolerance);
        
        // Debug logging
        console.log(`File: ${file.originalname}, Date: ${fileDate.toISOString()}, Source: ${dateSource}`);
        console.log(`Event: ${eventStart.toISOString()} - ${eventEnd.toISOString()}`);
        
        if (fileDate < eventStart || fileDate > eventEnd) {
          invalidFiles.push({
            name: file.originalname,
            date: fileDate.toISOString(),
            dateSource: dateSource,
            reason: fileDate < eventStart 
              ? `Fișierul a fost făcut înainte de eveniment (${fileDate.toLocaleString('ro-RO')})` 
              : `Fișierul a fost făcut după eveniment (${fileDate.toLocaleString('ro-RO')})`,
            eventStart: event.startDate.toISOString(),
            eventEnd: event.endDate.toISOString()
          });
        }
      } catch (error) {
        console.error('Error checking file date:', error);
        // Dacă nu poate citi data, respinge fișierul pentru siguranță
        invalidFiles.push({
          name: file.originalname,
          reason: 'Eroare la verificarea datei fișierului: ' + error.message
        });
      }
    }
    
    // Dacă există fișiere invalide, respinge upload-ul
    if (invalidFiles.length > 0) {
      req.files.forEach(file => {
        try {
          if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
        } catch (unlinkError) {
          console.error('Error deleting file:', unlinkError);
        }
      });
      
      return res.status(403).json({
        error: 'Unele fișiere nu au fost făcute în timpul evenimentului',
        invalidFiles: invalidFiles.map(f => ({
          name: f.name,
          reason: f.reason,
          date: f.date || null
        })),
        eventStart: event.startDate.toISOString(),
        eventEnd: event.endDate.toISOString()
      });
    }
    
    // Verifică limitele - pentru QR universal, verifică la nivel de eveniment, nu la nivel de guest
    let remainingPhotos, remainingVideos;
    let totalUploadedPhotos, totalUploadedVideos;
    
    if (guest.qrType === 'universal') {
      // Pentru QR universal, verifică limitele la nivel de eveniment
      // Numără toate upload-urile pentru toți guest-ii cu același qrCode și qrType='universal' pentru acest eveniment
      const allUniversalGuests = await Guest.find({
        eventId: event._id,
        qrCode: guest.qrCode,
        qrType: 'universal'
      });
      
      // Calculează totalul de upload-uri pentru toți guest-ii cu QR universal
      totalUploadedPhotos = allUniversalGuests.reduce((sum, g) => sum + (g.uploadedPhotos || 0), 0);
      totalUploadedVideos = allUniversalGuests.reduce((sum, g) => sum + (g.uploadedVideos || 0), 0);
      
      // Calculează cât mai poate fi încărcat la nivel de eveniment
      remainingPhotos = Math.max(0, event.maxPhotos - totalUploadedPhotos);
      remainingVideos = Math.max(0, event.maxVideos - totalUploadedVideos);
    } else {
      // Pentru QR individual sau table, verifică limitele la nivel de guest individual
      // Reîncarcă guest-ul pentru a obține valorile actuale (pentru a preveni race conditions)
      const currentGuest = await Guest.findById(guest._id);
      
      totalUploadedPhotos = currentGuest.uploadedPhotos || 0;
      totalUploadedVideos = currentGuest.uploadedVideos || 0;
      
      remainingPhotos = Math.max(0, event.maxPhotos - totalUploadedPhotos);
      remainingVideos = Math.max(0, event.maxVideos - totalUploadedVideos);
    }
    
    // Verifică dacă upload-urile depășesc limitele disponibile
    if (photos.length > remainingPhotos) {
      // Șterge fișierele
      req.files.forEach(file => fs.unlinkSync(file.path));
      const limitMessage = guest.qrType === 'universal' 
        ? `Limita de poze pentru eveniment (${event.maxPhotos}) este deja atinsă sau depășită. ` +
          `Total încărcat: ${totalUploadedPhotos}/${event.maxPhotos}. ` +
          `Poți încărca încă ${remainingPhotos} poze.`
        : `Poți încărca doar încă ${remainingPhotos} poze. Ai încercat să încarci ${photos.length}.`;
      return res.status(403).json({ 
        error: limitMessage
      });
    }
    
    if (videos.length > remainingVideos) {
      // Șterge fișierele
      req.files.forEach(file => fs.unlinkSync(file.path));
      const limitMessage = guest.qrType === 'universal'
        ? `Limita de videoclipuri pentru eveniment (${event.maxVideos}) este deja atinsă sau depășită. ` +
          `Total încărcat: ${totalUploadedVideos}/${event.maxVideos}. ` +
          `Poți încărca încă ${remainingVideos} videoclipuri.`
        : `Poți încărca doar încă ${remainingVideos} videoclipuri. Ai încercat să încarci ${videos.length}.`;
      return res.status(403).json({ 
        error: limitMessage
      });
    }
    
    // Salvează fișierele în baza de date
    const uploadedFiles = [];
    
    try {
      for (let file of req.files) {
        const fileType = file.mimetype.startsWith('image/') ? 'photo' : 'video';
        
        // Sanitizează numele original pentru a păstra caracterele Unicode corect
        const sanitizedOriginalName = sanitizeFileName(file.originalname);
        
        // Validează filePath pentru a preveni path traversal
        const filePath = `uploads/files/${file.filename}`;
        const resolvedPath = path.resolve(path.join(__dirname, '..', filePath));
        const uploadsDir = path.resolve(path.join(__dirname, '..', 'uploads', 'files'));
        
        if (!resolvedPath.startsWith(uploadsDir)) {
          throw new Error('Invalid file path - path traversal detected');
        }
        
        const upload = new Upload({
          eventId: event._id,
          guestId: guest._id, // Folosește guest._id (care este deja actualizat pentru QR universal)
          fileName: file.filename,
          originalName: sanitizedOriginalName,
          filePath: filePath,
          fileType: fileType,
          mimeType: file.mimetype,
          fileSize: file.size,
          ipAddress: req.ip
        });
        
        await upload.save();
        uploadedFiles.push(upload);
      }
      
      // Actualizează contorul invitatului folosind findOneAndUpdate pentru atomicitate
      // Pentru QR universal, incrementăm contorul guest-ului individual (care este deja creat/găsit)
      // Limitele sunt verificate la nivel de eveniment, dar contorii sunt înregistrați per guest
      const updateData = { $inc: {} };
      if (photos.length > 0) {
        updateData.$inc.uploadedPhotos = photos.length;
      }
      if (videos.length > 0) {
        updateData.$inc.uploadedVideos = videos.length;
      }
      
      if (Object.keys(updateData.$inc).length > 0) {
        await Guest.findByIdAndUpdate(guest._id, updateData);
      }
      
      // Reîncarcă guest-ul actualizat pentru răspuns
      const updatedGuest = await Guest.findById(guest._id);
      guest = updatedGuest;
    } catch (saveError) {
      // Șterge fișierele dacă salvarea eșuează
      req.files.forEach(file => {
        try {
          if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
        } catch (unlinkError) {
          console.error('Error deleting file after save failure:', unlinkError);
        }
      });
      
      // Șterge și înregistrările din baza de date dacă s-au creat parțial
      if (uploadedFiles.length > 0) {
        for (const upload of uploadedFiles) {
          try {
            await Upload.findByIdAndDelete(upload._id);
          } catch (deleteError) {
            console.error('Error deleting upload record:', deleteError);
          }
        }
      }
      
      return res.status(500).json({ 
        error: saveError.message || 'Eroare la salvarea fișierelor' 
      });
    }
    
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
        try {
          if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
        } catch (unlinkError) {
          console.error('Error deleting file:', unlinkError);
        }
      });
    }
    
    // Gestionează erorile specifice de Multer
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ 
          error: 'Fișierul este prea mare. Dimensiunea maximă permisă este 100MB per fișier.' 
        });
      }
      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ 
          error: 'Prea multe fișiere. Maxim permis: 50 de fișiere per upload.' 
        });
      }
      if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ 
          error: 'Camp de fișier neașteptat.' 
        });
      }
    }
    
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: error.message || 'Eroare la încărcarea fișierelor',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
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

// Handler pentru erorile de la multer (trebuie să fie la sfârșitul routerului)
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ 
        error: 'Fișierul este prea mare. Dimensiunea maximă permisă este 100MB per fișier.' 
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ 
        error: 'Prea multe fișiere. Maxim permis: 50 de fișiere per upload.' 
      });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ 
        error: 'Camp de fișier neașteptat.' 
      });
    }
    return res.status(400).json({ 
      error: `Eroare la upload: ${error.message}` 
    });
  }
  
  if (error) {
    console.error('Upload middleware error:', error);
    return res.status(500).json({ 
      error: error.message || 'Eroare la procesarea upload-ului' 
    });
  }
  
  next();
});

module.exports = router;