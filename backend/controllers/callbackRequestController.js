const CallbackRequest = require('../models/CallbackRequest');

exports.createCallbackRequest = async (req, res) => {
    try {
        const { name, phone, message } = req.body;
        if (!name || !phone) {
            return res.status(400).json({ message: 'Name and phone number are required.' });
        }
        const callbackRequest = await CallbackRequest.create({ name, phone, message });
        res.status(201).json({ message: 'Callback request received.', callbackRequest });
    } catch (error) {
        console.error('Error creating callback request:', error);
        res.status(500).json({ message: 'Failed to submit callback request.' });
    }
};

exports.createSupportTicket = async (req, res) => {
    try {
        const { category, subject, message, phone, email, name } = req.body;
        const resolvedName = (name || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || req.user?.BusinessName || '').trim();
        const resolvedPhone = (phone || req.user?.phone || '').trim();
        const resolvedEmail = (email || req.user?.email || '').trim();

        if (!resolvedName || !resolvedPhone || !subject?.trim() || !message?.trim()) {
            return res.status(400).json({ message: 'Name, phone number, subject, and message are required.' });
        }

        const ticket = await CallbackRequest.create({
            userId: req.user._id,
            role: req.user.role || 'guest',
            name: resolvedName,
            email: resolvedEmail,
            phone: resolvedPhone,
            category: category?.trim() || 'general',
            subject: subject.trim(),
            message: message.trim(),
        });

        res.status(201).json({ message: 'Support request submitted successfully.', ticket });
    } catch (error) {
        console.error('Error creating support ticket:', error);
        res.status(500).json({ message: 'Failed to submit support request.' });
    }
};

exports.getMySupportTickets = async (req, res) => {
    try {
        const tickets = await CallbackRequest.find({ userId: req.user._id }).sort({ createdAt: -1 });
        res.status(200).json({ tickets });
    } catch (error) {
        console.error('Error fetching user support tickets:', error);
        res.status(500).json({ message: 'Failed to fetch support requests.' });
    }
};

exports.getAllCallbackRequests = async (req, res) => {
    try {
        const callbackRequests = await CallbackRequest.find({}).sort({ createdAt: -1 });
        res.status(200).json(callbackRequests);
    } catch (error) {
        console.error('Error fetching callback requests:', error);
        res.status(500).json({ message: 'Failed to fetch callback requests.' });
    }
};
