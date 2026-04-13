import type { Conversation, Message, User } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data as T;
}

async function upload<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data as T;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (payload: {
    email: string; password: string; name: string;
    firstName?: string; lastName?: string; bio?: string;
    gender?: string; dateOfBirth?: string;
  }) => request<{ token: string; user: User }>('/auth/register', {
    method: 'POST', body: JSON.stringify(payload),
  }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),
};

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  getAll: () => request<User[]>('/users'),
  getMe: () => request<User>('/users/me'),
  updateMe: (data: Partial<User>) => request<User>('/users/me', {
    method: 'PATCH', body: JSON.stringify(data),
  }),
};

// ─── Conversations ────────────────────────────────────────────────────────────
export const conversationsApi = {
  getAll: () => request<Conversation[]>('/conversations'),
  create: (targetUserId: string) =>
    request<Conversation>('/conversations', { method: 'POST', body: JSON.stringify({ targetUserId }) }),
  createGroup: (groupName: string, memberIds: string[], description?: string) =>
    request<Conversation>('/conversations/group', {
      method: 'POST', body: JSON.stringify({ groupName, memberIds, description }),
    }),
};

// ─── Messages ─────────────────────────────────────────────────────────────────
export const messagesApi = {
  getByConversation: (conversationId: string) =>
    request<Message[]>(`/messages/${conversationId}`),

  send: (conversationId: string, content: string) =>
    request<Message>('/messages', { method: 'POST', body: JSON.stringify({ conversationId, content }) }),

  sendFile: (conversationId: string, file: File) => {
    const fd = new FormData();
    fd.append('conversationId', conversationId);
    fd.append('file', file);
    return upload<Message>('/messages/upload', fd);
  },

  logCall: (conversationId: string, callType: string, callStatus: string, callDuration?: number) =>
    request<Message>('/messages/call', {
      method: 'POST',
      body: JSON.stringify({ conversationId, callType, callStatus, callDuration }),
    }),
};
