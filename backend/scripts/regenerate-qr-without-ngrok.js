// Script pentru a regenere QR-urile existente
// Rulează: node scripts/regenerate-qr.js

require('dotenv').config();
const mongoose = require('mongoose');
const Guest = require('../models/Guest');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Funcție pentru a obține IP-ul local din rețea
function getLocalIP() {
  const networkInterfaces = os.networkInterfaces();
  for (const interfaceName in networkInterfaces) {
    const interfaces = networkInterfaces[interfaceName];
    for (const iface of interfaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// Funcție pentru a obține baseUrl
// Folosește IP-ul local din rețea
function getBaseUrl() {
  const localIP = getLocalIP();
  const baseUrl = `http://${localIP}:3000`;
  console.log('[REGENERARE] Folosind IP local:', baseUrl);
  return baseUrl;
}

async function regenerateQRs() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/event-photo-app');
    console.log('✅ Conectat la MongoDB');

    const qrDir = path.join(__dirname, '..', 'qrcodes');
    if (!fs.existsSync(qrDir)) {
      console.log('❌ Folderul qrcodes nu există');
      process.exit(1);
    }

    // Găsește toți invitații
    const guests = await Guest.find({});
    console.log(`\n📋 Găsiți ${guests.length} invitați în baza de date`);

    const baseUrl = getBaseUrl();
    console.log(`\n🌐 Folosind baseUrl: ${baseUrl}`);
    console.log(`⚠️  IMPORTANT: Toate QR-urile vor fi regenerate cu URL: ${baseUrl}/guest/[QR_CODE]`);

    let regenerated = 0;
    let skipped = 0;
    let errors = 0;

    // Grupează invitații după qrCode pentru a evita duplicatele (pentru QR-uri de masă)
    const qrCodeMap = new Map();
    guests.forEach(guest => {
      if (!qrCodeMap.has(guest.qrCode)) {
        qrCodeMap.set(guest.qrCode, guest);
      }
    });

    console.log(`\n📝 Găsite ${qrCodeMap.size} QR-uri unice de regenerat\n`);

    for (const [qrCode, guest] of qrCodeMap) {
      const qrUrl = `${baseUrl}/guest/${qrCode}`;
      
      // Determină numele fișierului folosind normalizare consistentă
      const { normalizeTableName } = require('../utils/tableNormalizer');
      let fileName;
      if (guest.qrType === 'table') {
        fileName = `table-${normalizeTableName(guest.table)}-${qrCode}.png`;
      } else if (guest.qrType === 'universal') {
        fileName = `universal-${qrCode}.png`;
      } else {
        fileName = `${qrCode}.png`;
      }

      const filePath = path.join(qrDir, fileName);

      try {
        // Regenerează QR-ul cu noul URL
        await QRCode.toFile(filePath, qrUrl, {
          margin: 2,
          width: 512
        });
        console.log(`✅ Regenerat QR: ${fileName}`);
        console.log(`   URL: ${qrUrl}`);
        regenerated++;
      } catch (error) {
        console.error(`❌ Eroare la regenerarea QR ${fileName}:`, error.message);
        errors++;
      }
    }

    console.log(`\n✅ Proces finalizat:`);
    console.log(`   - QR-uri regenerate: ${regenerated}`);
    console.log(`   - Erori: ${errors}`);
    console.log(`\n🌐 Toate QR-urile folosesc acum: ${baseUrl}`);

    await mongoose.connection.close();
    console.log('\n✅ Conexiunea închisă. Gata!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Eroare:', error);
    process.exit(1);
  }
}

regenerateQRs();

