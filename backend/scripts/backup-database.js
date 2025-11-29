// Script pentru backup baza de date și fișiere
// Rulează: node scripts/backup-database.js

require('dotenv').config();
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const backupDir = path.join(__dirname, '..', '..', 'backups');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0] + '-' + 
                  new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
const currentBackupDir = path.join(backupDir, `backup-${timestamp}`);

async function createBackup() {
  try {
    console.log('📦 Creare backup...\n');

    // Creează directorul de backup
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.mkdirSync(currentBackupDir, { recursive: true });

    console.log(`📁 Backup directory: ${currentBackupDir}\n`);

    // Backup MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/event-photo-app';
    const dbName = mongoUri.split('/').pop().split('?')[0];
    
    console.log('💾 Backup baza de date MongoDB...');
    const mongodumpCmd = `mongodump --uri="${mongoUri}" --out="${path.join(currentBackupDir, 'database')}"`;
    
    await new Promise((resolve, reject) => {
      exec(mongodumpCmd, (error, stdout, stderr) => {
        if (error) {
          console.error('❌ Eroare la backup MongoDB:', error);
          reject(error);
        } else {
          console.log('✅ Backup MongoDB completat');
          resolve();
        }
      });
    });

    // Backup fișierele uploadate
    console.log('\n📸 Backup fișiere uploadate...');
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    if (fs.existsSync(uploadsDir)) {
      const uploadsBackup = path.join(currentBackupDir, 'uploads');
      fs.mkdirSync(uploadsBackup, { recursive: true });
      copyDirectory(uploadsDir, uploadsBackup);
      console.log('✅ Backup uploads completat');
    }

    // Backup QR codes
    console.log('\n🔲 Backup QR codes...');
    const qrcodesDir = path.join(__dirname, '..', 'qrcodes');
    if (fs.existsSync(qrcodesDir)) {
      const qrcodesBackup = path.join(currentBackupDir, 'qrcodes');
      fs.mkdirSync(qrcodesBackup, { recursive: true });
      copyDirectory(qrcodesDir, qrcodesBackup);
      console.log('✅ Backup QR codes completat');
    }

    // Creează fișier info
    const info = {
      timestamp: new Date().toISOString(),
      database: dbName,
      mongodbUri: mongoUri.replace(/\/\/.*@/, '//***:***@'), // Hide credentials
      files: {
        uploads: countFiles(uploadsDir),
        qrcodes: countFiles(qrcodesDir)
      }
    };
    fs.writeFileSync(
      path.join(currentBackupDir, 'backup-info.json'),
      JSON.stringify(info, null, 2)
    );

    console.log(`\n✅ Backup completat cu succes!`);
    console.log(`📁 Locație: ${currentBackupDir}`);
    console.log(`\n📊 Informații backup:`);
    console.log(JSON.stringify(info, null, 2));

  } catch (error) {
    console.error('❌ Eroare la crearea backup-ului:', error);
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

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      count += countFiles(path.join(dir, entry.name));
    } else {
      count++;
    }
  }
  return count;
}

createBackup();

