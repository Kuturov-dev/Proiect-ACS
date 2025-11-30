// Script simplu pentru detectarea IP-ului rețelei
// Suprimă mesajele de log pentru output curat
process.env.SUPPRESS_IP_LOG = 'true';

const { getNetworkIP } = require('../utils/getNetworkIP');
const ip = getNetworkIP();

// Scrie doar IP-ul fără newline
process.stdout.write(ip);

