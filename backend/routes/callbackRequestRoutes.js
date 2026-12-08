const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const {
    createCallbackRequest,
    createSupportTicket,
    getMySupportTickets,
    getAllCallbackRequests,
} = require('../controllers/callbackRequestController');

router.post('/', createCallbackRequest);
router.post('/ticket', auth, createSupportTicket);
router.get('/my', auth, getMySupportTickets);

router.get('/', auth, (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Access denied.' });
    }
    next();
}, getAllCallbackRequests);

module.exports = router;
