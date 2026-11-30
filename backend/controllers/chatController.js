const Message = require('../models/Message');
const User = require('../models/User');
const Donor = require('../models/Donor');
const Request = require('../models/Request');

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
    const updateResult = await Message.updateMany(
      { roomId, sender: partnerId, receiver: userId, read: false },
      { $set: { read: true } }
    );

    if (updateResult.modifiedCount > 0) {
      const io = req.app.get('io');
      if (io) {
        io.to(roomId).emit('messages_read', { roomId, readerId: String(userId) });
      }
    }

    const messages = await Message.find({ roomId })
      .sort({ createdAt: 1 })
      .populate('sender', 'name role')
      .lean();

    let canSend = true;
    let restrictionReason = '';

    if (messages.length === 0) {
      if (req.user.role === 'donor' && partner.role === 'recipient') {
        canSend = false;
        restrictionReason =
          'Only the recipient can initiate the first message. Please wait for the recipient to message you first.';
      } else if (req.user.role === 'recipient' && partner.role === 'donor') {
        const donorProfile = await Donor.findOne({ userId: partnerId }).select(
          '_id bloodGroup availability'
        );
        const isMatched = donorProfile
          ? (await Request.exists({ userId, matchedDonors: donorProfile._id })) ||
            (donorProfile.availability === 'available' &&
              (await Request.exists({
                userId,
                status: 'pending',
                bloodGroupNeeded: donorProfile.bloodGroup,
              })))
          : false;
        if (!isMatched) {
          canSend = false;
          restrictionReason =
            'You can only initiate chat with donors matched to your blood requests.';
        }
      }
    }

    res.status(200).json({ partner, messages, canSend, restrictionReason });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load messages', error: error.message });
  }
};
