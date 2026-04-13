import { Server as HttpServer } from 'http';
import { Server as HttpsServer } from 'https';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { PrismaClient, MessageType, CallStatus } from '@prisma/client';

const prisma = new PrismaClient();
const onlineUsers = new Map<string, string>(); // userId -> socketId

interface AuthSocket extends Socket {
  userId?: string;
}

// Active calls: callId -> { callerId, receiverId, callType, startTime }
const activeCalls = new Map<string, { callerId: string; receiverId: string; callType: string; startTime: number }>();

export function initSocket(httpServer: HttpServer | HttpsServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: true, methods: ['GET', 'POST'], credentials: true },
  });

  io.use((socket: AuthSocket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication error: no token'));
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
      socket.userId = payload.userId;
      next();
    } catch {
      next(new Error('Authentication error: invalid token'));
    }
  });

  io.on('connection', async (socket: AuthSocket) => {
    const userId = socket.userId!;
    onlineUsers.set(userId, socket.id);
    io.emit('user-status', { userId, online: true });
    socket.emit('online-users', Array.from(onlineUsers.keys()));

    // Auto-join all conversation rooms so user receives messages even when
    // a different conversation is open (needed for sidebar live updates)
    try {
      const participations = await prisma.conversationParticipant.findMany({
        where: { userId },
        select: { conversationId: true },
      });
      for (const { conversationId } of participations) {
        socket.join(`conv:${conversationId}`);
      }
    } catch { /* non-critical */ }

    // ── Chat ──────────────────────────────────────────────────────────────────
    socket.on('join-conversation', (conversationId: string) => {
      socket.join(`conv:${conversationId}`);
    });

    socket.on('send-message', (message: {
      id: string; content: string; senderId: string;
      conversationId: string; createdAt: string;
      sender: { id: string; name: string; email: string };
      type?: string;
    }) => {
      io.to(`conv:${message.conversationId}`).emit('new-message', message);
    });

    socket.on('typing', ({ conversationId, isTyping }: { conversationId: string; isTyping: boolean }) => {
      socket.to(`conv:${conversationId}`).emit('user-typing', { userId, isTyping });
    });

    // ── Calling ───────────────────────────────────────────────────────────────
    socket.on('call-user', ({ targetUserId, callerName, callType, conversationId }: {
      targetUserId: string; callerName: string; callType: 'audio' | 'video'; conversationId?: string;
    }) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (!targetSocketId) {
        socket.emit('call-rejected', { reason: 'User is offline' });
        return;
      }
      // Store call start info
      const callId = `${userId}-${targetUserId}`;
      activeCalls.set(callId, { callerId: userId, receiverId: targetUserId, callType, startTime: Date.now() });
      socket.data.pendingCallConvId = conversationId;
      socket.data.pendingCallTarget = targetUserId;
      socket.data.pendingCallType = callType;

      io.to(targetSocketId).emit('incoming-call', { callerId: userId, callerName, callType, conversationId });
    });

    socket.on('accept-call', ({ callerId }: { callerId: string }) => {
      const callerSocketId = onlineUsers.get(callerId);
      if (callerSocketId) {
        io.to(callerSocketId).emit('call-accepted', { accepterId: userId });
      }
    });

    socket.on('reject-call', ({ callerId, conversationId }: { callerId: string; conversationId?: string }) => {
      const callerSocketId = onlineUsers.get(callerId);
      if (callerSocketId) {
        io.to(callerSocketId).emit('call-rejected', { reason: 'Call was rejected' });
      }
      activeCalls.delete(`${callerId}-${userId}`);
    });

    socket.on('end-call', ({ targetUserId, conversationId, duration }: {
      targetUserId: string; conversationId?: string; duration?: number;
    }) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (targetSocketId) io.to(targetSocketId).emit('call-ended');

      const callId = `${userId}-${targetUserId}`;
      const callId2 = `${targetUserId}-${userId}`;
      const call = activeCalls.get(callId) || activeCalls.get(callId2);

      activeCalls.delete(callId);
      activeCalls.delete(callId2);
    });

    socket.on('webrtc-offer', ({ targetUserId, offer }: { targetUserId: string; offer: { type: string; sdp?: string } }) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (targetSocketId) io.to(targetSocketId).emit('webrtc-offer', { callerId: userId, offer });
    });

    socket.on('webrtc-answer', ({ targetUserId, answer }: { targetUserId: string; answer: { type: string; sdp?: string } }) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (targetSocketId) io.to(targetSocketId).emit('webrtc-answer', { answer });
    });

    socket.on('ice-candidate', ({ targetUserId, candidate }: { targetUserId: string; candidate: object }) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (targetSocketId) io.to(targetSocketId).emit('ice-candidate', { candidate });
    });

    // ── Read receipts ─────────────────────────────────────────────────────────
    socket.on('message-delivered', async ({ messageId }: { messageId: string }) => {
      try {
        const now = new Date();
        const msg = await prisma.message.update({
          where: { id: messageId },
          data: { deliveredAt: now },
          select: { senderId: true },
        });
        const senderSocket = onlineUsers.get(msg.senderId);
        if (senderSocket) {
          io.to(senderSocket).emit('message-status', { messageId, deliveredAt: now.toISOString() });
        }
      } catch { /* non-critical */ }
    });

    socket.on('messages-read', async ({ conversationId }: { conversationId: string }) => {
      try {
        const now = new Date();
        const unread = await prisma.message.findMany({
          where: { conversationId, senderId: { not: userId }, readAt: null },
          select: { id: true, senderId: true },
        });
        if (unread.length === 0) return;
        await prisma.message.updateMany({
          where: { id: { in: unread.map(m => m.id) } },
          data: { readAt: now },
        });
        // Notify each sender
        const bySender = new Map<string, string[]>();
        for (const m of unread) {
          if (!bySender.has(m.senderId)) bySender.set(m.senderId, []);
          bySender.get(m.senderId)!.push(m.id);
        }
        for (const [senderId, ids] of bySender) {
          const senderSocket = onlineUsers.get(senderId);
          if (senderSocket) {
            io.to(senderSocket).emit('messages-status', { messageIds: ids, readAt: now.toISOString() });
          }
        }
      } catch { /* non-critical */ }
    });

    // ── Disconnect ────────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      onlineUsers.delete(userId);
      io.emit('user-status', { userId, online: false });
    });
  });

  return io;
}

async function logCall(
  conversationId: string,
  senderId: string,
  callType: string,
  status: 'COMPLETED' | 'MISSED' | 'DECLINED',
  duration: number,
) {
  try {
    const labels: Record<string, string> = {
      COMPLETED: duration > 0
        ? `${callType === 'video' ? 'Video' : 'Audio'} call · ${formatDur(duration)}`
        : `${callType === 'video' ? 'Video' : 'Audio'} call`,
      MISSED: `Missed ${callType} call`,
      DECLINED: `Declined ${callType} call`,
    };
    const msg = await prisma.message.create({
      data: {
        content: labels[status],
        type: MessageType.CALL,
        senderId,
        conversationId,
        callType,
        callDuration: duration || null,
        callStatus: status as CallStatus,
      },
      include: { sender: { select: { id: true, name: true, email: true, avatar: true } } },
    });
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    // Broadcast to conv room
    // (io not in scope here, so clients will fetch on next load — acceptable)
    return msg;
  } catch (err) {
    console.error('logCall error:', err);
  }
}

function formatDur(s: number) {
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}:${String(s % 60).padStart(2, '0')}` : `0:${String(s).padStart(2, '0')}`;
}
