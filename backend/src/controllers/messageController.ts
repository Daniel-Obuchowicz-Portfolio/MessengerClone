import { Response } from 'express';
import { PrismaClient, MessageType, CallStatus } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

const MSG_INCLUDE = {
  sender: { select: { id: true, name: true, email: true, avatar: true } },
};

// GET /messages/:conversationId
export async function getMessages(req: AuthRequest, res: Response): Promise<void> {
  const { conversationId } = req.params;

  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: req.userId },
    });
    if (!participant) { res.status(403).json({ error: 'Access denied' }); return; }

    const messages = await prisma.message.findMany({
      where: { conversationId },
      include: MSG_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });

    res.json(messages);
  } catch (err) {
    console.error('getMessages error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /messages — send text message
export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  const { conversationId, content } = req.body;

  if (!conversationId || !content?.trim()) {
    res.status(400).json({ error: 'conversationId and content are required' });
    return;
  }

  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: req.userId },
    });
    if (!participant) { res.status(403).json({ error: 'Access denied' }); return; }

    const message = await prisma.message.create({
      data: { content: content.trim(), senderId: req.userId!, conversationId, type: 'TEXT' },
      include: MSG_INCLUDE,
    });

    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.status(201).json(message);
  } catch (err) {
    console.error('sendMessage error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /messages/upload — send file/image message
export async function sendFileMessage(req: AuthRequest, res: Response): Promise<void> {
  const { conversationId } = req.body;
  const file = req.file;

  if (!conversationId || !file) {
    res.status(400).json({ error: 'conversationId and file are required' });
    return;
  }

  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: req.userId },
    });
    if (!participant) { res.status(403).json({ error: 'Access denied' }); return; }

    const isImage = file.mimetype.startsWith('image/');
    const fileUrl = `/uploads/${file.filename}`;

    const message = await prisma.message.create({
      data: {
        content: file.originalname,
        type: isImage ? MessageType.IMAGE : MessageType.FILE,
        senderId: req.userId!,
        conversationId,
        fileUrl,
        fileName: file.originalname,
        fileSize: file.size,
      },
      include: MSG_INCLUDE,
    });

    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.status(201).json(message);
  } catch (err) {
    console.error('sendFileMessage error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /messages/call — log a call as a message
export async function logCallMessage(req: AuthRequest, res: Response): Promise<void> {
  const { conversationId, callType, callDuration, callStatus } = req.body;

  if (!conversationId || !callType || !callStatus) {
    res.status(400).json({ error: 'conversationId, callType and callStatus are required' });
    return;
  }

  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: req.userId },
    });
    if (!participant) { res.status(403).json({ error: 'Access denied' }); return; }

    const statusLabel: Record<string, string> = {
      COMPLETED: callDuration ? `${callType === 'video' ? 'Video' : 'Audio'} call · ${formatDuration(callDuration)}` : `${callType === 'video' ? 'Video' : 'Audio'} call`,
      MISSED: `Missed ${callType} call`,
      DECLINED: `Declined ${callType} call`,
    };

    const message = await prisma.message.create({
      data: {
        content: statusLabel[callStatus] || `${callType} call`,
        type: MessageType.CALL,
        senderId: req.userId!,
        conversationId,
        callType,
        callDuration: callDuration || null,
        callStatus: callStatus as CallStatus,
      },
      include: MSG_INCLUDE,
    });

    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.status(201).json(message);
  } catch (err) {
    console.error('logCallMessage error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `0:${String(s).padStart(2, '0')}`;
}
