import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { RouterProvider, useRouter } from './router/Router';
import SplashScreen from './components/SplashScreen';

// Chat Components
import { AppSidebar } from './components/chat/AppSidebar';
import { ChatHeader } from './components/chat/ChatHeader';
import { MessageList } from './components/chat/MessageList';
import { Composer } from './components/chat/Composer';
import { SettingsModal } from './components/settings/SettingsModal';

// Auth & Studio Components
import { LoginPage } from './components/auth/LoginPage';
import { StudioLayout } from './components/studio/StudioLayout';
import { StudioOverview } from './components/studio/StudioOverview';
import { StudioKnowledge } from './components/studio/StudioKnowledge';
import { StudioDatasets } from './components/studio/StudioDatasets';
import { StudioApiKeys } from './components/studio/StudioApiKeys';
import { StudioPlayground } from './components/studio/StudioPlayground';
import { StudioAnalytics } from './components/studio/StudioAnalytics';
import { StudioEvaluations } from './components/studio/StudioEvaluations';
import { StudioSystem } from './components/studio/StudioSystem';
import { StudioSettings } from './components/studio/StudioSettings';

const MainAppContent: React.FC = () => {
  const { path, params } = useRouter();
  const { loadConversation, sendMessage } = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    // App readiness signal for SplashScreen dismissal
    setAppReady(true);
  }, []);

  // Handle URL route changes for /chat/:id
  useEffect(() => {
    if (params.id) {
      loadConversation(params.id);
    }
  }, [params.id, loadConversation]);

  // Route: /login
  if (path === '/login') {
    return (
      <>
        <LoginPage />
        <SplashScreen ready={appReady} />
      </>
    );
  }

  // Routes: /studio/*
  if (path.startsWith('/studio')) {
    let activeTab = 'overview';
    let content = <StudioOverview />;

    if (path === '/studio/knowledge') {
      activeTab = 'knowledge';
      content = <StudioKnowledge />;
    } else if (path === '/studio/datasets') {
      activeTab = 'datasets';
      content = <StudioDatasets />;
    } else if (path === '/studio/api-keys') {
      activeTab = 'api-keys';
      content = <StudioApiKeys />;
    } else if (path === '/studio/playground') {
      activeTab = 'playground';
      content = <StudioPlayground />;
    } else if (path === '/studio/analytics') {
      activeTab = 'analytics';
      content = <StudioAnalytics />;
    } else if (path === '/studio/evaluations') {
      activeTab = 'evaluations';
      content = <StudioEvaluations />;
    } else if (path === '/studio/system') {
      activeTab = 'system';
      content = <StudioSystem />;
    } else if (path === '/studio/settings') {
      activeTab = 'settings';
      content = <StudioSettings />;
    }

    return (
      <>
        <StudioLayout activeTab={activeTab}>{content}</StudioLayout>
        <SplashScreen ready={appReady} />
      </>
    );
  }

  // Default Route: Public / Owner Chat Interface
  return (
    <div className="app-canvas chat-shell flex h-screen h-[100dvh] w-full overflow-hidden bg-[var(--bg-primary)]">
      {/* 1. Collapsible Sidebar */}
      <AppSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Backdrop for mobile drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* 2. Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        <ChatHeader onToggleSidebar={() => setSidebarOpen(true)} />

        <MessageList onSelectPrompt={(prompt) => sendMessage(prompt)} />

        <Composer />
      </div>

      {/* 3. Settings Modal */}
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* 4. Verified Splash Screen */}
      <SplashScreen ready={appReady} />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider>
          <ChatProvider>
            <MainAppContent />
          </ChatProvider>
        </RouterProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
