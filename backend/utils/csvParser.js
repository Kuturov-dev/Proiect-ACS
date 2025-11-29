// backend/utils/csvParser.js
const fs = require('fs');
const csv = require('csv-parser');

/**
 * Parsează fișierul CSV și întoarce un array de invitați:
 * { nume, masa, email }
 */
function parseCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => {
        // Normalizează header-ele (lowercase, fără spații extra)
        const normalized = {};
        Object.keys(data).forEach((key) => {
          const normalizedKey = key.trim().toLowerCase();
          normalized[normalizedKey] = (data[key] || '').toString().trim();
        });

        // Mapează la structura așteptată
        const guest = {
          nume:
            normalized['nume'] ||
            normalized['name'] ||
            normalized['nume complet'] ||
            normalized['fullname'] ||
            '',
          masa:
            normalized['masa'] ||
            normalized['masă'] ||
            normalized['table'] ||
            '',
          email: normalized['email'] || ''
        };

        // Acceptăm doar rândurile care au nume și masă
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
