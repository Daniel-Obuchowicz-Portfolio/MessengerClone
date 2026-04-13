export interface User {
  id: string;
  email: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  bio?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  avatar?: string | null;
  createdAt: string;
}

export type MessageType = 'TEXT' | 'IMAGE' | 'FILE' | 'CALL';
export type CallStatus = 'MISSED' | 'DECLINED' | 'COMPLETED';
export type ParticipantRole = 'MEMBER' | 'ADMIN';

export interface Message {
  id: string;
  content: string;
  type: MessageType;
  senderId: string;
  conversationId: string;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  callType?: string | null;
  callDuration?: number | null;
  callStatus?: CallStatus | null;
  createdAt: string;
  deliveredAt?: string | null;
  readAt?: string | null;
  sender: Pick<User, 'id' | 'name' | 'email' | 'avatar'>;
}

export interface ConversationParticipant {
  id: string;
  conversationId: string;
  userId: string;
  role: ParticipantRole;
  user: Pick<User, 'id' | 'name' | 'email' | 'avatar' | 'firstName' | 'lastName'>;
}

export interface Conversation {
  id: string;
  isGroup: boolean;
  groupName?: string | null;
  groupAvatar?: string | null;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
  participants: ConversationParticipant[];
  messages: Message[];
}

export type CallType = 'audio' | 'video';

export interface IncomingCall {
  callerId: string;
  callerName: string;
  callType: CallType;
  conversationId?: string;
}
