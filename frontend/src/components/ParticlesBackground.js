import React, { useEffect } from 'react';

const ParticlesBackground = () => {
  useEffect(() => {
    // Try to load particles.js from CDN with error handling
    if (window.particlesJS) {
      initParticles();
      return;
    }
    
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/particles.js/2.0.0/particles.min.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    
    script.onload = () => {
      if (window.particlesJS) {
        initParticles();
      }
    };
    
    script.onerror = () => {
      console.log('Particles.js CDN blocked, using CSS fallback');
      // CSS fallback is already in the div
    };
    
    document.body.appendChild(script);
    
    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, []);
  
  const initParticles = () => {
    if (window.particlesJS) {
      try {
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
        console.warn('Error initializing particles:', error);
      }
    }
  };

  return (
    <div 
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

