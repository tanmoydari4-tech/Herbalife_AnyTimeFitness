import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/CommonUI';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { MemberPortal, MemberTab } from './components/member/MemberPortal';
import { AdminPanel } from './components/admin/AdminPanel';

type ViewRoute = 'landing' | 'auth' | 'member' | 'admin';

function PortalRouter() {
  const { isAuthenticated, isAdmin, authReady, toast } = useApp();
  const [view, setView] = useState<ViewRoute>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'coach'>('login');
  const [memberInitialTab, setMemberInitialTab] = useState<MemberTab>('overview');
  const [preselectEventId, setPreselectEventId] = useState<string | undefined>(undefined);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-xs font-medium text-[#4A6355]">Loading Herbalife Connect...</div>
        </div>
      </div>
    );
  }

  const openAuth = (mode: 'login' | 'register' | 'coach' = 'login') => {
    setAuthMode(mode);
    setView('auth');
  };

  const enterPortal = (tab: string = 'overview', eventId?: string) => {
    setMemberInitialTab(tab as MemberTab);
    setPreselectEventId(eventId);
    setView(isAuthenticated ? 'member' : 'auth');
  };

  const enterAdmin = () => {
    if (isAuthenticated && isAdmin) {
      setView('admin');
    } else {
      openAuth('coach');
    }
  };

  return (
    <>
      {view === 'landing' && (
        <LandingPage
          onOpenAuth={openAuth}
          onEnterPortal={enterPortal}
          onEnterAdmin={enterAdmin}
        />
      )}

      {view === 'auth' && (
        <AuthView
          initialMode={authMode}
          onBack={() => setView('landing')}
          onSuccess={(target) => setView(target === 'admin' ? 'admin' : 'member')}
        />
      )}

      {view === 'member' && (
        isAuthenticated ? (
          <MemberPortal
            initialTab={memberInitialTab}
            preselectEventId={preselectEventId}
            onGoHome={() => setView('landing')}
            onSwitchToAdmin={() => setView('admin')}
          />
        ) : (
          <AuthView
            initialMode="login"
            onBack={() => setView('landing')}
            onSuccess={(target) => setView(target === 'admin' ? 'admin' : 'member')}
          />
        )
      )}

      {view === 'admin' && (
        isAuthenticated ? (
          <AdminPanel
            onSwitchToMember={() => setView('member')}
            onGoHome={() => setView('landing')}
          />
        ) : (
          <AuthView
            initialMode="coach"
            onBack={() => setView('landing')}
            onSuccess={(target) => setView(target === 'admin' ? 'admin' : 'member')}
          />
        )
      )}

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-semibold shadow-sm ${
              toast.type === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : toast.type === 'info'
                  ? 'bg-[#F0F9FF] border-[#BAE6FD] text-[#075985]'
                  : 'bg-[#0B3B24] border-[#15803D] text-white'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <PortalRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
