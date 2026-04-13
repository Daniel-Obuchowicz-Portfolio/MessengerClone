'use client';

import { Message } from '@/types';
import { format } from 'date-fns';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
}

function MessageStatus({ message }: { message: Message }) {
  if (!message.readAt && !message.deliveredAt) {
    // Sent (single checkmark)
    const title = `Sent ${format(new Date(message.createdAt), 'HH:mm')}`;
    return (
      <span title={title} className="shrink-0 ml-0.5">
        <svg className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </span>
    );
  }

  if (!message.readAt) {
    // Delivered (double checkmark gray)
    const title = `Delivered ${format(new Date(message.deliveredAt!), 'HH:mm')}`;
    return (
      <span title={title} className="shrink-0 ml-0.5 flex">
        <svg className="w-3.5 h-3.5 text-gray-400 -mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
        <svg className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </span>
    );
  }

  // Read (double checkmark blue)
  const title = `Read ${format(new Date(message.readAt), 'HH:mm')}`;
  return (
    <span title={title} className="shrink-0 ml-0.5 flex">
      <svg className="w-3.5 h-3.5 text-blue-400 -mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
      <svg className="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
}

function formatDuration(s: number) {
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}:${String(s % 60).padStart(2, '0')}` : `0:${String(s).padStart(2, '0')}`;
}

export default function MessageBubble({ message, isOwn }: MessageBubbleProps) {
  const time = format(new Date(message.createdAt), 'HH:mm');

  // ── CALL ──────────────────────────────────────────────────────────────────
  if (message.type === 'CALL') {
    const isMissed = message.callStatus === 'MISSED' || message.callStatus === 'DECLINED';
    const isVideo = message.callType === 'video';
    return (
      <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-2`}>
        <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl max-w-xs border ${
          isMissed ? 'bg-red-50 border-red-100 text-red-700' : 'bg-gray-100 border-gray-100 text-gray-700'
        }`}>
          <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isMissed ? 'bg-red-100' : 'bg-blue-100'}`}>
            {isVideo ? (
              <svg className={`w-4 h-4 ${isMissed ? 'text-red-500' : 'text-blue-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            ) : (
              <svg className={`w-4 h-4 ${isMissed ? 'text-red-500' : 'text-blue-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            )}
          </div>
          <div>
            <p className="text-sm font-medium">{message.content}</p>
            {message.callDuration != null && message.callDuration > 0 && (
              <p className="text-xs opacity-60">{formatDuration(message.callDuration)}</p>
            )}
          </div>
          <span className="text-xs opacity-50 ml-1 shrink-0">{time}</span>
        </div>
      </div>
    );
  }

  // ── IMAGE ─────────────────────────────────────────────────────────────────
  if (message.type === 'IMAGE' && message.fileUrl) {
    return (
      <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-1`}>
        <div className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
          <a href={`${API_URL}${message.fileUrl}`} target="_blank" rel="noreferrer"
            className="block rounded-2xl overflow-hidden border border-gray-200 hover:opacity-95 transition">
            <img src={`${API_URL}${message.fileUrl}`} alt={message.fileName || 'Image'}
              className="max-w-[240px] max-h-[320px] object-cover" />
          </a>
          <div className="flex items-center gap-1 mt-1 px-1">
            <span className="text-xs text-gray-400">{time}</span>
            {isOwn && <MessageStatus message={message} />}
          </div>
        </div>
      </div>
    );
  }

  // ── FILE ──────────────────────────────────────────────────────────────────
  if (message.type === 'FILE' && message.fileUrl) {
    return (
      <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-1`}>
        <div className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
          <a href={`${API_URL}${message.fileUrl}`} target="_blank" rel="noreferrer"
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl border transition hover:opacity-90 max-w-xs ${
              isOwn ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-200 text-gray-800'
            }`}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOwn ? 'bg-blue-500' : 'bg-blue-50'}`}>
              <svg className={`w-5 h-5 ${isOwn ? 'text-white' : 'text-blue-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{message.fileName}</p>
              <p className={`text-xs ${isOwn ? 'text-blue-200' : 'text-gray-400'}`}>
                {message.fileSize ? `${(message.fileSize / 1024).toFixed(0)} KB` : 'Download'}
              </p>
            </div>
          </a>
          <div className="flex items-center gap-1 mt-1 px-1">
            <span className="text-xs text-gray-400">{time}</span>
            {isOwn && <MessageStatus message={message} />}
          </div>
        </div>
      </div>
    );
  }

  // ── TEXT ──────────────────────────────────────────────────────────────────
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-1`}>
      <div className={`max-w-xs lg:max-w-md flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
          isOwn
            ? 'bg-blue-600 text-white rounded-br-sm'
            : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm shadow-sm'
        }`}>
          {message.content}
        </div>
        <div className="flex items-center gap-1 mt-1 px-1">
          <span className="text-xs text-gray-400">{time}</span>
          {isOwn && <MessageStatus message={message} />}
        </div>
      </div>
    </div>
  );
}
