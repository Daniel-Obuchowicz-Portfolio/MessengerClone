'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { getSocket } from '@/lib/socket';
import { useAuth } from './AuthContext';

interface SocketContextValue {
  socket: Socket | null;
  onlineUsers: string[];
}

const SocketContext = createContext<SocketContextValue>({ socket: null, onlineUsers: [] });

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);

  useEffect(() => {
    if (!token) return;

    const s = getSocket();
    setSocket(s);

    s.on('online-users', (users: string[]) => setOnlineUsers(users));

    s.on('user-status', ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUsers((prev) =>
        online ? [...new Set([...prev, userId])] : prev.filter((id) => id !== userId)
      );
    });

    return () => {
      s.off('online-users');
      s.off('user-status');
    };
  }, [token]);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}
