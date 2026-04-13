'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { conversationsApi, usersApi } from '@/lib/api';
import { Conversation, User, IncomingCall, Message } from '@/types';
import NavBar from '@/components/NavBar';
import Sidebar from '@/components/Sidebar';
import ChatWindow from '@/components/ChatWindow';
import InfoPanel from '@/components/InfoPanel';
import CallModal from '@/components/CallModal';
import IncomingCallNotification from '@/components/IncomingCallNotification';
import GroupModal from '@/components/GroupModal';

type NavView = 'chats' | 'people';

export default function ChatPage() {
  const { user, loading: authLoading } = useAuth();
  const { socket } = useSocket();
  const router = useRouter();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [navView, setNavView] = useState<NavView>('chats');
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  // Messages for info panel
  const [chatMessages, setChatMessages] = useState<Message[]>([]);

  // Call state
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCall, setActiveCall] = useState<{
    callType: 'audio' | 'video';
    targetUserId: string;
    targetUserName: string;
    conversationId?: string;
    mode: 'incoming' | 'outgoing';
  } | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/auth/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    setDataLoading(true);
    Promise.all([conversationsApi.getAll(), usersApi.getAll()])
      .then(([convs, us]) => {
        setConversations(convs);
        setUsers(us);
        // Restore last selected conversation
        const savedId = localStorage.getItem('lastConversationId');
        if (savedId) {
          const found = convs.find(c => c.id === savedId);
          if (found) {
            setSelectedConversation(found);
            setMobileShowChat(true);
          }
        }
      })
      .catch(console.error)
      .finally(() => setDataLoading(false));
  }, [user]);

  useEffect(() => {
    if (!socket) return;

    const handleIncomingCall = (call: IncomingCall) => setIncomingCall(call);
    const handleCallEnded = () => setIncomingCall(null);

    // Keep sidebar "last message" in sync for all conversations
    const handleNewMessage = (msg: Message) => {
      setConversations(prev => {
        const idx = prev.findIndex(c => c.id === msg.conversationId);
        if (idx === -1) return prev;
        const updated = { ...prev[idx], messages: [msg], updatedAt: msg.createdAt };
        const next = [...prev];
        next.splice(idx, 1);
        return [updated, ...next];
      });
      // Increment unread if this conversation is not currently open
      setSelectedConversation(current => {
        if (current?.id !== msg.conversationId && msg.senderId !== user?.id) {
          setUnreadCounts(counts => ({
            ...counts,
            [msg.conversationId]: (counts[msg.conversationId] || 0) + 1,
          }));
        }
        return current;
      });
    };

    socket.on('incoming-call', handleIncomingCall);
    socket.on('call-ended', handleCallEnded);
    socket.on('new-message', handleNewMessage);
    return () => {
      socket.off('incoming-call', handleIncomingCall);
      socket.off('call-ended', handleCallEnded);
      socket.off('new-message', handleNewMessage);
    };
  }, [socket]);

  const handleSelectConversation = useCallback((conv: Conversation) => {
    setSelectedConversation(conv);
    setMobileShowChat(true);
    setShowInfo(false);
    localStorage.setItem('lastConversationId', conv.id);
    setUnreadCounts(counts => ({ ...counts, [conv.id]: 0 }));
  }, []);

  const handleStartConversation = useCallback(async (targetUser: User) => {
    try {
      const conv = await conversationsApi.create(targetUser.id);
      setConversations(prev => prev.find(c => c.id === conv.id) ? prev : [conv, ...prev]);
      handleSelectConversation(conv);
      setNavView('chats');
    } catch (err) {
      console.error('Failed to create conversation:', err);
    }
  }, [handleSelectConversation]);

  const handleCreateGroup = useCallback(async (name: string, memberIds: string[], description?: string) => {
    const conv = await conversationsApi.createGroup(name, memberIds, description);
    setConversations(prev => [conv, ...prev]);
    handleSelectConversation(conv);
    setNavView('chats');
  }, [handleSelectConversation]);

  function acceptIncomingCall() {
    if (!incomingCall) return;
    setActiveCall({
      callType: incomingCall.callType,
      targetUserId: incomingCall.callerId,
      targetUserName: incomingCall.callerName,
      conversationId: incomingCall.conversationId,
      mode: 'incoming',
    });
    setIncomingCall(null);
  }

  function rejectIncomingCall() {
    if (!incomingCall || !socket) return;
    socket.emit('reject-call', {
      callerId: incomingCall.callerId,
      conversationId: incomingCall.conversationId,
    });
    setIncomingCall(null);
  }

  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Left narrow nav */}
      <NavBar
        view={navView}
        onViewChange={setNavView}
        onNewGroup={() => setShowGroupModal(true)}
      />

      {/* Sidebar */}
      <div className={`${mobileShowChat ? 'hidden' : 'flex'} md:flex w-full md:w-72 shrink-0 flex-col h-full`}>
        <Sidebar
          conversations={conversations}
          users={users}
          selectedConversationId={selectedConversation?.id ?? null}
          onSelectConversation={handleSelectConversation}
          onStartConversation={handleStartConversation}
          loading={dataLoading}
          view={navView}
          unreadCounts={unreadCounts}
        />
      </div>

      {/* Main chat area */}
      <main className={`${mobileShowChat ? 'flex' : 'hidden'} md:flex flex-1 flex-col overflow-hidden min-w-0`}>
        {selectedConversation ? (
          <ChatWindow
            key={selectedConversation.id}
            conversation={selectedConversation}
            onBack={() => setMobileShowChat(false)}
            onInfoToggle={() => setShowInfo(p => !p)}
            showInfo={showInfo}
            onMessagesChange={setChatMessages}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
            <div className="w-20 h-20 bg-blue-100 rounded-2xl flex items-center justify-center mb-5">
              <svg className="w-10 h-10 text-blue-500" fill="currentColor" viewBox="0 0 24 24">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Your messages</h2>
            <p className="text-gray-400 max-w-xs text-sm">
              Select a conversation or start a new one.
            </p>
          </div>
        )}
      </main>

      {/* Right info panel */}
      {selectedConversation && showInfo && (
        <InfoPanel
          conversation={selectedConversation}
          messages={chatMessages}
          onClose={() => setShowInfo(false)}
        />
      )}

      {/* Modals */}
      {showGroupModal && (
        <GroupModal
          users={users}
          onClose={() => setShowGroupModal(false)}
          onCreate={handleCreateGroup}
        />
      )}

      {incomingCall && !activeCall && (
        <IncomingCallNotification
          call={incomingCall}
          onAccept={acceptIncomingCall}
          onReject={rejectIncomingCall}
        />
      )}

      {activeCall && (
        <CallModal
          callType={activeCall.callType}
          targetUserId={activeCall.targetUserId}
          targetUserName={activeCall.targetUserName}
          conversationId={activeCall.conversationId}
          mode={activeCall.mode}
          onClose={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}
