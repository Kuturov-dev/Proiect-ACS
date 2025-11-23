// backend/models/Event.js
const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  maxPhotos: {
    type: Number,
    default: 10
  },
  maxVideos: {
    type: Number,
    default: 3
  },
  status: {
    type: String,
    enum: ['upcoming', 'active', 'ended'],
    default: 'upcoming'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Verifică automat statusul evenimentului
eventSchema.methods.updateStatus = function() {
  const now = new Date();
  if (now < this.startDate) {
    this.status = 'upcoming';
  } else if (now >= this.startDate && now <= this.endDate) {
    this.status = 'active';
  } else {
    this.status = 'ended';
  }
  return this.save();
};

module.exports = mongoose.model('Event', eventSchema);

// ==========================================

// backend/models/Guest.js
const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  table: {
    type: String,
    required: true,
    trim: true
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  qrCode: {
    type: String,
    unique: true,
    required: true
  },
  qrType: {
    type: String,
    enum: ['individual', 'table'],
    default: 'individual'
  },
  uploadedPhotos: {
    type: Number,
    default: 0
  },
  uploadedVideos: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index pentru căutare rapidă după QR code
guestSchema.index({ qrCode: 1 });
guestSchema.index({ eventId: 1, table: 1 });

module.exports = mongoose.model('Guest', guestSchema);

// ==========================================

// backend/models/Upload.js
const mongoose = require('mongoose');

const uploadSchema = new mongoose.Schema({
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  guestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Guest',
    required: true
  },
  fileName: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  filePath: {
    type: String,
    required: true
  },
  fileType: {
    type: String,
    enum: ['photo', 'video'],
    required: true
  },
  mimeType: {
    type: String,
    required: true
  },
  fileSize: {
    type: Number,
    required: true
  },
  uploadedAt: {
    type: Date,
    default: Date.now
  },
  ipAddress: {
    type: String
  }
});

// Index pentru căutare rapidă
uploadSchema.index({ eventId: 1, uploadedAt: -1 });
uploadSchema.index({ guestId: 1 });

module.exports = mongoose.model('Upload', uploadSchema);