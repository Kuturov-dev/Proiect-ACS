// Script pentru restore baza de date și fișiere
// Rulează: node scripts/restore-database.js [backup-folder-name]

require('dotenv').config();
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const backupDir = path.join(__dirname, '..', '..', 'backups');
const backupName = process.argv[2];

if (!backupName) {
  console.error('❌ Specifică numele backup-ului!');
  console.log('Exemplu: node scripts/restore-database.js backup-2024-11-24-12-30-00');
  process.exit(1);
}

const backupPath = path.join(backupDir, backupName);

if (!fs.existsSync(backupPath)) {
  console.error(`❌ Backup-ul "${backupName}" nu există!`);
  console.log(`📁 Backup-uri disponibile:`);
  const backups = fs.readdirSync(backupDir).filter(f => 
    fs.statSync(path.join(backupDir, f)).isDirectory()
  );
  backups.forEach(b => console.log(`  - ${b}`));
  process.exit(1);
}

async function restoreBackup() {
  try {
    console.log(`📦 Restore backup: ${backupName}\n`);

    // Verifică dacă backup-ul există
    const databaseBackup = path.join(backupPath, 'database');
    if (!fs.existsSync(databaseBackup)) {
      console.error('❌ Backup-ul bazei de date nu există!');
      process.exit(1);
    }

    // Restore MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/event-photo-app';
    const dbName = mongoUri.split('/').pop().split('?')[0];
    
    console.log('⚠️  ATENȚIE: Această operație va șterge datele existente!');
    console.log('💾 Restore baza de date MongoDB...');
    
    const mongorestoreCmd = `mongorestore --uri="${mongoUri}" --drop "${databaseBackup}/${dbName}"`;
    
    await new Promise((resolve, reject) => {
      exec(mongorestoreCmd, (error, stdout, stderr) => {
        if (error) {
          console.error('❌ Eroare la restore MongoDB:', error);
          reject(error);
        } else {
          console.log('✅ Restore MongoDB completat');
          resolve();
        }
      });
    });

    // Restore fișierele uploadate
    console.log('\n📸 Restore fișiere uploadate...');
    const uploadsBackup = path.join(backupPath, 'uploads');
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    if (fs.existsSync(uploadsBackup)) {
      if (fs.existsSync(uploadsDir)) {
        fs.rmSync(uploadsDir, { recursive: true, force: true });
      }
      copyDirectory(uploadsBackup, uploadsDir);
      console.log('✅ Restore uploads completat');
    }

    // Restore QR codes
    console.log('\n🔲 Restore QR codes...');
    const qrcodesBackup = path.join(backupPath, 'qrcodes');
    const qrcodesDir = path.join(__dirname, '..', 'qrcodes');
    if (fs.existsSync(qrcodesBackup)) {
      if (fs.existsSync(qrcodesDir)) {
        fs.rmSync(qrcodesDir, { recursive: true, force: true });
      }
      copyDirectory(qrcodesBackup, qrcodesDir);
      console.log('✅ Restore QR codes completat');
    }

    console.log(`\n✅ Restore completat cu succes!`);

  } catch (error) {
    console.error('❌ Eroare la restore:', error);
    process.exit(1);
  }
}

function copyDirectory(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  
  const entries = fs.readdirSync(src, { withFileTypes: true });
  
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    
    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

restoreBackup();

