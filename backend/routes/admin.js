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

const jwt = require('jsonwebtoken');

// Login Admin
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    // Validare input
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username și parolă sunt obligatorii'
      });
    }
    
    // Sanitizează input-ul
    const sanitizedUsername = String(username).trim();
    const sanitizedPassword = String(password).trim();
    
    if (sanitizedUsername === process.env.ADMIN_USERNAME && 
        sanitizedPassword === process.env.ADMIN_PASSWORD) {
      
      // Generează JWT token fără expirare (sesiune persistentă până la logout)
      const jwtSecret = process.env.JWT_SECRET || process.env.ADMIN_PASSWORD || 'default-secret-change-in-production';
      const token = jwt.sign(
        { 
          username: sanitizedUsername,
          timestamp: Date.now()
        },
        jwtSecret
        // Nu adăugăm expiresIn - token-ul nu expiră automat
      );
      
      res.json({
        success: true,
        token,
        message: 'Login successful',
        expiresIn: 'never' // Sesiune persistentă
      });
    } else {
      // Delay pentru a preveni brute force attacks
      await new Promise(resolve => setTimeout(resolve, 1000));
      res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint pentru verificare token
router.get('/verify-token', authenticateAdmin, async (req, res) => {
  res.json({
    success: true,
    message: 'Token valid',
    admin: req.admin
  });
});

// Endpoint pentru obținerea IP-ului curent al serverului
router.get('/network-ip', authenticateAdmin, async (req, res) => {
  try {
    const { getNetworkIP } = require('../utils/getNetworkIP');
    const networkIP = getNetworkIP();
    const baseUrl = `http://${networkIP}:3000`;
    
    res.json({
      success: true,
      ip: networkIP,
      baseUrl: baseUrl,
      frontendUrl: baseUrl,
      backendUrl: `http://${networkIP}:5000`
    });
  } catch (error) {
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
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
    const { guests, qrType } = req.body; // qrType: 'individual', 'table' sau 'universal'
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

// Regenerează toate QR-urile pentru un eveniment
router.post('/events/:id/qrcodes/regenerate', authenticateAdmin, async (req, res) => {
  try {
    const eventId = req.params.id;
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const Guest = require('../models/Guest');
    const QRCode = require('qrcode');
    const path = require('path');
    const fs = require('fs');
    const { getNetworkIP } = require('../utils/getNetworkIP');

    // Folosește funcția centralizată pentru detectarea IP-ului (ignoră VMware COMPLET)
    let networkIP = getNetworkIP();
    
    // Verificare suplimentară - NU permite niciodată IP-uri VMware
    if (networkIP.startsWith('192.168.52.') || networkIP.startsWith('192.168.232.')) {
      console.error('[REGENERARE] ERORE: IP VMware detectat! Forțez căutarea unui alt IP...');
      // Reia căutarea fără VMware
      const os = require('os');
      const networkInterfaces = os.networkInterfaces();
      const ignoredPrefixes = ['127.', '169.254.', '192.168.52.', '192.168.232.'];
      networkIP = 'localhost'; // Default
      
      for (const interfaceName in networkInterfaces) {
        if (interfaceName.includes('VMware') || interfaceName.includes('VMnet')) {
          continue; // Sări peste interfețele VMware
        }
        
        const interfaces = networkInterfaces[interfaceName];
        for (const iface of interfaces) {
          if ((iface.family === 'IPv4' || iface.family === 4) && !iface.internal) {
            const address = iface.address;
            const shouldIgnore = ignoredPrefixes.some(prefix => address.startsWith(prefix));
            if (!shouldIgnore) {
              networkIP = address;
              console.log(`[REGENERARE] IP WiFi detectat: ${address} (interfață: ${interfaceName})`);
              break;
            }
          }
        }
        if (networkIP !== 'localhost') break;
      }
    }
    
    const baseUrl = `http://${networkIP}:3000`;
    console.log('[REGENERARE] Folosind IP real din rețea (ignoră VMware):', baseUrl);
    const qrDir = path.join(__dirname, '..', 'qrcodes');

    // Găsește toți invitații pentru acest eveniment
    const guests = await Guest.find({ eventId });
    const qrCodeMap = new Map();
    guests.forEach(guest => {
      if (!qrCodeMap.has(guest.qrCode)) {
        qrCodeMap.set(guest.qrCode, guest);
      }
    });

    let regenerated = 0;
    let errors = 0;

    for (const [qrCode, guest] of qrCodeMap) {
      const qrUrl = `${baseUrl}/guest/${qrCode}`;
      let fileName;
      const { normalizeTableName } = require('../utils/tableNormalizer');
      if (guest.qrType === 'table') {
        fileName = `table-${normalizeTableName(guest.table)}-${qrCode}.png`;
      } else if (guest.qrType === 'universal') {
        fileName = `universal-${qrCode}.png`;
      } else {
        fileName = `${qrCode}.png`;
      }

      const filePath = path.join(qrDir, fileName);

      try {
        await QRCode.toFile(filePath, qrUrl, {
          margin: 2,
          width: 512
        });
        regenerated++;
      } catch (error) {
        console.error(`Eroare la regenerarea QR ${fileName}:`, error);
        errors++;
      }
    }

    res.json({
      success: true,
      message: `Regenerat ${regenerated} QR-uri cu URL: ${baseUrl}`,
      regenerated,
      errors,
      baseUrl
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

// Descarcă fișiere selectate ca ZIP (trebuie să fie înainte de ruta GET mai generală)
console.log('[ADMIN ROUTES] Registering POST /events/:id/uploads/download-selected route');
router.post('/events/:id/uploads/download-selected', authenticateAdmin, async (req, res) => {
  console.log('[DOWNLOAD-SELECTED] Request received:', {
    eventId: req.params.id,
    fileIds: req.body.fileIds,
    fileIdsLength: req.body.fileIds?.length
  });
  
  try {
    const eventId = req.params.id;
    const { fileIds } = req.body; // Array de ID-uri de fișiere
    
    if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
      console.log('[DOWNLOAD-SELECTED] Invalid fileIds');
      return res.status(400).json({ error: 'Nu au fost selectate fișiere pentru descărcare' });
    }
    
    const event = await Event.findById(eventId);
    if (!event) {
      console.log('[DOWNLOAD-SELECTED] Event not found:', eventId);
      return res.status(404).json({ error: 'Event not found' });
    }
    
    console.log('[DOWNLOAD-SELECTED] Event found:', event.name);
    
    // Găsește fișierele selectate
    const uploads = await Upload.find({ 
      _id: { $in: fileIds },
      eventId: eventId 
    });
    
    console.log('[DOWNLOAD-SELECTED] Found uploads:', uploads.length, 'out of', fileIds.length);
    
    if (uploads.length === 0) {
      console.log('[DOWNLOAD-SELECTED] No files found in database');
      return res.status(404).json({ error: 'No files found' });
    }
    
    // Asigură-te că directorul temp există
    const tempDir = path.join(__dirname, '../uploads/temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
      console.log('[DOWNLOAD-SELECTED] Created temp directory:', tempDir);
    }
    
    const zipFileName = `${event.name}-Selected-Files-${Date.now()}.zip`;
    const zipPath = path.join(tempDir, zipFileName);
    
    console.log('[DOWNLOAD-SELECTED] Creating ZIP at:', zipPath);
    
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    
    output.on('close', () => {
      res.download(zipPath, zipFileName, (err) => {
        if (err) {
          console.error('Download error:', err);
        }
        // Șterge ZIP-ul după descărcare
        try {
          if (fs.existsSync(zipPath)) {
            fs.unlinkSync(zipPath);
          }
        } catch (unlinkError) {
          console.error('Error deleting zip file:', unlinkError);
        }
      });
    });
    
    archive.on('error', (err) => {
      throw err;
    });
    
    archive.pipe(output);
    
    // Adaugă fiecare fișier selectat în ZIP
    let filesAdded = 0;
    for (let upload of uploads) {
      const filePath = path.join(__dirname, '..', upload.filePath);
      const resolvedPath = path.resolve(filePath);
      const uploadsDir = path.resolve(path.join(__dirname, '..', 'uploads', 'files'));
      
      console.log('[DOWNLOAD-SELECTED] Processing file:', {
        uploadId: upload._id,
        filePath: upload.filePath,
        resolvedPath: resolvedPath,
        exists: fs.existsSync(filePath)
      });
      
      // Validează că path-ul este în directorul permis
      if (resolvedPath.startsWith(uploadsDir) && fs.existsSync(filePath)) {
        // Folosește numele original pentru fișierul din ZIP
        archive.file(filePath, { name: upload.originalName });
        filesAdded++;
        console.log('[DOWNLOAD-SELECTED] Added file to ZIP:', upload.originalName);
      } else {
        console.warn(`[DOWNLOAD-SELECTED] Skipping invalid file path: ${upload.filePath}`);
      }
    }
    
    console.log('[DOWNLOAD-SELECTED] Files added to ZIP:', filesAdded, 'out of', uploads.length);
    
    if (filesAdded === 0) {
      await archive.finalize();
      return res.status(404).json({ error: 'Nu s-au găsit fișiere valide pentru descărcare' });
    }
    
    await archive.finalize();
    console.log('[DOWNLOAD-SELECTED] ZIP finalized successfully');
  } catch (error) {
    console.error('[DOWNLOAD-SELECTED] Error:', error);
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
    
    // Adaugă fiecare fișier în ZIP cu validare path
    for (let upload of uploads) {
      const filePath = path.join(__dirname, '..', upload.filePath);
      const resolvedPath = path.resolve(filePath);
      const uploadsDir = path.resolve(path.join(__dirname, '..', 'uploads', 'files'));
      
      // Validează că path-ul este în directorul permis
      if (resolvedPath.startsWith(uploadsDir) && fs.existsSync(filePath)) {
        archive.file(filePath, { name: upload.originalName });
      } else {
        console.warn(`Skipping invalid file path: ${upload.filePath}`);
      }
    }
    
    await archive.finalize();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Descarcă un fișier individual
console.log('[ADMIN ROUTES] Registering GET /uploads/:id/download route');
router.get('/uploads/:id/download', authenticateAdmin, async (req, res) => {
  console.log('[DOWNLOAD-INDIVIDUAL] Request received for upload ID:', req.params.id);
  
  try {
    const upload = await Upload.findById(req.params.id);
    
    if (!upload) {
      console.log('[DOWNLOAD-INDIVIDUAL] Upload not found in database:', req.params.id);
      return res.status(404).json({ error: 'File not found' });
    }
    
    console.log('[DOWNLOAD-INDIVIDUAL] Upload found:', {
      id: upload._id,
      fileName: upload.fileName,
      filePath: upload.filePath,
      originalName: upload.originalName
    });
    
    const filePath = path.join(__dirname, '..', upload.filePath);
    const resolvedPath = path.resolve(filePath);
    const uploadsDir = path.resolve(path.join(__dirname, '..', 'uploads', 'files'));
    
    console.log('[DOWNLOAD-INDIVIDUAL] File paths:', {
      filePath: filePath,
      resolvedPath: resolvedPath,
      uploadsDir: uploadsDir,
      exists: fs.existsSync(filePath),
      startsWith: resolvedPath.startsWith(uploadsDir)
    });
    
    // Validează că path-ul este în directorul permis
    if (!resolvedPath.startsWith(uploadsDir)) {
      console.error('[DOWNLOAD-INDIVIDUAL] Invalid file path - path traversal detected');
      return res.status(403).json({ error: 'Invalid file path' });
    }
    
    if (!fs.existsSync(filePath)) {
      console.error('[DOWNLOAD-INDIVIDUAL] File not found on disk:', filePath);
      return res.status(404).json({ error: 'File not found on disk' });
    }
    
    console.log('[DOWNLOAD-INDIVIDUAL] Sending file:', upload.originalName);
    
    // Setează header-urile pentru download cu encoding corect pentru caractere non-ASCII
    // Folosește RFC 5987 pentru nume fișiere cu caractere non-ASCII
    const encodedFileName = encodeURIComponent(upload.originalName);
    const rfc5987FileName = `filename*=UTF-8''${encodedFileName}`;
    res.setHeader('Content-Disposition', `attachment; filename="${upload.originalName}"; ${rfc5987FileName}`);
    res.setHeader('Content-Type', upload.mimeType || 'application/octet-stream');
    res.setHeader('Content-Encoding', 'identity');
    
    // Trimite fișierul
    res.sendFile(resolvedPath);
  } catch (error) {
    console.error('[DOWNLOAD-INDIVIDUAL] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Șterge un invitat (și QR code-ul asociat)
router.delete('/guests/:id', authenticateAdmin, async (req, res) => {
  try {
    const guestId = req.params.id;
    const guest = await Guest.findById(guestId);
    
    if (!guest) {
      return res.status(404).json({ error: 'Guest not found' });
    }
    
    // Șterge QR code-ul fizic cu validare path pentru a preveni path traversal
    const qrDir = path.join(__dirname, '..', 'qrcodes');
    let qrFileName;
    
    // Validează că qrCode este format corect (hex string)
    if (!/^[a-f0-9]{32}$/i.test(guest.qrCode)) {
      return res.status(400).json({ error: 'Invalid QR code format' });
    }
    
    if (guest.qrType === 'individual') {
      qrFileName = `${guest.qrCode}.png`;
    } else if (guest.qrType === 'universal') {
      qrFileName = `universal-${guest.qrCode}.png`;
    } else {
      // Folosește aceeași normalizare ca la generare: trim + replace spaces cu underscore
      // Pentru a se potrivi cu filename-ul generat
      const normalizedTableName = guest.table.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
      qrFileName = `table-${normalizedTableName}-${guest.qrCode}.png`;
    }
    
    // Validează path-ul pentru a preveni path traversal
    const qrPath = path.join(qrDir, qrFileName);
    const resolvedPath = path.resolve(qrPath);
    const resolvedQrDir = path.resolve(qrDir);
    
    if (!resolvedPath.startsWith(resolvedQrDir)) {
      return res.status(400).json({ error: 'Invalid file path - path traversal detected' });
    }
    
    if (fs.existsSync(qrPath)) {
      try {
        fs.unlinkSync(qrPath);
      } catch (unlinkError) {
        console.error('Error deleting QR file:', unlinkError);
        // Nu aruncă eroare, doar loghează
      }
    }
    
    // Șterge toate fișierele încărcate de invitat
    const uploads = await Upload.find({ guestId });
    for (let upload of uploads) {
      const filePath = path.join(__dirname, '..', upload.filePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    // Șterge din baza de date
    await Upload.deleteMany({ guestId });
    await Guest.findByIdAndDelete(guestId);
    
    res.json({
      success: true,
      message: 'Guest and QR code deleted successfully'
    });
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
    
    // Șterge toate QR code-urile
    const guests = await Guest.find({ eventId });
    const qrDir = path.join(__dirname, '..', 'qrcodes');
    const qrFilesDeleted = new Set(); // Evită ștergerea duplicată pentru QR-uri partajate
    
    for (let guest of guests) {
      let qrFileName;
      const { normalizeTableName } = require('../utils/tableNormalizer');
      if (guest.qrType === 'individual') {
        qrFileName = `${guest.qrCode}.png`;
      } else if (guest.qrType === 'universal') {
        qrFileName = `universal-${guest.qrCode}.png`;
      } else {
        qrFileName = `table-${normalizeTableName(guest.table)}-${guest.qrCode}.png`;
      }
      
      // Evită ștergerea duplicată pentru QR-uri partajate (table, universal)
      if (!qrFilesDeleted.has(qrFileName)) {
        const qrPath = path.join(qrDir, qrFileName);
        if (fs.existsSync(qrPath)) {
          fs.unlinkSync(qrPath);
          qrFilesDeleted.add(qrFileName);
        }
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