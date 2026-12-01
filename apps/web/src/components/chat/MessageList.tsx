import React, { useEffect, useRef } from 'react';
import { MessageItem } from './MessageItem';
import { EmptyChatState } from './EmptyChatState';
import { useChat } from '../../context/ChatContext';

interface MessageListProps {
  onSelectPrompt: (prompt: string) => void;
}

export const MessageList: React.FC<MessageListProps> = ({ onSelectPrompt }) => {
  const { messages, isStreaming, currentStreamingContent, streamingCitations, regenerateMessage } = useChat();
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages or streaming chunks unless user scrolled up
  useEffect(() => {
    if (containerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
      if (isNearBottom) {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [messages, currentStreamingContent]);

  if (messages.length === 0 && !isStreaming) {
    return <EmptyChatState onSelectPrompt={onSelectPrompt} />;
  }

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto overflow-x-hidden">
      <div className="message-list-inner flex flex-col min-h-full max-w-5xl mx-auto py-4">
        {messages.map((msg, index) => (
          <MessageItem
            key={msg.id || index}
            message={msg}
            onRegenerate={index === messages.length - 1 && msg.role === 'assistant' ? regenerateMessage : undefined}
          />
        ))}

        {/* Live streaming chunk view */}
        {isStreaming && (
          <MessageItem
            message={{
              id: 'streaming-preview',
              conversationId: 'temp',
              role: 'assistant',
              content: currentStreamingContent,
              createdAt: Date.now(),
              sequence: messages.length + 1,
              status: 'streaming',
              citations: streamingCitations,
            }}
            isStreaming={true}
          />
        )}

        <div ref={bottomRef} className="h-4" />
      </div>
    </div>
  );
};
