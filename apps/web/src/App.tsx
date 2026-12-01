import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { RouterProvider, useRouter } from './router/Router';

// Chat Components
import { AppSidebar } from './components/chat/AppSidebar';
import { ChatHeader } from './components/chat/ChatHeader';
import { MessageList } from './components/chat/MessageList';
import { Composer } from './components/chat/Composer';
import { EmbedGlassBackground } from './components/embed/EmbedGlassBackground';
import { LiveVoiceView } from './components/voice/LiveVoiceView';
import { VoicePermissionModal } from './components/voice/VoicePermissionModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { useLiveVoice } from './voice/useLiveVoice';
import { SquarePen } from 'lucide-react';
import {
  getEmbedVoiceDecision,
  setEmbedVoiceDecision,
  hasPlayedEmbedIntro,
  markEmbedIntroPlayed,
} from './utils/embed';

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
  const { path, params, isEmbedded } = useRouter();
  const { embedPalette } = useTheme();
  const { messages, isStreaming, loadConversation, sendMessage, stopGeneration, newChat } = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const arrivalPromptedRef = useRef(false);
  const introSessionPlayedRef = useRef(hasPlayedEmbedIntro());

  const embedVoice = useLiveVoice({
    embedded: true,
    deferStatusFetch: true,
    onBeforeVoiceStart: () => {
      if (isStreaming) stopGeneration();
    },
    onVoiceActivityInterruptText: () => {
      stopGeneration();
    },
    onIntroCompleted: () => {
      introSessionPlayedRef.current = true;
      markEmbedIntroPlayed();
    },
    onPermissionDenied: (mapped) => {
      if (mapped.isDenied) {
        setEmbedVoiceDecision('declined');
      }
    },
    onSessionEnded: (reason) => {
      if (reason === 'user_ended' || reason === 'closed') {
        setVoiceMode(false);
      }
    },
  });

  // Coordinate typed SSE streaming state with active voice session so responses never overlap
  useEffect(() => {
    if (!isEmbedded) return;
    embedVoice.setTextStreamingActive(isStreaming);
  }, [isEmbedded, isStreaming, embedVoice]);

  // Show Blue Glass voice permission dialog once on first embedded visit
  useEffect(() => {
    if (!isEmbedded || arrivalPromptedRef.current) return;
    arrivalPromptedRef.current = true;
    if (getEmbedVoiceDecision() === null) {
      setPermissionModalOpen(true);
    }
  }, [isEmbedded]);

  // Handle URL route changes for /chat/:id (disabled in embedded mode)
  useEffect(() => {
    if (!isEmbedded && params.id) {
      loadConversation(params.id);
    }
  }, [isEmbedded, params.id, loadConversation]);

  const startEmbeddedVoice = useCallback(() => {
    setEmbedVoiceDecision('enabled');
    setPermissionModalOpen(false);
    setVoiceMode(true);
    const shouldPlayIntro = !introSessionPlayedRef.current && !hasPlayedEmbedIntro();
    void embedVoice.startSession({ triggerIntro: shouldPlayIntro });
  }, [embedVoice]);

  const handleDeclineVoice = useCallback(() => {
    setEmbedVoiceDecision('declined');
    setPermissionModalOpen(false);
  }, []);

  const handleEmbedBackToChat = useCallback(() => {
    embedVoice.cleanupSession('disconnected');
    embedVoice.clearError();
    setVoiceMode(false);
  }, [embedVoice]);

  const handleEmbedSendPrompt = useCallback(
    (promptText: string) => {
      if (voiceMode) {
        embedVoice.interruptForTextTurn();
      }
      void sendMessage(promptText);
    },
    [embedVoice, sendMessage, voiceMode]
  );

  const handleRequestEmbedVoiceStart = useCallback(() => {
    if (getEmbedVoiceDecision() === 'enabled') {
      startEmbeddedVoice();
    } else {
      setPermissionModalOpen(true);
    }
  }, [startEmbeddedVoice]);

  const handleEmbedNewChat = useCallback(() => {
    if (voiceMode && !embedVoice.isSessionActive) {
      handleEmbedBackToChat();
    } else if (voiceMode) {
      embedVoice.interruptForTextTurn();
      embedVoice.setTextStreamingActive(false);
    }
    newChat();
  }, [embedVoice, handleEmbedBackToChat, newChat, voiceMode]);

  // Embedded Mode Route: /embed (isolated public-only iframe surface; never renders sidebar, login, or Studio)
  if (isEmbedded) {
    const hasMessages = messages.length > 0 || isStreaming;

    return (
      <div
        className="chat-shell chat-shell-embed flex h-screen h-[100dvh] w-full overflow-hidden"
        data-embed-palette={embedPalette}
      >
        <div className="embed-glass-frame flex-1 flex flex-col min-w-0 min-h-0 h-full relative overflow-hidden">
          <EmbedGlassBackground />

          {hasMessages && (
            <button
              type="button"
              onClick={handleEmbedNewChat}
              className="embed-control-pill absolute top-3 right-3 z-20 inline-flex items-center justify-center w-8 h-8 rounded-full opacity-85 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              title="New Chat"
              aria-label="New chat"
            >
              <SquarePen size={14} />
            </button>
          )}

          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative z-10">
            {!hasMessages ? (
              <LiveVoiceView
                embedded
                variant="embedded-inline"
                hasMessages={false}
                voiceActive={voiceMode}
                voiceController={embedVoice}
                onRequestVoiceStart={handleRequestEmbedVoiceStart}
                onSelectPrompt={handleEmbedSendPrompt}
                onRetryVoice={startEmbeddedVoice}
                onBackToChat={handleEmbedBackToChat}
              />
            ) : (
              <>
                <MessageList onSelectPrompt={handleEmbedSendPrompt} />
                {voiceMode && (
                  <LiveVoiceView
                    embedded
                    variant="embedded-inline"
                    hasMessages={true}
                    voiceActive={voiceMode}
                    voiceController={embedVoice}
                    onRetryVoice={startEmbeddedVoice}
                    onBackToChat={handleEmbedBackToChat}
                  />
                )}
              </>
            )}
          </div>

          <div className="relative z-10 shrink-0">
            <Composer
              embedded
              voiceActive={voiceMode}
              onOpenVoice={handleRequestEmbedVoiceStart}
              onOpenSettings={() => setSettingsOpen(true)}
              onSendMessage={handleEmbedSendPrompt}
            />
          </div>
        </div>

        <VoicePermissionModal
          isOpen={permissionModalOpen}
          disclosureText={embedVoice.disclosureText}
          onEnableVoice={startEmbeddedVoice}
          onContinueWithText={handleDeclineVoice}
        />

        <SettingsModal embedded isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      </div>
    );
  }

  // Route: /login
  if (path === '/login') {
    return <LoginPage />;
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

    return <StudioLayout activeTab={activeTab}>{content}</StudioLayout>;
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

      {/* 2. Main Chat / Live Voice Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        <ChatHeader onToggleSidebar={() => setSidebarOpen(true)} />

        {voiceMode ? (
          <LiveVoiceView onBackToChat={() => setVoiceMode(false)} />
        ) : (
          <>
            <MessageList onSelectPrompt={(prompt) => sendMessage(prompt)} />

            <Composer onOpenVoice={() => setVoiceMode(true)} />
          </>
        )}
      </div>

      {/* 3. Settings Modal */}
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};

const AppProviders: React.FC = () => {
  const { isEmbedded } = useRouter();
  return (
    <ThemeProvider embedded={isEmbedded}>
      <AuthProvider embedded={isEmbedded}>
        <ChatProvider embedded={isEmbedded}>
          <MainAppContent />
        </ChatProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default function App() {
  return (
    <RouterProvider>
      <AppProviders />
    </RouterProvider>
  );
}
