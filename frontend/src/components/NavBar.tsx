'use client';

import { useAuth } from '@/context/AuthContext';
import Avatar from './Avatar';

type NavView = 'chats' | 'people';

interface NavBarProps {
  view: NavView;
  onViewChange: (v: NavView) => void;
  onNewGroup: () => void;
}

export default function NavBar({ view, onViewChange, onNewGroup }: NavBarProps) {
  const { user, logout } = useAuth();

  return (
    <nav className="hidden md:flex w-16 shrink-0 flex-col items-center py-4 bg-white border-r border-gray-100 h-full">
      {/* Logo */}
      <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center mb-6 shadow">
        <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
        </svg>
      </div>

      {/* Nav icons */}
      <div className="flex flex-col items-center gap-1 flex-1">
        <NavBtn
          active={view === 'chats'}
          onClick={() => onViewChange('chats')}
          title="Chats"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
        </NavBtn>

        <NavBtn
          active={view === 'people'}
          onClick={() => onViewChange('people')}
          title="People"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </NavBtn>

        <NavBtn onClick={onNewGroup} title="New Group">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </NavBtn>
      </div>

      {/* Bottom: avatar + logout */}
      <div className="flex flex-col items-center gap-3 mt-auto">
        <button
          onClick={logout}
          title="Sign out"
          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
        </button>
        <Avatar name={user?.name || ''} size="sm" online />
      </div>
    </nav>
  );
}

function NavBtn({ active, onClick, title, children }: {
  active?: boolean; onClick: () => void; title: string; children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
        active
          ? 'bg-blue-50 text-blue-600'
          : 'text-gray-400 hover:text-gray-700 hover:bg-gray-50'
      }`}
    >
      {children}
    </button>
  );
}
