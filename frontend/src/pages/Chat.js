import React, { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { SocketContext } from '../context/SocketContext';
import { chatAPI } from '../utils/api';
import Loading from '../components/Loading';
import '../styles/Chat.css';

const Chat = () => {
  const { partnerId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [partner, setPartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [canSend, setCanSend] = useState(true);
  const [restrictionReason, setRestrictionReason] = useState('');

  const messagesContainerRef = useRef(null);
  const currentUserId = user?._id || user?.id;

  useEffect(() => {
    let active = true;
    const loadConversation = async () => {
      try {
        setLoading(true);
        const { data } = await chatAPI.getConversation(partnerId);
        if (!active) return;
        setPartner(data.partner);
        setMessages(data.messages || []);
        setCanSend(data.canSend !== false);
        setRestrictionReason(data.restrictionReason || '');
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || 'Unable to load chat.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadConversation();
    return () => {
      active = false;
    };
  }, [partnerId]);

  useEffect(() => {
    if (!socket || !partnerId) return;

    socket.emit('join_chat', { partnerId });

    const handleReceive = (incoming) => {
      const senderId = String(incoming.sender?._id || incoming.sender);
      const receiverId = String(incoming.receiver);
      const isThisChat =
        (senderId === String(partnerId) && receiverId === String(currentUserId)) ||
        (senderId === String(currentUserId) && receiverId === String(partnerId));

      if (!isThisChat) return;

      setMessages((prev) => {
        if (prev.some((m) => m._id === incoming._id)) return prev;
        return [...prev, incoming];
      });

      if (senderId === String(partnerId)) {
        socket.emit('mark_read', { partnerId });
      }
    };

    const handleMessagesRead = ({ readerId }) => {
      if (String(readerId) !== String(partnerId)) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m.sender?._id || m.sender) === String(currentUserId)
            ? { ...m, read: true }
            : m
        )
      );
    };

    socket.on('receive_message', handleReceive);
    socket.on('messages_read', handleMessagesRead);

    return () => {
      socket.emit('leave_chat', { partnerId });
      socket.off('receive_message', handleReceive);
      socket.off('messages_read', handleMessagesRead);
    };
  }, [socket, partnerId, currentUserId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages]);

  const isSendBlocked = messages.length === 0 && !canSend;

  const handleSend = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !socket || sending || isSendBlocked) return;

    setSending(true);
    socket.emit('send_message', { receiverId: partnerId, text: trimmed }, (ack) => {
      setSending(false);
      if (ack?.ok) {
        setText('');
      } else {
        setError(ack?.error || 'Failed to send message');
      }
    });
  };

  if (loading) return <Loading />;

  return (
    <div className="chat-page-container">
      <div className="chat-card">
        <div className="chat-header">
          <div className="chat-header-left">
            <button type="button" className="chat-back-btn" onClick={() => navigate(-1)}>
              ← Back
            </button>
            <div className="chat-partner-avatar">
              {partner?.name?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div>
              <h2 className="chat-partner-name">{partner?.name || 'User'}</h2>
              <span className="chat-partner-role">{partner?.role}</span>
            </div>
          </div>

          {partner?.phoneNo && (
            <a href={`tel:${partner.phoneNo}`} className="chat-call-btn">
              📞 {partner.phoneNo}
            </a>
          )}
        </div>

        {error && <div className="chat-error">{error}</div>}

        <div className="chat-messages" ref={messagesContainerRef}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              <span>💬</span>
              <p>No messages yet. Say hello to {partner?.name || 'start the conversation'}!</p>
            </div>
          ) : (
            messages.map((msg) => {
              const senderId = String(msg.sender?._id || msg.sender);
              const isMine = senderId === String(currentUserId);
              return (
                <div
                  key={msg._id}
                  className={`chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}
                >
                  <div className="chat-bubble">
                    <p className="chat-text">{msg.text}</p>
                    <div className="chat-meta">
                      <span className="chat-time">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && (
                        <span
                          className={`chat-ticks ${msg.read ? 'seen' : 'sent'}`}
                          title={msg.read ? 'Seen' : 'Delivered'}
                          aria-label={msg.read ? 'Seen' : 'Delivered'}
                        >
                          ✓✓
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isSendBlocked ? (
          <div className="chat-error" style={{ textAlign: 'center', margin: '12px 16px' }}>
            {restrictionReason || 'Waiting for the recipient to start the conversation.'}
          </div>
        ) : (
          <form className="chat-input-form" onSubmit={handleSend}>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message ${partner?.name || ''}...`}
              maxLength={2000}
            />
            <button type="submit" disabled={!text.trim() || sending || !socket}>
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default Chat;
