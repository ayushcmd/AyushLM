import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api, publicApi } from '../api/client';
import * as db from '../storage/db';
import type { Conversation, Message, Citation } from '../types';
import { isEmbedPath } from '../utils/embed';

interface ChatContextType {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  messages: Message[];
  isStreaming: boolean;
  isTemporary: boolean;
  currentStreamingContent: string;
  streamingCitations: Citation[];
  newChat: () => void;
  loadConversation: (id: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  stopGeneration: () => void;
  regenerateMessage: () => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  pinConversation: (id: string) => Promise<void>;
  renameConversation: (id: string, newTitle: string) => Promise<void>;
  setTemporary: (val: boolean) => void;
  clearCurrentNamespaceHistory: () => Promise<void>;
  refreshConversations: () => Promise<void>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

interface ChatProviderProps {
  children: React.ReactNode;
  embedded?: boolean;
}

export const ChatProvider: React.FC<ChatProviderProps> = ({ children, embedded: embeddedProp }) => {
  const { authenticated } = useAuth();
  const isEmbedded =
    embeddedProp ?? (typeof window !== 'undefined' && isEmbedPath(window.location.pathname));

  const namespace: 'guest' | 'owner' = isEmbedded ? 'guest' : authenticated ? 'owner' : 'guest';
  const effectiveAuthenticated = isEmbedded ? false : authenticated;

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTemporary, setIsTemporary] = useState(isEmbedded);
  const [currentStreamingContent, setCurrentStreamingContent] = useState('');
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const effectiveTemporary = isEmbedded || isTemporary;

  const refreshConversations = useCallback(async () => {
    if (isEmbedded) {
      setConversations([]);
      return;
    }
    try {
      const list = await db.getConversations(namespace);
      setConversations(list);
    } catch {
      setConversations([]);
    }
  }, [isEmbedded, namespace]);

  // Load conversations whenever namespace changes (Guest vs Owner isolation)
  useEffect(() => {
    refreshConversations();
    // Reset active conversation when switching between guest & owner
    setActiveConversation(null);
    setMessages([]);
  }, [namespace, refreshConversations]);

  // Abort any in-flight stream when unmounting or closing the page/iframe
  useEffect(() => {
    const abortActive = () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
    window.addEventListener('pagehide', abortActive);
    return () => {
      window.removeEventListener('pagehide', abortActive);
      abortActive();
    };
  }, []);

  const newChat = () => {
    if (isStreaming) stopGeneration();
    setActiveConversation(null);
    setMessages([]);
    setCurrentStreamingContent('');
    setStreamingCitations([]);
  };

  const loadConversation = async (id: string) => {
    if (isEmbedded) return;
    if (isStreaming) stopGeneration();
    const conv = await db.getConversation(id);
    if (!conv) {
      newChat();
      return;
    }
    setActiveConversation(conv);
    setIsTemporary(Boolean(conv.isTemporary));
    const msgs = await db.getMessages(id);
    setMessages(msgs);
    setCurrentStreamingContent('');
    setStreamingCitations([]);
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  };

  const dispatchStreamForConversation = async (conv: Conversation, conversationMessages: Message[]) => {
    setIsStreaming(true);
    setCurrentStreamingContent('');
    setStreamingCitations([]);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let streamedAnswer = '';
    let citationsCollected: Citation[] = [];
    let metadataCollected: {
      provider?: string;
      foundation_model?: string;
      policy_route?: string;
      fallback_occurred?: boolean;
    } = {};
    const startTime = Date.now();
    let firstTokenMs: number | undefined = undefined;

    // Prepare bounded context (excluding failed/error messages, up to last 4 turns)
    const contextMessages = conversationMessages
      .filter((m) => m.status !== 'error' && m.content.trim().length > 0)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const scopedApi = isEmbedded ? publicApi : api;

    await scopedApi.streamChat({
      messages: contextMessages,
      model: 'ayushlm-v1',
      isOwner: effectiveAuthenticated,
      signal: controller.signal,
      onToken: (chunk) => {
        if (firstTokenMs === undefined && chunk) {
          firstTokenMs = Date.now() - startTime;
        }
        streamedAnswer += chunk;
        setCurrentStreamingContent((prev) => prev + chunk);
      },
      onCitations: (citations) => {
        citationsCollected = citations;
        setStreamingCitations(citations);
      },
      onMetadata: (meta) => {
        metadataCollected = meta;
      },
      onError: (err) => {
        const cleanErrText = streamedAnswer.trim()
          ? `${streamedAnswer.trim()}\n\n*Response interrupted before completion: ${err.message || 'Provider connection lost.'}*`
          : `Error: ${err.message || 'Failed to generate response.'}`;
        const errorMessage: Message = {
          id: crypto.randomUUID(),
          conversationId: conv.id,
          role: 'assistant',
          content: cleanErrText,
          createdAt: Date.now(),
          sequence: conversationMessages.length + 1,
          status: 'error',
          interrupted: true,
          provider: metadataCollected.provider,
          foundationModel: metadataCollected.foundation_model,
        };
        setMessages((prev) => [...prev, errorMessage]);
        setCurrentStreamingContent('');
        setStreamingCitations([]);
        setIsStreaming(false);
        abortControllerRef.current = null;
      },
      onDone: async () => {
        setIsStreaming(false);
        abortControllerRef.current = null;

        if (!streamedAnswer.trim()) return;

        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          conversationId: conv.id,
          role: 'assistant',
          content: streamedAnswer,
          createdAt: Date.now(),
          sequence: conversationMessages.length + 1,
          status: 'complete',
          citations: citationsCollected.length > 0 ? citationsCollected : undefined,
          latencyMs: Date.now() - startTime,
          firstTokenMs: firstTokenMs ?? Date.now() - startTime,
          provider: metadataCollected.provider,
          foundationModel: metadataCollected.foundation_model,
          policyRoute: metadataCollected.policy_route,
          fallbackOccurred: metadataCollected.fallback_occurred,
        };

        setMessages((prev) => [...prev, assistantMessage]);
        setCurrentStreamingContent('');
        setStreamingCitations([]);

        if (!effectiveTemporary) {
          await db.saveMessage(assistantMessage, effectiveTemporary);
          refreshConversations();
        }
      },
    });
  };

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    let conv = activeConversation;
    const now = Date.now();

    // Create conversation if starting fresh
    if (!conv) {
      const autoTitle = trimmed.length > 36 ? trimmed.slice(0, 36) + '...' : trimmed;
      conv = {
        id: crypto.randomUUID(),
        title: autoTitle,
        createdAt: now,
        updatedAt: now,
        namespace,
        isPinned: false,
        model: 'ayushlm-v1',
        isTemporary: effectiveTemporary,
      };
      if (!effectiveTemporary) {
        await db.saveConversation(conv);
      }
      setActiveConversation(conv);
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      conversationId: conv.id,
      role: 'user',
      content: trimmed,
      createdAt: now,
      sequence: messages.length + 1,
      status: 'complete',
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);

    if (!effectiveTemporary) {
      await db.saveMessage(userMessage, effectiveTemporary);
      refreshConversations();
    }

    await dispatchStreamForConversation(conv, updatedMessages);
  };

  const regenerateMessage = async () => {
    if (messages.length === 0 || isStreaming || !activeConversation) return;

    // Find last user message and remove trailing assistant turn from both memory and IndexedDB
    const lastMessage = messages[messages.length - 1];
    const baseMessages =
      lastMessage.role === 'assistant'
        ? messages.slice(0, -1)
        : [...messages];

    if (!baseMessages.some((m) => m.role === 'user')) return;

    setMessages(baseMessages);
    if (lastMessage.role === 'assistant' && !effectiveTemporary) {
      await db.deleteMessage(lastMessage.id, effectiveTemporary);
    }
    await dispatchStreamForConversation(activeConversation, baseMessages);
  };

  const deleteConversation = async (id: string) => {
    if (isEmbedded) return;
    await db.deleteConversation(id);
    if (activeConversation?.id === id) {
      newChat();
    }
    refreshConversations();
  };

  const pinConversation = async (id: string) => {
    if (isEmbedded) return;
    const conv = await db.getConversation(id);
    if (conv) {
      conv.isPinned = !conv.isPinned;
      await db.saveConversation(conv);
      if (activeConversation?.id === id) {
        setActiveConversation({ ...conv });
      }
      refreshConversations();
    }
  };

  const renameConversation = async (id: string, newTitle: string) => {
    if (isEmbedded) return;
    const conv = await db.getConversation(id);
    if (conv && newTitle.trim()) {
      conv.title = newTitle.trim();
      await db.saveConversation(conv);
      if (activeConversation?.id === id) {
        setActiveConversation({ ...conv });
      }
      refreshConversations();
    }
  };

  const clearCurrentNamespaceHistory = async () => {
    if (isEmbedded) {
      newChat();
      return;
    }
    await db.clearHistory(namespace);
    newChat();
    refreshConversations();
  };

  return (
    <ChatContext.Provider
      value={{
        conversations,
        activeConversation,
        messages,
        isStreaming,
        isTemporary: effectiveTemporary,
        currentStreamingContent,
        streamingCitations,
        newChat,
        loadConversation,
        sendMessage,
        stopGeneration,
        regenerateMessage,
        deleteConversation,
        pinConversation,
        renameConversation,
        setTemporary: (val: boolean) => {
          if (!isEmbedded) setIsTemporary(val);
        },
        clearCurrentNamespaceHistory,
        refreshConversations,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat must be used within ChatProvider');
  return context;
};
