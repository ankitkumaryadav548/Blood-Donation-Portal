const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    roomId: {
      type: String,
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    read: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

/**
 * Build a deterministic room ID for any two users regardless of order.
 */
messageSchema.statics.getRoomId = function (userIdA, userIdB) {
  return [String(userIdA), String(userIdB)].sort().join('_');
};

module.exports = mongoose.model('Message', messageSchema);
