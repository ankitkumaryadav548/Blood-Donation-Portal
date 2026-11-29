const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const { authMiddleware } = require('../middleware/auth');

router.get('/:partnerId', authMiddleware, chatController.getConversation);

module.exports = router;
