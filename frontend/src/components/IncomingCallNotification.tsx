'use client';

import { useEffect } from 'react';
import { IncomingCall } from '@/types';
import Avatar from './Avatar';
import { startRinging, stopRinging } from '@/lib/sounds';

interface IncomingCallNotificationProps {
  call: IncomingCall;
  onAccept: () => void;
  onReject: () => void;
}

export default function IncomingCallNotification({
  call,
  onAccept,
  onReject,
}: IncomingCallNotificationProps) {
  useEffect(() => {
    startRinging();
    return () => stopRinging();
  }, []);

  return (
    <div className="fixed top-6 right-6 z-50 bg-white rounded-2xl shadow-2xl border border-gray-200 p-5 w-80 animate-in slide-in-from-top-4">
      <div className="flex items-center gap-3 mb-4">
        <div className="relative">
          <Avatar name={call.callerName} size="md" />
          {/* Pulsing ring */}
          <span className="absolute -inset-1 rounded-full border-2 border-green-400 animate-ping" />
        </div>
        <div>
          <p className="font-semibold text-gray-900">{call.callerName}</p>
          <p className="text-sm text-gray-500">
            Incoming {call.callType} call
          </p>
        </div>
        <div className="ml-auto">
          {call.callType === 'video' ? (
            <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          ) : (
            <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
          )}
        </div>
      </div>

      <div className="flex gap-3">
        <button
          onClick={onReject}
          className="flex-1 py-2 bg-red-50 hover:bg-red-100 text-red-600 font-medium text-sm rounded-xl transition"
        >
          Decline
        </button>
        <button
          onClick={onAccept}
          className="flex-1 py-2 bg-green-500 hover:bg-green-600 text-white font-medium text-sm rounded-xl transition"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
