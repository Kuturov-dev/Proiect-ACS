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
uploadSchema.index({ filePath: 1 });

module.exports = mongoose.model('Upload', uploadSchema);
