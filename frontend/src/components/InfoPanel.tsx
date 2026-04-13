'use client';

import { useState } from 'react';
import { Conversation, Message } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import Avatar from './Avatar';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface InfoPanelProps {
  conversation: Conversation;
  messages: Message[];
  onClose: () => void;
}

type PanelTab = 'people' | 'media' | 'files';

export default function InfoPanel({ conversation, messages, onClose }: InfoPanelProps) {
  const [tab, setTab] = useState<PanelTab>('people');
  const { user: me } = useAuth();
  const { onlineUsers } = useSocket();

  const isGroup = conversation.isGroup;
  const otherUser = !isGroup
    ? conversation.participants.find(p => p.user.id !== me?.id)?.user
    : null;

  const images = messages.filter(m => m.type === 'IMAGE' && m.fileUrl);
  const files = messages.filter(m => m.type === 'FILE' && m.fileUrl);

  const title = isGroup ? (conversation.groupName || 'Group') : otherUser?.name || '';
  const subtitle = isGroup
    ? `${conversation.participants.length} members`
    : onlineUsers.includes(otherUser?.id || '') ? 'Online' : 'Offline';

  return (
    <aside className="hidden lg:flex w-72 shrink-0 bg-white border-l border-gray-100 flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
        <span className="font-semibold text-gray-800 text-sm">Details</span>
        <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded-lg transition">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Profile */}
      <div className="flex flex-col items-center py-6 px-4 border-b border-gray-100">
        {isGroup ? (
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-white text-xl font-bold mb-3">
            {title.slice(0, 2).toUpperCase()}
          </div>
        ) : (
          <div className="mb-3">
            <Avatar name={title} size="lg" online={onlineUsers.includes(otherUser?.id || '')} />
          </div>
        )}
        <p className="font-bold text-gray-900">{title}</p>
        <p className={`text-xs mt-1 ${!isGroup && onlineUsers.includes(otherUser?.id || '') ? 'text-green-500' : 'text-gray-400'}`}>
          {subtitle}
        </p>
        {!isGroup && otherUser && (
          <p className="text-xs text-gray-400 mt-0.5">{(otherUser as { email?: string }).email}</p>
        )}
        {!isGroup && (otherUser as { bio?: string | null })?.bio && (
          <p className="text-xs text-gray-500 text-center mt-2 px-2">{(otherUser as { bio?: string | null }).bio}</p>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-100">
        {(['people', 'media', 'files'] as PanelTab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-xs font-medium transition capitalize ${
              tab === t ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto scrollbar-thin p-3">
        {tab === 'people' && (
          <div className="space-y-1">
            {conversation.participants.map(p => {
              const online = onlineUsers.includes(p.user.id);
              return (
                <div key={p.id} className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-gray-50">
                  <Avatar name={p.user.name} size="sm" online={online} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {p.user.name}
                      {p.user.id === me?.id && <span className="text-gray-400 font-normal"> (you)</span>}
                    </p>
                    <p className={`text-xs ${online ? 'text-green-500' : 'text-gray-400'}`}>
                      {online ? 'Online' : 'Offline'}
                      {p.role === 'ADMIN' && <span className="ml-1.5 text-blue-500">· admin</span>}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'media' && (
          images.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-8">No media yet</p>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {images.map(m => (
                <a key={m.id} href={`${API_URL}${m.fileUrl}`} target="_blank" rel="noreferrer"
                  className="aspect-square rounded-lg overflow-hidden bg-gray-100 hover:opacity-90 transition">
                  <img src={`${API_URL}${m.fileUrl}`} alt={m.fileName || ''} className="w-full h-full object-cover" />
                </a>
              ))}
            </div>
          )
        )}

        {tab === 'files' && (
          files.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-8">No files yet</p>
          ) : (
            <div className="space-y-2">
              {files.map(m => (
                <a key={m.id} href={`${API_URL}${m.fileUrl}`} target="_blank" rel="noreferrer"
                  className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-gray-50 transition border border-gray-100">
                  <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-900 truncate">{m.fileName}</p>
                    <p className="text-xs text-gray-400">
                      {m.fileSize ? `${(m.fileSize / 1024).toFixed(0)} KB` : ''}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          )
        )}
      </div>
    </aside>
  );
}
