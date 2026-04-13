'use client';

import { useState, useEffect, useRef, useCallback, FormEvent } from 'react';
import { Conversation, Message } from '@/types';
import { messagesApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import MessageBubble from './MessageBubble';
import Avatar from './Avatar';
import CallModal from './CallModal';
import { playMessageSound } from '@/lib/sounds';

interface ChatWindowProps {
  conversation: Conversation;
  onBack?: () => void;
  onInfoToggle?: () => void;
  showInfo?: boolean;
  onMessagesChange?: (msgs: Message[]) => void;
}

export default function ChatWindow({ conversation, onBack, onInfoToggle, showInfo, onMessagesChange }: ChatWindowProps) {
  const { user: me } = useAuth();
  const { socket, onlineUsers } = useSocket();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const [callType, setCallType] = useState<'audio' | 'video' | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isGroup = conversation.isGroup;
  const otherParticipant = !isGroup
    ? conversation.participants.find(p => p.user.id !== me?.id)?.user
    : null;
  const isOtherOnline = otherParticipant ? onlineUsers.includes(otherParticipant.id) : false;

  const convName = isGroup
    ? (conversation.groupName || 'Group')
    : (otherParticipant?.name || 'Unknown');

  const convSubtitle = isGroup
    ? `${conversation.participants.length} members`
    : isOtherOnline ? 'Online' : 'Offline';

  // Load messages
  useEffect(() => {
    setLoading(true);
    messagesApi.getByConversation(conversation.id)
      .then(setMessages).catch(console.error).finally(() => setLoading(false));
  }, [conversation.id]);

  // Socket
  useEffect(() => {
    if (!socket) return;
    socket.emit('join-conversation', conversation.id);
    // Mark existing unread messages as read when conversation opens
    socket.emit('messages-read', { conversationId: conversation.id });

    const handleNewMessage = (msg: Message) => {
      if (msg.conversationId === conversation.id) {
        setMessages(prev => {
          if (prev.some(m => m.id === msg.id)) return prev;
          if (msg.senderId !== me?.id) {
            playMessageSound();
            // Confirm delivery + mark as read immediately (conversation is open)
            socket.emit('message-delivered', { messageId: msg.id });
            socket.emit('messages-read', { conversationId: conversation.id });
          }
          return [...prev, msg];
        });
      }
    };
    const handleTyping = ({ userId, isTyping }: { userId: string; isTyping: boolean }) => {
      setTypingUsers(prev => {
        const next = new Set(prev);
        isTyping ? next.add(userId) : next.delete(userId);
        return next;
      });
    };
    // Status updates from the other side
    const handleMessageStatus = ({ messageId, deliveredAt }: { messageId: string; deliveredAt: string }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, deliveredAt } : m));
    };
    const handleMessagesStatus = ({ messageIds, readAt }: { messageIds: string[]; readAt: string }) => {
      const ids = new Set(messageIds);
      setMessages(prev => prev.map(m => ids.has(m.id) ? { ...m, readAt, deliveredAt: m.deliveredAt ?? readAt } : m));
    };

    socket.on('new-message', handleNewMessage);
    socket.on('user-typing', handleTyping);
    socket.on('message-status', handleMessageStatus);
    socket.on('messages-status', handleMessagesStatus);
    return () => {
      socket.off('new-message', handleNewMessage);
      socket.off('user-typing', handleTyping);
      socket.off('message-status', handleMessageStatus);
      socket.off('messages-status', handleMessagesStatus);
    };
  }, [socket, conversation.id, me?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    onMessagesChange?.(messages);
  }, [messages]);

  const emitTyping = useCallback((isTyping: boolean) => {
    socket?.emit('typing', { conversationId: conversation.id, isTyping });
  }, [socket, conversation.id]);

  function handleInputChange(value: string) {
    setInput(value);
    emitTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTyping(false), 1500);
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    setSending(true);
    emitTyping(false);
    try {
      const msg = await messagesApi.send(conversation.id, input.trim());
      setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
      setInput('');
      socket?.emit('send-message', msg);
    } catch (err) {
      console.error('Failed to send:', err);
    } finally {
      setSending(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSending(true);
    try {
      const msg = await messagesApi.sendFile(conversation.id, file);
      setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
      socket?.emit('send-message', msg);
    } catch (err) {
      console.error('Failed to upload:', err);
    } finally {
      setSending(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  if (!isGroup && !otherParticipant) return null;

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-3 md:px-5 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {onBack && (
            <button onClick={onBack} className="md:hidden p-1.5 -ml-1 text-gray-500 hover:text-blue-600 rounded-lg transition shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {isGroup ? (
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {convName.slice(0, 2).toUpperCase()}
            </div>
          ) : (
            <Avatar name={convName} size="md" online={isOtherOnline} />
          )}
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate">{convName}</p>
            <p className={`text-xs ${!isGroup && isOtherOnline ? 'text-green-500' : 'text-gray-400'}`}>
              {convSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!isGroup && (
            <>
              <button onClick={() => setCallType('audio')} title="Audio call"
                className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </button>
              <button onClick={() => setCallType('video')} title="Video call"
                className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            </>
          )}
          {onInfoToggle && (
            <button onClick={onInfoToggle} title={showInfo ? 'Hide info' : 'Show info'}
              className={`p-2 rounded-xl transition ${showInfo ? 'bg-blue-50 text-blue-600' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-50'}`}>
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 scrollbar-thin">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-gray-400 text-sm">No messages yet. Say hello!</p>
          </div>
        ) : (
          <>
            {messages.map(msg => (
              <MessageBubble key={msg.id} message={msg} isOwn={msg.senderId === me?.id} />
            ))}
            {typingUsers.size > 0 && (
              <div className="flex justify-start mb-2">
                <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-4 py-2.5 shadow-sm">
                  <div className="flex gap-1 items-center">
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-100 px-3 md:px-4 py-3">
        <form onSubmit={handleSend} className="flex items-center gap-2">
          {/* File upload */}
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload}
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar" />
          <button type="button" onClick={() => fileInputRef.current?.click()}
            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition shrink-0"
            title="Attach file">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </button>

          <input
            type="text"
            value={input}
            onChange={e => handleInputChange(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 bg-gray-100 rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
            disabled={sending}
          />

          <button type="submit" disabled={!input.trim() || sending}
            className="w-10 h-10 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 text-white rounded-2xl flex items-center justify-center transition shrink-0">
            {sending ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            )}
          </button>
        </form>
      </div>

      {/* Call Modal */}
      {callType && otherParticipant && (
        <CallModal
          callType={callType}
          targetUserId={otherParticipant.id}
          targetUserName={otherParticipant.name}
          conversationId={conversation.id}
          mode="outgoing"
          onClose={() => setCallType(null)}
          onCallLogged={msg => setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg])}
        />
      )}
    </div>
  );
}
