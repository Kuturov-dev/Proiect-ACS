import React, { useEffect, useRef } from 'react';

const ParticlesBackground = () => {
  const containerRef = useRef(null);
  const scriptLoadedRef = useRef(false);
  
  useEffect(() => {
    // Pe mobile, nu încărcăm particles.js pentru a preveni "Script error"
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (isMobile) {
      // Pe mobile, folosim doar CSS background (mai rapid și fără erori)
      return;
    }
    
    // Previne încărcarea multiplă a script-ului
    if (scriptLoadedRef.current) {
      return;
    }
    
    // Funcție pentru inițializarea particles-ului cu error handling robust
    const initParticles = () => {
      try {
        if (!window.particlesJS) {
          // Silently fail - CSS fallback va fi folosit
          return;
        }
        
        // Verifică dacă container-ul există
        const container = containerRef.current;
        if (!container) {
          return;
        }
        
        // Verifică dacă particles-ul nu este deja inițializat
        if (container.querySelector('canvas')) {
          return;
        }
        
        window.particlesJS('particles-js', {
          particles: {
            number: { value: 80, density: { enable: true, value_area: 800 } },
            color: { value: '#0057ff' },
            shape: { type: 'circle' },
            opacity: { value: 0.3, anim: { enable: true, speed: 1, opacity_min: 0.1, sync: false } },
            size: { value: 3, random: true, anim: { enable: true, speed: 2, size_min: 0.1, sync: false } },
            line_linked: { enable: true, distance: 150, color: '#0057ff', opacity: 0.2, width: 1 },
            move: { enable: true, speed: 2, direction: 'none', random: false, straight: false, out_mode: 'out', bounce: false }
          },
          interactivity: {
            detect_on: 'canvas',
            events: { onhover: { enable: true, mode: 'repulse' }, onclick: { enable: true, mode: 'push' }, resize: true },
            modes: { repulse: { distance: 200, duration: 0.4 }, push: { particles_nb: 4 } }
          },
          retina_detect: true
        });
      } catch (error) {
        // Nu arunca eroarea - doar ignoră și folosește CSS fallback
        // Console.warn poate cauza "Script error" pe unele mobile browsers
      }
    };
    
    // Dacă particlesJS este deja disponibil, inițializează imediat
    if (window.particlesJS) {
      const timer = setTimeout(() => {
        initParticles();
      }, 100);
      return () => clearTimeout(timer);
    }
    
    // Încearcă să încarce script-ul de pe CDN cu error handling robust
    let script = null;
    let timeoutId = null;
    let isCleanedUp = false;
    
    try {
      script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/particles.js/2.0.0/particles.min.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      
      // Previne "Script error" prin setarea unui atribut
      script.setAttribute('data-particles', 'true');
      
      // Timeout pentru încărcarea script-ului (3 secunde)
      timeoutId = setTimeout(() => {
        if (!isCleanedUp && !window.particlesJS) {
          // Timeout - script-ul nu s-a încărcat
          if (script && script.parentNode) {
            try {
              script.parentNode.removeChild(script);
            } catch (e) {
              // Ignoră erorile
            }
          }
        }
      }, 3000);
      
      script.onload = () => {
        if (isCleanedUp) return;
        if (timeoutId) clearTimeout(timeoutId);
        
        if (window.particlesJS) {
          const timer = setTimeout(() => {
            if (!isCleanedUp) {
              initParticles();
            }
          }, 100);
          return () => clearTimeout(timer);
        }
      };
      
      script.onerror = () => {
        if (isCleanedUp) return;
        if (timeoutId) clearTimeout(timeoutId);
        
        // Nu loghează eroarea - doar ignoră și folosește CSS fallback
        if (script && script.parentNode) {
          try {
            script.parentNode.removeChild(script);
          } catch (e) {
            // Ignoră erorile
          }
        }
      };
      
      // Adaugă un event listener global pentru a preveni "Script error"
      const errorHandler = (event) => {
        if (event.target === script && !isCleanedUp) {
          event.preventDefault();
          event.stopPropagation();
          if (script && script.parentNode) {
            try {
              script.parentNode.removeChild(script);
            } catch (e) {
              // Ignoră erorile
            }
          }
        }
      };
      
      window.addEventListener('error', errorHandler, true);
      
      // Adaugă script-ul
      try {
        document.body.appendChild(script);
        scriptLoadedRef.current = true;
      } catch (e) {
        // Ignoră erorile
        window.removeEventListener('error', errorHandler, true);
      }
      
      // Cleanup
      return () => {
        isCleanedUp = true;
        if (timeoutId) clearTimeout(timeoutId);
        window.removeEventListener('error', errorHandler, true);
        if (script && script.parentNode) {
          try {
            script.parentNode.removeChild(script);
          } catch (e) {
            // Ignoră erorile
          }
        }
      };
    } catch (error) {
      // Nu arunca eroarea - doar ignoră
      if (timeoutId) clearTimeout(timeoutId);
    }
  }, []);
  
  return (
    <div 
      ref={containerRef}
      id="particles-js" 
      className="particles-background"
      style={{ 
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: -1,
        background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)'
      }}
    />
  );
};

export default ParticlesBackground;
