import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

const CONV_INCLUDE = {
  participants: {
    include: {
      user: { select: { id: true, name: true, email: true, avatar: true, firstName: true, lastName: true } },
    },
  },
  messages: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
  },
};

// GET /conversations
export async function getConversations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { participants: { some: { userId: req.userId } } },
      include: CONV_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    res.json(conversations);
  } catch (err) {
    console.error('getConversations error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /conversations — create or get 1:1 conversation
export async function createConversation(req: AuthRequest, res: Response): Promise<void> {
  const { targetUserId } = req.body;
  const currentUserId = req.userId!;

  if (!targetUserId) { res.status(400).json({ error: 'targetUserId is required' }); return; }
  if (targetUserId === currentUserId) { res.status(400).json({ error: 'Cannot start conversation with yourself' }); return; }

  try {
    const existing = await prisma.conversation.findFirst({
      where: {
        isGroup: false,
        AND: [
          { participants: { some: { userId: currentUserId } } },
          { participants: { some: { userId: targetUserId } } },
        ],
      },
      include: CONV_INCLUDE,
    });

    if (existing) { res.json(existing); return; }

    const conversation = await prisma.conversation.create({
      data: {
        participants: {
          create: [{ userId: currentUserId }, { userId: targetUserId }],
        },
      },
      include: CONV_INCLUDE,
    });

    res.status(201).json(conversation);
  } catch (err) {
    console.error('createConversation error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /conversations/group — create group
export async function createGroup(req: AuthRequest, res: Response): Promise<void> {
  const { groupName, description, memberIds } = req.body;
  const currentUserId = req.userId!;

  if (!groupName?.trim()) { res.status(400).json({ error: 'groupName is required' }); return; }
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    res.status(400).json({ error: 'At least one member required' }); return;
  }

  try {
    const allIds = Array.from(new Set([currentUserId, ...memberIds]));
    const conversation = await prisma.conversation.create({
      data: {
        isGroup: true,
        groupName: groupName.trim(),
        description: description || null,
        participants: {
          create: allIds.map((uid: string) => ({
            userId: uid,
            role: uid === currentUserId ? 'ADMIN' : 'MEMBER',
          })),
        },
      },
      include: CONV_INCLUDE,
    });

    res.status(201).json(conversation);
  } catch (err) {
    console.error('createGroup error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /conversations/:id/members — add member to group
export async function addMember(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const { userId } = req.body;

  try {
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.isGroup) { res.status(404).json({ error: 'Group not found' }); return; }

    await prisma.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId: id, userId } },
      create: { conversationId: id, userId },
      update: {},
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('addMember error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// DELETE /conversations/:id/members/:userId — remove member
export async function removeMember(req: AuthRequest, res: Response): Promise<void> {
  const { id, userId } = req.params;

  try {
    await prisma.conversationParticipant.deleteMany({
      where: { conversationId: id, userId },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('removeMember error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
