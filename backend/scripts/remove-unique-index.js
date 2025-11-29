// Script pentru a șterge indexul unic de pe qrCode din baza de date
// Rulează: node scripts/remove-unique-index.js

require('dotenv').config();
const mongoose = require('mongoose');

async function removeUniqueIndex() {
  try {
    // Conectează la MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/event-photo-app');
    console.log('✅ Conectat la MongoDB');

    const db = mongoose.connection.db;
    const collection = db.collection('guests');

    // Obține toate indexurile
    const indexes = await collection.indexes();
    console.log('\n📋 Indexuri existente:');
    indexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
      if (index.unique) {
        console.log(`    ⚠️  UNIQUE: ${index.name}`);
      }
    });

    // Caută indexul unic pe qrCode
    const uniqueQrCodeIndex = indexes.find(
      index => index.key && index.key.qrCode === 1 && index.unique === true
    );

    if (uniqueQrCodeIndex) {
      console.log(`\n🗑️  Șterg indexul unic: ${uniqueQrCodeIndex.name}`);
      await collection.dropIndex(uniqueQrCodeIndex.name);
      console.log('✅ Indexul unic a fost șters cu succes!');
    } else {
      console.log('\n✅ Nu există index unic pe qrCode. Baza de date este configurată corect.');
    }

    // Verifică din nou indexurile
    const updatedIndexes = await collection.indexes();
    console.log('\n📋 Indexuri după actualizare:');
    updatedIndexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
    });

    await mongoose.connection.close();
    console.log('\n✅ Conexiunea închisă. Gata!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Eroare:', error);
    process.exit(1);
  }
}

removeUniqueIndex();

