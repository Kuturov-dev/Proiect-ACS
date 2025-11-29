import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/App.css';
import App from './App';

// Fallback pentru cazul în care root nu există
const rootElement = document.getElementById('root');

if (!rootElement) {
  // Folosește textContent în loc de innerHTML pentru a preveni XSS
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = 'padding: 40px; text-align: center; font-family: system-ui;';
  const h1 = document.createElement('h1');
  h1.textContent = 'Eroare';
  const p = document.createElement('p');
  p.textContent = 'Elementul root nu a fost găsit. Verifică index.html';
  errorDiv.appendChild(h1);
  errorDiv.appendChild(p);
  document.body.appendChild(errorDiv);
} else {
  try {
    const root = ReactDOM.createRoot(rootElement);
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (error) {
    console.error('Error rendering app:', error);
    // Folosește textContent în loc de innerHTML pentru a preveni XSS
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = 'padding: 40px; text-align: center; font-family: system-ui;';
    const h1 = document.createElement('h1');
    h1.textContent = 'Eroare la încărcare';
    const p = document.createElement('p');
    p.textContent = error.message || 'Eroare necunoscută';
    const button = document.createElement('button');
    button.textContent = 'Reîmprospătează';
    button.style.cssText = 'margin-top: 20px; padding: 10px 20px; cursor: pointer;';
    button.onclick = () => window.location.reload();
    errorDiv.appendChild(h1);
    errorDiv.appendChild(p);
    errorDiv.appendChild(button);
    rootElement.textContent = ''; // Șterge conținutul vechi
    rootElement.appendChild(errorDiv);
  }
}
