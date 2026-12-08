const mongoose = require('mongoose');

const callbackRequestSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, default: null },
    role: {
        type: String,
        enum: ['guest', 'patient', 'doctor', 'retailer', 'admin'],
        default: 'guest',
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, default: '' },
    phone: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'general' },
    subject: { type: String, trim: true, default: '' },
    message: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['pending', 'contacted'], default: 'pending' },
    createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('CallbackRequest', callbackRequestSchema);
