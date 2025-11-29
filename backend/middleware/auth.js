// backend/middleware/auth.js
const jwt = require('jsonwebtoken');

// Middleware pentru autentificarea adminului folosind JWT
function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ error: 'No authorization header' });
  }

  const token = authHeader.split(' ')[1]; // Format: "Bearer TOKEN"

  if (!token) {
    return res.status(401).json({ error: 'Invalid token format' });
  }

  try {
    // Verifică JWT token - SEMPRE verifică semnătura pentru securitate
    const jwtSecret = process.env.JWT_SECRET || process.env.ADMIN_PASSWORD || 'default-secret-change-in-production';
    
    // Verifică token-ul cu ignorarea expirării pentru sesiune persistentă
    // IMPORTANT: ignoreExpiration ignoră doar expirarea, dar VERIFICĂ SEMNĂTURA
    let decoded;
    try {
      decoded = jwt.verify(token, jwtSecret, { ignoreExpiration: true });
    } catch (verifyError) {
      // Dacă verificarea eșuează, token-ul este invalid (semnătură invalidă, format greșit, etc.)
      // NU folosim jwt.decode() care nu verifică semnătura - aceasta ar permite bypass de securitate
      if (verifyError.name === 'TokenExpiredError') {
        // Token-ul a expirat - pentru sesiune persistentă, totuși îl ignorăm dacă semnătura este validă
        // Dar dacă a ajuns aici, înseamnă că ignoreExpiration nu a funcționat sau token-ul este invalid
        return res.status(401).json({ error: 'Token expired' });
      } else if (verifyError.name === 'JsonWebTokenError') {
        return res.status(401).json({ error: 'Invalid token signature' });
      } else {
        return res.status(401).json({ error: 'Token verification failed' });
      }
    }

    // Verifică că token-ul conține username-ul corect
    if (!decoded || !decoded.username) {
      return res.status(401).json({ error: 'Invalid token payload' });
    }

    if (decoded.username === process.env.ADMIN_USERNAME) {
      req.admin = { 
        username: decoded.username, 
        iat: decoded.iat, 
        exp: decoded.exp || null // exp poate fi null pentru token-uri fără expirare
      };
      return next();
    } else {
      return res.status(403).json({ error: 'Access denied - invalid username in token' });
    }
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(401).json({ error: 'Token verification failed' });
  }
}

module.exports = { authenticateAdmin };
