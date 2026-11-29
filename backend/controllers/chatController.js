const Message = require('../models/Message');
const User = require('../models/User');

/**
 * Get chat history between the logged-in user and a partner user.
 */
exports.getConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { partnerId } = req.params;

    const partner = await User.findById(partnerId).select('name role phoneNo email');
    if (!partner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const roomId = Message.getRoomId(userId, partnerId);

    // Mark messages sent by the partner to the current user as read
    await Message.updateMany(
      { roomId, sender: partnerId, receiver: userId, read: false },
      { $set: { read: true } }
    );

    const messages = await Message.find({ roomId })
      .sort({ createdAt: 1 })
      .populate('sender', 'name role')
      .lean();

    res.status(200).json({ partner, messages });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load messages', error: error.message });
  }
};
