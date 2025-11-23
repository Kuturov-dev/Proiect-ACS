// backend/middleware/auth.js
const authenticateAdmin = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    return res.status(401).json({ error: 'No authorization header' });
  }
  
  const token = authHeader.split(' ')[1]; // Format: "Bearer TOKEN"
  
  if (!token) {
    return res.status(401).json({ error: 'Invalid token format' });
  }
  
  // Validare simplă - în producție folosește JWT
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    const [username] = decoded.split(':');
    
    if (username === process.env.ADMIN_USERNAME) {
      req.admin = { username };
      next();
    } else {
      res.status(403).json({ error: 'Access denied' });
    }
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

module.exports = { authenticateAdmin };

// ==========================================

// backend/utils/qrcode.js
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');
const Guest = require('../models/Guest');
const archiver = require('archiver');
const crypto = require('crypto');

// Generează un cod unic pentru QR
function generateUniqueCode() {
  return crypto.randomBytes(16).toString('hex');
}

// Generează QR code și salvează ca imagine
async function generateQRImage(data, fileName) {
  const qrDir = path.join(__dirname, '../qrcodes');
  const filePath = path.join(qrDir, fileName);
  
  await QRCode.toFile(filePath, data, {
    errorCorrectionLevel: 'H',
    type: 'png',
    quality: 0.95,
    margin: 1,
    width: 500,
    color: {
      dark: '#000000',
      light: '#FFFFFF'
    }
  });
  
  return filePath;
}

// Generează QR codes pentru toți invitații
async function generateQRCodes(eventId, guests, qrType) {
  const savedGuests = [];
  const qrCodes = {};
  
  if (qrType === 'individual') {
    // Generează QR individual pentru fiecare invitat
    for (let guestData of guests) {
      const qrCode = generateUniqueCode();
      const qrUrl = `${process.env.CORS_ORIGIN}/guest/${qrCode}`;
      
      const guest = new Guest({
        name: guestData.nume,
        email: guestData.email || '',
        table: guestData.masa,
        eventId: eventId,
        qrCode: qrCode,
        qrType: 'individual'
      });
      
      await guest.save();
      
      // Generează imaginea QR
      const fileName = `${qrCode}.png`;
      await generateQRImage(qrUrl, fileName);
      
      savedGuests.push(guest);
      qrCodes[qrCode] = {
        guest: guestData.nume,
        table: guestData.masa,
        qrCode: qrCode,
        fileName: fileName
      };
    }
  } else if (qrType === 'table') {
    // Grupează invitații după masă
    const tableGroups = {};
    
    guests.forEach(guestData => {
      const table = guestData.masa;
      if (!tableGroups[table]) {
        tableGroups[table] = [];
      }
      tableGroups[table].push(guestData);
    });
    
    // Generează un QR per masă
    for (let table in tableGroups) {
      const qrCode = generateUniqueCode();
      const qrUrl = `${process.env.CORS_ORIGIN}/guest/${qrCode}`;
      
      // Salvează toți invitații de la masa respectivă cu același QR
      for (let guestData of tableGroups[table]) {
        const guest = new Guest({
          name: guestData.nume,
          email: guestData.email || '',
          table: table,
          eventId: eventId,
          qrCode: qrCode,
          qrType: 'table'
        });
        
        await guest.save();
        savedGuests.push(guest);
      }
      
      // Generează imaginea QR (una per masă)
      const fileName = `table-${table.replace(/\s/g, '_')}-${qrCode}.png`;
      await generateQRImage(qrUrl, fileName);
      
      qrCodes[qrCode] = {
        table: table,
        guests: tableGroups[table].length,
        qrCode: qrCode,
        fileName: fileName
      };
    }
  }
  
  return {
    message: `${savedGuests.length} invitați importați cu succes`,
    guestsCount: savedGuests.length,
    qrCodesCount: Object.keys(qrCodes).length,
    qrCodes: qrCodes
  };
}

// Generează un ZIP cu toate QR code-urile
async function generateQRZip(eventId, eventName) {
  const qrDir = path.join(__dirname, '../qrcodes');
  const zipFileName = `QRCodes-${eventName}-${Date.now()}.zip`;
  const zipPath = path.join(__dirname, '../uploads/temp', zipFileName);
  
  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });
  
  return new Promise((resolve, reject) => {
    output.on('close', () => {
      resolve(zipPath);
    });
    
    archive.on('error', (err) => {
      reject(err);
    });
    
    archive.pipe(output);
    
    // Adaugă toate QR code-urile în ZIP
    const guests = Guest.find({ eventId }).then(guests => {
      const addedFiles = new Set();
      
      guests.forEach(guest => {
        const qrFileName = guest.qrType === 'individual' 
          ? `${guest.qrCode}.png`
          : `table-${guest.table.replace(/\s/g, '_')}-${guest.qrCode}.png`;
        
        const qrPath = path.join(qrDir, qrFileName);
        
        // Evită duplicatele (pentru QR pe masă)
        if (!addedFiles.has(qrFileName) && fs.existsSync(qrPath)) {
          const zipName = guest.qrType === 'individual'
            ? `${guest.name.replace(/\s/g, '_')}-${guest.table}.png`
            : `${guest.table}.png`;
          
          archive.file(qrPath, { name: zipName });
          addedFiles.add(qrFileName);
        }
      });
      
      // Adaugă un fișier CSV cu informațiile
      const csvContent = guests.map(g => 
        `${g.name},${g.table},${g.qrCode},${g.qrType}`
      ).join('\n');
      
      archive.append(`Nume,Masa,QR Code,Tip\n${csvContent}`, { name: 'invitati.csv' });
      
      archive.finalize();
    });
  });
}

module.exports = {
  generateQRCodes,
  generateQRZip,
  generateQRImage
};

// ==========================================

// backend/utils/csvParser.js
const fs = require('fs');
const csv = require('csv-parser');

function parseCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => {
        // Normalizează header-ele (elimină spații, lowercase)
        const normalized = {};
        Object.keys(data).forEach(key => {
          const normalizedKey = key.trim().toLowerCase();
          normalized[normalizedKey] = data[key].trim();
        });
        
        // Mapează la structura așteptată
        const guest = {
          nume: normalized.nume || normalized.name || '',
          masa: normalized.masa || normalized.table || normalized.masa || '',
          email: normalized.email || ''
        };
        
        if (guest.nume && guest.masa) {
          results.push(guest);
        }
      })
      .on('end', () => {
        resolve(results);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
}

module.exports = { parseCSV };