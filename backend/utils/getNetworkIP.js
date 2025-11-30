// Utilitar pentru detectarea IP-ului real din rețea (nu localhost, nu VMware)
const os = require('os');

// Cache pentru regulile de excludere (calculate o singură dată)
let cachedRules = null;

function getExclusionRules() {
  // Returnează regulile doar o dată, apoi le cache-uiește
  if (cachedRules) {
    return cachedRules;
  }
  
  // Ignoră aceste IP-uri (VMware, localhost, link-local, hotspot)
  const ignoredPrefixes = [
    '127.',           // localhost
    '169.254.',       // link-local
    '192.168.52.',    // VMware Network Adapter VMnet1
    '192.168.232.',   // VMware Network Adapter VMnet8
    '192.168.137.'    // Hotspot mobil / Mobile Hotspot
  ];
  
  // Ignoră și interfețele VMware și hotspot (inclusiv în rusă) - lowercase pentru comparare rapidă
  const ignoredInterfaces = [
    'vmware', 
    'vmnet', 
    'hotspot', 
    'mobile hotspot',
    'подключение по локальной сети',  // Conexiune locală (rusă) - de obicei hotspot
    'local area connection'  // Conexiune locală (engleză) - de obicei hotspot
  ];
  
  // Cuvinte cheie pentru interfețe WiFi reale (prioritizate) - lowercase pentru comparare rapidă
  const wifiKeywords = ['wi-fi', 'wifi', 'wlan', 'wireless', '802.11', 'wi-fi direct'];
  
  cachedRules = {
    ignoredPrefixes,
    ignoredInterfaces,
    wifiKeywords
  };
  
  return cachedRules;
}

function getNetworkIP() {
  const networkInterfaces = os.networkInterfaces();
  
  // Obține regulile (cache-uite, calculate o singură dată)
  const rules = getExclusionRules();
  
  // Colectează toate IP-urile valide, prioritizând WiFi
  const validIPs = [];
  const wifiIPs = [];
  
  for (const interfaceName in networkInterfaces) {
    // Ignoră interfețele VMware și hotspot complet (case-insensitive)
    // Folosim regulile cache-uite, deja lowercase
    const interfaceNameLower = interfaceName.toLowerCase();
    const isIgnoredInterface = rules.ignoredInterfaces.some(ignored => 
      interfaceNameLower.includes(ignored)
    );
    if (isIgnoredInterface) {
      continue; // Sări peste interfețele ignorate
    }
    
    const interfaces = networkInterfaces[interfaceName];
    for (const iface of interfaces) {
      if ((iface.family === 'IPv4' || iface.family === 4) && !iface.internal) {
        const address = iface.address;
        // Verifică dacă nu este un IP ignorat (folosim regulile cache-uite)
        const shouldIgnore = rules.ignoredPrefixes.some(prefix => address.startsWith(prefix));
        if (!shouldIgnore) {
          // Verifică dacă este WiFi (folosim regulile cache-uite, deja lowercase)
          const isWiFi = rules.wifiKeywords.some(keyword => 
            interfaceNameLower.includes(keyword)
          );
          
          if (isWiFi) {
            wifiIPs.push({ address, interfaceName });
          } else {
            validIPs.push({ address, interfaceName });
          }
        }
      }
    }
  }
  
  // Prioritizează IP-urile WiFi
  if (wifiIPs.length > 0) {
    const selected = wifiIPs[0];
    if (process.env.SUPPRESS_IP_LOG !== 'true') {
      console.log(`[getNetworkIP] IP WiFi detectat: ${selected.address} (interfață: ${selected.interfaceName})`);
    }
    return selected.address;
  }
  
  // Dacă nu găsește WiFi, folosește primul IP valid
  if (validIPs.length > 0) {
    const selected = validIPs[0];
    if (process.env.SUPPRESS_IP_LOG !== 'true') {
      console.log(`[getNetworkIP] IP rețea detectat: ${selected.address} (interfață: ${selected.interfaceName})`);
    }
    return selected.address;
  }
  
  // Dacă nu găsește IP valid, returnează localhost
  console.warn('[getNetworkIP] NU s-a găsit IP WiFi valid, folosind localhost');
  return 'localhost';
}

module.exports = { getNetworkIP };

