const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Donor = require('./models/Donor');
const Request = require('./models/Request');
const Message = require('./models/Message');
const Notification = require('./models/Notification');

/**
 * Initialize Socket.io server with JWT authentication, 1-on-1 chat rooms,
 * and real-time notification delivery.
 * @param {import('http').Server} httpServer
 */
const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PATCH'],
    },
  });

  // Authenticate every socket connection via JWT
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token missing'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('name role');
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = {
        id: String(user._id),
        name: user.name,
        role: user.role,
      };
      next();
    } catch (error) {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    // Personal room for real-time notifications
    socket.join(`user:${userId}`);

    socket.on('join_chat', ({ partnerId }) => {
      if (!partnerId) return;
      const roomId = Message.getRoomId(userId, partnerId);
      socket.join(roomId);
    });

    socket.on('leave_chat', ({ partnerId }) => {
      if (!partnerId) return;
      const roomId = Message.getRoomId(userId, partnerId);
      socket.leave(roomId);
    });

    socket.on('mark_read', async ({ partnerId }) => {
      try {
        if (!partnerId) return;
        const roomId = Message.getRoomId(userId, partnerId);
        const result = await Message.updateMany(
          { roomId, sender: partnerId, receiver: userId, read: false },
          { $set: { read: true } }
        );
        if (result.modifiedCount > 0) {
          io.to(roomId).emit('messages_read', { roomId, readerId: String(userId) });
        }
      } catch (error) {
        console.error('Socket mark_read error:', error);
      }
    });

    socket.on('send_message', async ({ receiverId, text }, callback) => {
      try {
        const trimmed = typeof text === 'string' ? text.trim() : '';
        if (!receiverId || !trimmed) {
          if (callback) callback({ ok: false, error: 'Receiver and message are required' });
          return;
        }

        const receiver = await User.findById(receiverId).select('role');
        if (!receiver) {
          if (callback) callback({ ok: false, error: 'Recipient user not found' });
          return;
        }

        const roomId = Message.getRoomId(userId, receiverId);
        const existingCount = await Message.countDocuments({ roomId });

        if (existingCount === 0) {
          if (socket.user.role === 'donor' && receiver.role === 'recipient') {
            if (callback) {
              callback({
                ok: false,
                error: 'Only the recipient can initiate the first message. Please wait for the recipient to message you first.',
              });
            }
            return;
          }

          if (socket.user.role === 'recipient' && receiver.role === 'donor') {
            const donorProfile = await Donor.findOne({ userId: receiverId }).select(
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
              if (callback) {
                callback({
                  ok: false,
                  error: 'You can only initiate chat with donors matched to your blood requests.',
                });
              }
              return;
            }
          }
        }

        const messageDoc = await Message.create({
          roomId,
          sender: userId,
          receiver: receiverId,
          text: trimmed,
        });

        const populatedMessage = await Message.findById(messageDoc._id)
          .populate('sender', 'name role')
          .lean();

        // Broadcast to both participants in the chat room
        io.to(roomId).emit('receive_message', populatedMessage);

        // Create and emit a real-time notification to the receiver
        const preview = trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
        const notification = await Notification.create({
          user: receiverId,
          sender: userId,
          senderName: socket.user.name,
          type: 'new_message',
          title: `${socket.user.name} sent you a message`,
          message: preview,
          link: `/chat/${userId}`,
        });

        io.to(`user:${receiverId}`).emit('new_notification', notification);

        if (callback) callback({ ok: true, message: populatedMessage });
      } catch (error) {
        console.error('Socket send_message error:', error);
        if (callback) callback({ ok: false, error: 'Failed to send message' });
      }
    });
  });

  return io;
};

module.exports = initSocket;
