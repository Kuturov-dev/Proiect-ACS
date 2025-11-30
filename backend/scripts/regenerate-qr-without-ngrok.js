// Script pentru a regenere QR-urile existente
// Rulează: node scripts/regenerate-qr.js

require('dotenv').config();
const mongoose = require('mongoose');
const Guest = require('../models/Guest');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');
// Folosește funcția centralizată pentru detectarea IP-ului (ignoră VMware)
const { getNetworkIP } = require('../utils/getNetworkIP');

// Funcție pentru a obține baseUrl
// Folosește IP-ul real din rețea (ignoră VMware COMPLET)
function getBaseUrl() {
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

