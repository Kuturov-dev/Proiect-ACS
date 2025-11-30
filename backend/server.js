// backend/server.js
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Încearcă să folosească mime-types dacă este disponibil, altfel folosește un fallback
let mime;
try {
  mime = require('mime-types');
} catch (e) {
  // Fallback dacă mime-types nu este disponibil
  console.warn('[WARN] mime-types nu este disponibil, folosind fallback');
  mime = {
    lookup: (filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      const mimeMap = {
        '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
        '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.avi': 'video/x-msvideo'
      };
      return mimeMap[ext] || 'application/octet-stream';
    }
  };
}

const app = express();

// Middleware CORS - permite conexiuni din rețea locală
// Nu mai avem nevoie de lista statică - permitem automat toate IP-urile din rețea locală

// CORS complet permisiv pentru acces universal din orice dispozitiv (development)
app.use(cors({
  origin: true, // Permite toate origin-urile (pentru acces universal)
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Range', 'Accept', 'Origin'],
  exposedHeaders: ['Content-Range', 'Content-Length']
}));
app.use(express.json({ limit: '500mb' })); // Crește limita pentru upload-uri mari
app.use(express.urlencoded({ extended: true, limit: '500mb' }));

// Middleware pentru fișiere statice cu suport pentru range requests (pentru video streaming)
app.use('/uploads', (req, res, next) => {
  // Detectează tipul de fișier folosind mime-types
  const mimeType = mime.lookup(req.path) || 'application/octet-stream';
  
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range');
  
  // Pentru video-uri, permite range requests pentru streaming
  if (mimeType.startsWith('video/')) {
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
  } else if (mimeType.startsWith('image/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000');
  }
  
  next();
}, express.static(path.join(__dirname, 'uploads'), {
  // Activează suport pentru range requests (necesar pentru video streaming)
  setHeaders: (res, filePath) => {
    // Header-urile sunt setate deja în middleware-ul de mai sus
  }
}));
// Middleware pentru QR codes cu CORS headers
app.use('/qrcodes', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range');
  next();
}, express.static(path.join(__dirname, 'qrcodes')));

// Set UTF-8 encoding for JSON responses (nu pentru fișiere statice)
app.use((req, res, next) => {
  // Nu seta Content-Type pentru fișiere statice
  if (!req.path.startsWith('/uploads') && !req.path.startsWith('/qrcodes')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  next();
});

// Creează directoarele necesare
const uploadsDir = path.join(__dirname, 'uploads');
const qrcodesDir = path.join(__dirname, 'qrcodes');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log('📁 Upload directory created');
}

if (!fs.existsSync(qrcodesDir)) {
  fs.mkdirSync(qrcodesDir, { recursive: true });
  console.log('📂 QR codes directory created');
}

// Conectare MongoDB
// Asigură-te că MONGODB_URI nu conține 0.0.0.0 (care este doar pentru binding, nu pentru conexiuni)
const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/event-photo-app';
// Dacă URI-ul conține 0.0.0.0, înlocuiește-l cu localhost
const sanitizedMongoUri = mongoUri.replace(/0\.0\.0\.0/g, 'localhost').replace(/\s+/g, '');

mongoose.connect(sanitizedMongoUri)
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// Import routes
const adminRoutes = require('./routes/admin');
const guestRoutes = require('./routes/guest');
const uploadRoutes = require('./routes/upload');

// Folosește routes
app.use('/api/admin', adminRoutes);
app.use('/api/guest', guestRoutes);
app.use('/api/upload', uploadRoutes);

// Ruta pentru root - informații despre API
app.get('/', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Event Photo App Backend API',
    version: '1.0.0',
    endpoints: {
      health: '/api',
      admin: '/api/admin',
      guest: '/api/guest',
      upload: '/api/upload'
    },
    timestamp: new Date().toISOString(),
    note: 'Folosește /api pentru a accesa API-ul'
  });
});

// Health check simplu pe /api
app.get('/api', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: err.message 
  });
});

// 404 handler - TREBUIE să fie după toate rutele, dar ÎNAINTE de app.listen()
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', path: req.path });
});

// Pornește serverul - acceptă conexiuni din rețea
const PORT = process.env.PORT || 5000;
const { getNetworkIP } = require('./utils/getNetworkIP');

// Detectează IP-ul real din rețea pentru afișare (nu pentru binding)
const networkIP = getNetworkIP();
// Folosește 0.0.0.0 pentru binding - permite conexiuni pe localhost ȘI din rețea
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 Backend URL: http://localhost:${PORT}`);
  if (networkIP !== 'localhost') {
    console.log(`🌐 Network URL: http://${networkIP}:${PORT}`);
    console.log(`🔗 API Endpoint: http://${networkIP}:${PORT}/api`);
    console.log(`\n💡 Pentru acces din rețea, folosește: http://${networkIP}:${PORT}`);
  } else {
    console.log(`⚠️  IP-ul din rețea nu a fost detectat. Folosește localhost.`);
  }
});

module.exports = app;