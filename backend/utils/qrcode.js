// backend/utils/qrcode.js
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');
const Guest = require('../models/Guest');
const archiver = require('archiver');
const crypto = require('crypto');
const os = require('os');

// Folosește funcția centralizată pentru detectarea IP-ului (ignoră VMware)
const { getNetworkIP } = require('./getNetworkIP');

// Funcție pentru a obține baseUrl pentru QR-uri
// Folosește IP-ul real din rețea (ignoră VMware COMPLET)
function getBaseUrl() {
  const networkIP = getNetworkIP();
  
  // Verificare suplimentară - NU permite niciodată IP-uri VMware
  if (networkIP.startsWith('192.168.52.') || networkIP.startsWith('192.168.232.')) {
    console.error('[QR] ERORE: IP VMware detectat! Forțez căutarea unui alt IP...');
    // Reia căutarea fără VMware
    const os = require('os');
    const networkInterfaces = os.networkInterfaces();
    const ignoredPrefixes = ['127.', '169.254.', '192.168.52.', '192.168.232.'];
    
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
            console.log(`[QR] IP WiFi detectat: ${address} (interfață: ${interfaceName})`);
            return `http://${address}:3000`;
          }
        }
      }
    }
    
    console.warn('[QR] NU s-a găsit IP WiFi valid, folosind localhost');
    return 'http://localhost:3000';
  }
  
  const baseUrl = `http://${networkIP}:3000`;
  console.log('[QR] Folosind IP real din rețea (ignoră VMware):', baseUrl);
  return baseUrl;
}

// Generează un cod unic pentru QR
async function generateUniqueCode() {
  let qrCode;
  let attempts = 0;
  const maxAttempts = 10;
  
  do {
    qrCode = crypto.randomBytes(16).toString('hex');
    const existing = await Guest.findOne({ qrCode });
    if (!existing) {
      return qrCode;
    }
    attempts++;
  } while (attempts < maxAttempts);
  
  // Dacă după 10 încercări tot găsește duplicate, adaugă timestamp
  return crypto.randomBytes(16).toString('hex') + Date.now().toString(36);
}

// Generează QR code și salvează ca imagine PNG
async function generateQRImage(data, fileName) {
  const qrDir = path.join(__dirname, '..', 'qrcodes');

  if (!fs.existsSync(qrDir)) {
    fs.mkdirSync(qrDir, { recursive: true });
  }

  const filePath = path.join(qrDir, fileName);

  await QRCode.toFile(filePath, data, {
    margin: 2,
    width: 512
  });

  return filePath;
}

/**
 * Generează coduri QR pentru invitați.
 * guests: array de obiecte { nume, masa, email? } (din CSV)
 * qrType: 'individual', 'table' sau 'universal'
 */
async function generateQRCodes(eventId, guests, qrType) {
  const savedGuests = [];
  const qrCodes = {};

  if (qrType === 'universal') {
    // Un singur QR pentru toți invitații
    // Verifică dacă există deja un QR universal pentru acest eveniment
    let existingUniversalGuest = await Guest.findOne({ 
      eventId, 
      qrType: 'universal',
      name: 'QR Universal' // Marker pentru identificare
    });

    let qrCode;
    let fileName;
    let qrUrl;
    
    if (existingUniversalGuest) {
      // Șterge vechiul QR și fișierul asociat înainte de a crea unul nou
      const oldQrCode = existingUniversalGuest.qrCode;
      const oldFileName = `universal-${oldQrCode}.png`;
      const oldFilePath = path.join(__dirname, '..', 'qrcodes', oldFileName);
      
      // Șterge fișierul QR vechi dacă există
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
          console.log(`[UNIVERSAL QR] Șters fișierul QR vechi: ${oldFileName}`);
        } catch (err) {
          console.warn(`[UNIVERSAL QR] Nu s-a putut șterge fișierul QR vechi:`, err.message);
        }
      }
      
      // Șterge vechiul guest marker din baza de date
      await Guest.deleteOne({ _id: existingUniversalGuest._id });
      console.log(`[UNIVERSAL QR] Șters vechiul QR universal din baza de date`);
    }
    
    // Generează un QR nou (mereu unul nou)
    qrCode = await generateUniqueCode();
    console.log(`[UNIVERSAL QR] Generare QR code universal nou:`, qrCode);
    
    // Creăm un marker guest pentru identificare (nu va fi folosit pentru upload)
    const markerGuest = new Guest({
      name: 'QR Universal',
      email: '',
      table: 'Universal',
      eventId,
      qrCode,
      qrType: 'universal'
    });
    await markerGuest.save();
    savedGuests.push(markerGuest);
    
    const baseUrl = getBaseUrl();
    qrUrl = `${baseUrl}/guest/${qrCode}`;
    fileName = `universal-${qrCode}.png`;
    
    // Generează imaginea QR
    await generateQRImage(qrUrl, fileName);

    qrCodes[qrCode] = {
      type: 'universal',
      qrCode,
      fileName
    };
  } else if (qrType === 'individual') {
    // QR unic pentru fiecare invitat
    for (const guestData of guests) {
      const qrCode = await generateUniqueCode();
      // Folosește IP-ul local din rețea pentru QR-uri
      const baseUrl = getBaseUrl();
      console.log('Generare QR code cu baseUrl:', baseUrl);
      const qrUrl = `${baseUrl}/guest/${qrCode}`;

      const guest = new Guest({
        name: guestData.nume,
        email: guestData.email || '',
        table: guestData.masa,
        eventId,
        qrCode,
        qrType: 'individual'
      });

      const fileName = `${qrCode}.png`;
      await generateQRImage(qrUrl, fileName);

      let finalQrCode = qrCode;
      let finalFileName = fileName;
      
      try {
        await guest.save();
      } catch (error) {
        // Dacă există deja un invitat cu același qrCode, generează unul nou
        if (error.code === 11000) {
          console.warn(`[INDIVIDUAL QR] Duplicate qrCode detectat pentru "${guestData.nume}", generare nou cod...`);
          const newQrCode = await generateUniqueCode();
          guest.qrCode = newQrCode;
          finalQrCode = newQrCode; // Actualizează codul final
          const newQrUrl = `${baseUrl}/guest/${newQrCode}`;
          finalFileName = `${newQrCode}.png`; // Actualizează numele fișierului
          await generateQRImage(newQrUrl, finalFileName);
          // Șterge vechiul QR code
          const oldFilePath = path.join(__dirname, '..', 'qrcodes', fileName);
          if (fs.existsSync(oldFilePath)) {
            fs.unlinkSync(oldFilePath);
          }
          await guest.save();
        } else {
          throw error;
        }
      }
      savedGuests.push(guest);

      // Adaugă în qrCodes folosind codul QR final (actualizat după regenerare dacă a fost cazul)
      if (!qrCodes[guest.qrCode]) {
        qrCodes[guest.qrCode] = {
          name: guest.name,
          table: guest.table,
          qrCode: guest.qrCode,
          fileName: finalFileName // Folosește numele fișierului final, nu cel original
        };
      }
    }
  } else if (qrType === 'table') {
    // Grupăm invitații pe masă
    const tableGroups = {};
    guests.forEach((guestData) => {
      const table = guestData.masa;
      if (!tableGroups[table]) {
        tableGroups[table] = [];
      }
      tableGroups[table].push(guestData);
    });

    // Un QR per masă
    for (const table of Object.keys(tableGroups)) {
      const qrCode = await generateUniqueCode();
      // Folosește IP-ul local din rețea pentru QR-uri
      const baseUrl = getBaseUrl();
      console.log(`[TABLE QR] Generare QR code pentru masa "${table}" cu baseUrl:`, baseUrl);
      const qrUrl = `${baseUrl}/guest/${qrCode}`;
      console.log(`[TABLE QR] QR URL generat:`, qrUrl);
      
      // Normalizează numele mesei pentru filename folosind utilitar centralizat
      const { normalizeTableName } = require('./tableNormalizer');
      const normalizedTableName = normalizeTableName(table);
      const fileName = `table-${normalizedTableName}-${qrCode}.png`;

      await generateQRImage(qrUrl, fileName);

      // Salvează toți invitații de la aceeași masă cu același QR code
      // Folosim insertMany cu ordered: false pentru a gestiona duplicatele
      // IMPORTANT: Folosește table.trim() consistent pentru a se potrivi cu filename
      const guestsToSave = tableGroups[table].map(guestData => ({
        name: guestData.nume,
        email: guestData.email || '',
        table: table.trim(), // Normalizează numele mesei (consistent cu filename)
        eventId,
        qrCode,
        qrType: 'table'
      }));
      
      try {
        const savedTableGuests = await Guest.insertMany(guestsToSave, { ordered: false });
        savedGuests.push(...savedTableGuests);
      } catch (error) {
        // Dacă există erori de duplicate key, încercăm să salvăm fiecare invitat individual
        if (error.code === 11000 || (error.writeErrors && error.writeErrors.length > 0)) {
          console.warn(`[TABLE QR] Eroare duplicate key pentru masa "${table}", salvez individual...`);
          // Salvează fiecare invitat individual, ignorând duplicatele
          for (const guestData of tableGroups[table]) {
            try {
              const guest = new Guest({
                name: guestData.nume,
                email: guestData.email || '',
                table: table.trim(),
                eventId,
                qrCode,
                qrType: 'table'
              });
              await guest.save();
              savedGuests.push(guest);
            } catch (saveError) {
              if (saveError.code === 11000) {
                // Duplicate key - ignoră acest invitat (probabil a fost deja salvat)
                console.warn(`[TABLE QR] Invitat "${guestData.nume}" deja există, ignorat.`);
              } else {
                throw saveError;
              }
            }
          }
        } else {
          throw error;
        }
      }

      qrCodes[qrCode] = {
        table,
        guests: tableGroups[table].length,
        qrCode,
        fileName
      };
    }
  }

  let message;
  if (qrType === 'universal') {
    message = `QR code universal generat cu succes`;
  } else {
    message = `${savedGuests.length} invitați importați cu succes`;
  }

  return {
    message,
    guestsCount: savedGuests.length,
    qrCodesCount: Object.keys(qrCodes).length,
    qrCodes
  };
}

// Generează un ZIP cu toate QR-urile pentru un eveniment
async function generateQRZip(eventId, eventName) {
  const { normalizeTableName } = require('./tableNormalizer');
  const qrDir = path.join(__dirname, '..', 'qrcodes');
  const tempDir = path.join(__dirname, '..', 'uploads', 'temp');

  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const zipFileName = `QRCodes-${eventName}-${Date.now()}.zip`;
  const zipPath = path.join(tempDir, zipFileName);

  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  return new Promise((resolve, reject) => {
    output.on('close', () => resolve(zipPath));
    archive.on('error', (err) => reject(err));

    archive.pipe(output);

    Guest.find({ eventId })
      .then((guests) => {
        const addedFiles = new Set();

        guests.forEach((guest) => {
          let qrFileName;
          if (guest.qrType === 'individual') {
            qrFileName = `${guest.qrCode}.png`;
          } else if (guest.qrType === 'universal') {
            qrFileName = `universal-${guest.qrCode}.png`;
          } else {
            qrFileName = `table-${normalizeTableName(guest.table)}-${guest.qrCode}.png`;
          }

          const qrPath = path.join(qrDir, qrFileName);

          // Evităm duplicatele pentru QR-urile de masă
          if (!addedFiles.has(qrFileName) && fs.existsSync(qrPath)) {
            const zipName =
              guest.qrType === 'individual'
                ? `${guest.name.replace(/\s/g, '_')}-${normalizeTableName(guest.table)}.png`
                : `${normalizeTableName(guest.table)}.png`;

            archive.file(qrPath, { name: zipName });
            addedFiles.add(qrFileName);
          }
        });

        archive.finalize();
      })
      .catch((err) => reject(err));
  });
}

module.exports = {
  generateQRCodes,
  generateQRZip,
  generateQRImage
};
