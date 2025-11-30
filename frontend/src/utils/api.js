// Utilitar pentru detecție automată API URL
// axios nu este folosit direct aici, dar este importat pentru a fi disponibil în alte module
// import axios from 'axios'; // Nu este necesar în acest modul

export const getApiUrl = () => {
  // Dacă window nu este disponibil (server-side), returnează default
  if (typeof window === 'undefined') {
    return 'http://localhost:5000/api';
  }
  
  // Dacă este setat în .env, folosește-l (ignoră ngrok automat)
  if (process.env.REACT_APP_API_URL) {
    const envUrl = process.env.REACT_APP_API_URL;
    // Ignoră URL-urile ngrok - folosim doar rețea locală
    if (envUrl.includes('ngrok.io') || envUrl.includes('ngrok-free.dev') || envUrl.includes('ngrok.app')) {
      // Ignoră ngrok în tăcere și folosește detecția automată
    } else {
      // Folosește URL-ul din .env doar dacă nu este ngrok
      console.log('[API] Folosind URL din .env:', envUrl);
      return envUrl;
    }
  }
  
  // Detectează automat din URL-ul curent
  const currentHost = window.location.hostname;
  console.log('[API] Hostname curent:', currentHost);
  
  // Dacă accesăm de pe un IP din rețea (nu localhost), folosește același IP pentru backend
  if (currentHost !== 'localhost' && currentHost !== '127.0.0.1' && currentHost !== '') {
    // Backend rulează pe portul 5000
    const apiUrl = `http://${currentHost}:5000/api`;
    console.log('[API] Detectat IP din rețea, API URL:', apiUrl);
    return apiUrl;
  }
  
  // Pentru local development (localhost)
  const apiUrl = 'http://localhost:5000/api';
  console.log('[API] Folosind localhost, API URL:', apiUrl);
  return apiUrl;
};

// Export static pentru backward compatibility - CALCULAT LA RUNTIME, NU LA IMPORT!
// NU folosi aceasta variabilă statică - folosește getApiUrl() în loc!
let _cachedApiUrl = null;
export const API_URL = (() => {
  // Dacă window nu este disponibil (server-side rendering), returnează default
  if (typeof window === 'undefined') {
    return 'http://localhost:5000/api';
  }
  // Calculează la prima accesare, nu la import
  if (!_cachedApiUrl) {
    _cachedApiUrl = getApiUrl();
  }
  return _cachedApiUrl;
})();

