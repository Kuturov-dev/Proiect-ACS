// Utilitar pentru normalizarea consistentă a numelor de masă
// Folosit pentru a asigura că normalizarea este identică în toate locurile

/**
 * Normalizează numele mesei pentru a fi folosit în numele de fișiere
 * @param {string} tableName - Numele mesei de normalizat
 * @returns {string} - Numele normalizat (trim + replace spații cu underscore)
 */
function normalizeTableName(tableName) {
  if (!tableName || typeof tableName !== 'string') {
    return 'unknown';
  }
  // Trim spațiile de la început și sfârșit, apoi înlocuiește toate spațiile (unu sau mai multe) cu underscore
  return tableName.trim().replace(/\s+/g, '_');
}

module.exports = { normalizeTableName };

