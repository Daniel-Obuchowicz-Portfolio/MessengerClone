'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { Conversation, User } from '@/types';
import Avatar from './Avatar';
import { format } from 'date-fns';

interface SidebarProps {
  conversations: Conversation[];
  users: User[];
  selectedConversationId: string | null;
  onSelectConversation: (conv: Conversation) => void;
  onStartConversation: (user: User) => void;
  loading: boolean;
  view: 'chats' | 'people';
  unreadCounts?: Record<string, number>;
}

export default function Sidebar({
  conversations, users, selectedConversationId,
  onSelectConversation, onStartConversation, loading, view, unreadCounts = {},
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const { user: me } = useAuth();
  const { onlineUsers } = useSocket();

  function getOtherUser(conv: Conversation) {
    return conv.participants.find(p => p.user.id !== me?.id)?.user;
  }

  function getConvName(conv: Conversation) {
    if (conv.isGroup) return conv.groupName || 'Group';
    return getOtherUser(conv)?.name || 'Unknown';
  }

  function getConvAvatar(conv: Conversation) {
    if (conv.isGroup) return null;
    return getOtherUser(conv);
  }

  function isOnline(conv: Conversation) {
    if (conv.isGroup) return false;
    const other = getOtherUser(conv);
    return other ? onlineUsers.includes(other.id) : false;
  }

  const filteredConvs = conversations.filter(c =>
    getConvName(c).toLowerCase().includes(search.toLowerCase())
  );

  const filteredUsers = users.filter(u =>
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <aside className="w-full md:w-72 bg-white border-r border-gray-100 flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <h2 className="text-xl font-bold text-gray-900 mb-3">
          {view === 'chats' ? 'Chats' : 'People'}
        </h2>
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={view === 'chats' ? 'Search conversations...' : 'Search people...'}
            className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {loading ? (
          <div className="flex items-center justify-center h-24">
            <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : view === 'chats' ? (
          filteredConvs.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-gray-400 text-sm">{search ? 'No results' : 'No conversations yet.'}</p>
            </div>
          ) : (
            filteredConvs.map(conv => {
              const name = getConvName(conv);
              const avatarUser = getConvAvatar(conv);
              const lastMsg = conv.messages[0];
              const selected = conv.id === selectedConversationId;
              const online = isOnline(conv);
              const unread = unreadCounts[conv.id] || 0;

              return (
                <button
                  key={conv.id}
                  onClick={() => onSelectConversation(conv)}
                  className={`w-full px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition ${selected ? 'bg-blue-50 border-r-2 border-r-blue-500' : ''}`}
                >
                  {conv.isGroup ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-white text-sm font-bold shrink-0">
                      {name.slice(0, 2).toUpperCase()}
                    </div>
                  ) : (
                    <Avatar name={name} size="md" online={online} />
                  )}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-center justify-between">
                      <span className={`font-semibold text-sm truncate ${unread > 0 ? 'text-gray-900' : 'text-gray-900'}`}>{name}</span>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {lastMsg && (
                          <span className={`text-xs ${unread > 0 ? 'text-blue-600 font-medium' : 'text-gray-400'}`}>
                            {format(new Date(lastMsg.createdAt), 'HH:mm')}
                          </span>
                        )}
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 bg-blue-600 text-white text-[11px] font-bold rounded-full flex items-center justify-center">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className={`text-xs truncate mt-0.5 ${unread > 0 ? 'text-gray-800 font-medium' : 'text-gray-500'}`}>
                      {lastMsg
                        ? lastMsg.type === 'IMAGE' ? 'Photo'
                          : lastMsg.type === 'FILE' ? lastMsg.fileName || 'File'
                          : lastMsg.type === 'CALL' ? lastMsg.content
                          : (lastMsg.senderId === me?.id ? 'You: ' : '') + lastMsg.content
                        : 'No messages yet'}
                    </p>
                  </div>
                </button>
              );
            })
          )
        ) : (
          // People tab
          filteredUsers.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-gray-400 text-sm">{search ? 'No results' : 'No other users found.'}</p>
            </div>
          ) : (
            filteredUsers.map(u => {
              const online = onlineUsers.includes(u.id);
              return (
                <button
                  key={u.id}
                  onClick={() => onStartConversation(u)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition"
                >
                  <Avatar name={u.name} size="md" online={online} />
                  <div className="flex-1 min-w-0 text-left">
                    <p className="font-semibold text-gray-900 text-sm">{u.name}</p>
                    <p className={`text-xs mt-0.5 ${online ? 'text-green-500' : 'text-gray-400'}`}>
                      {online ? 'Online' : 'Offline'}
                    </p>
                  </div>
                  <svg className="w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              );
            })
          )
        )}
      </div>
    </aside>
  );
}
