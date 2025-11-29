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
    required: true
    // Nu mai este unique pentru a permite același QR code pentru mai mulți invitați de la aceeași masă
  },
  qrType: {
    type: String,
    enum: ['individual', 'table', 'universal'],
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

// Index pentru căutare rapidă după QR code și masă
// Index compus pentru a permite același qrCode pentru invitații diferiți (pentru tipul 'table')
guestSchema.index({ qrCode: 1, eventId: 1 }, { unique: false });
guestSchema.index({ eventId: 1, table: 1 });
// Index pentru căutare rapidă după qrCode (pentru verificare) - NU este unique!
guestSchema.index({ qrCode: 1 }, { unique: false });

module.exports = mongoose.model('Guest', guestSchema);
