import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../api/client';
import * as db from '../storage/db';
import type { Conversation, Message, Citation } from '../types';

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

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authenticated } = useAuth();
  const namespace: 'guest' | 'owner' = authenticated ? 'owner' : 'guest';

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTemporary, setIsTemporary] = useState(false);
  const [currentStreamingContent, setCurrentStreamingContent] = useState('');
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);

  const abortControllerRef = useRef<AbortController | null>(null);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await db.getConversations(namespace);
      setConversations(list);
    } catch {
      setConversations([]);
    }
  }, [namespace]);

  // Load conversations whenever namespace changes (Guest vs Owner isolation)
  useEffect(() => {
    refreshConversations();
    // Reset active conversation when switching between guest & owner
    setActiveConversation(null);
    setMessages([]);
  }, [namespace, refreshConversations]);

  const newChat = () => {
    if (isStreaming) stopGeneration();
    setActiveConversation(null);
    setMessages([]);
    setCurrentStreamingContent('');
    setStreamingCitations([]);
  };

  const loadConversation = async (id: string) => {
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

    await api.streamChat({
      messages: contextMessages,
      model: 'ayushlm-v1',
      isOwner: authenticated,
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

        if (!isTemporary) {
          await db.saveMessage(assistantMessage, isTemporary);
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
        isTemporary,
      };
      if (!isTemporary) {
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

    if (!isTemporary) {
      await db.saveMessage(userMessage, isTemporary);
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
    if (lastMessage.role === 'assistant') {
      await db.deleteMessage(lastMessage.id, isTemporary);
    }
    await dispatchStreamForConversation(activeConversation, baseMessages);
  };

  const deleteConversation = async (id: string) => {
    await db.deleteConversation(id);
    if (activeConversation?.id === id) {
      newChat();
    }
    refreshConversations();
  };

  const pinConversation = async (id: string) => {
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
        isTemporary,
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
        setTemporary: setIsTemporary,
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
