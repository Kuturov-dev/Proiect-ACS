// Centralized API configuration for mobile device support
// Detects the hostname dynamically so the app works on mobile devices
// connected to the same network

const hostname = window.location.hostname;
const API_PORT = process.env.REACT_APP_API_PORT || '5000';

// Use environment variable if set, otherwise detect hostname dynamically
export const API_URL = process.env.REACT_APP_API_URL || `http://${hostname}:${API_PORT}/api`;
export const BASE_URL = process.env.REACT_APP_BASE_URL || `http://${hostname}:${API_PORT}`;
