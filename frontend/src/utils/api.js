// Utilitar pentru detecție automată API URL
// axios nu este folosit direct aici, dar este importat pentru a fi disponibil în alte module
// import axios from 'axios'; // Nu este necesar în acest modul

export const getApiUrl = () => {
  // Dacă este setat în .env, folosește-l (ignoră ngrok automat)
  if (process.env.REACT_APP_API_URL) {
    const envUrl = process.env.REACT_APP_API_URL;
    // Ignoră URL-urile ngrok - folosim doar rețea locală
    if (envUrl.includes('ngrok.io') || envUrl.includes('ngrok-free.dev') || envUrl.includes('ngrok.app')) {
      // Ignoră ngrok în tăcere și folosește detecția automată
      // Nu mai afișăm mesaj pentru a nu polua consola
    } else {
      // Folosește URL-ul din .env doar dacă nu este ngrok
      return envUrl;
    }
  }
  
  // Detectează automat din URL-ul curent
  const currentHost = window.location.hostname;
  
  // Dacă accesăm de pe un IP din rețea (nu localhost), folosește același IP pentru backend
  if (currentHost !== 'localhost' && currentHost !== '127.0.0.1') {
    // Backend rulează pe portul 5000
    return `http://${currentHost}:5000/api`;
  }
  
  // Pentru local development (localhost)
  return 'http://localhost:5000/api';
};

export const API_URL = getApiUrl();

