import { describe, it, expect, beforeEach } from 'vitest';
import * as db from '../src/storage/db';
import type { Conversation, Message } from '../src/types';

describe('IndexedDB Local Storage (ayushlm_chat_v1)', () => {
  beforeEach(async () => {
    // Clear both guest and owner namespaces before each test
    await db.clearHistory('guest');
    await db.clearHistory('owner');
  });

  it('should save and retrieve conversations in sorted descending order', async () => {
    const conv1: Conversation = {
      id: 'conv-1',
      title: 'First Chat',
      createdAt: 1000,
      updatedAt: 1000,
      namespace: 'guest',
      isPinned: false,
      model: 'ayushlm-v1',
    };

    const conv2: Conversation = {
      id: 'conv-2',
      title: 'Second Chat (Recent)',
      createdAt: 2000,
      updatedAt: 2000,
      namespace: 'guest',
      isPinned: false,
      model: 'ayushlm-v1',
    };

    await db.saveConversation(conv1);
    await db.saveConversation(conv2);

    const list = await db.getConversations('guest');
    expect(list.length).toBe(2);
    expect(list[0].id).toBe('conv-2'); // Most recent first
    expect(list[1].id).toBe('conv-1');
  });

  it('should enforce strict namespace isolation between guest and owner history', async () => {
    const guestConv: Conversation = {
      id: 'guest-conv',
      title: 'Guest Question',
      createdAt: 1000,
      updatedAt: 1000,
      namespace: 'guest',
      isPinned: false,
      model: 'ayushlm-v1',
    };

    const ownerConv: Conversation = {
      id: 'owner-conv',
      title: 'Owner Secret Roadmap',
      createdAt: 1500,
      updatedAt: 1500,
      namespace: 'owner',
      isPinned: true,
      model: 'ayushlm-v1',
    };

    await db.saveConversation(guestConv);
    await db.saveConversation(ownerConv);

    const guestList = await db.getConversations('guest');
    const ownerList = await db.getConversations('owner');

    expect(guestList.length).toBe(1);
    expect(guestList[0].id).toBe('guest-conv');

    expect(ownerList.length).toBe(1);
    expect(ownerList[0].id).toBe('owner-conv');
  });

  it('should never persist temporary chats or messages', async () => {
    const tempConv: Conversation = {
      id: 'temp-conv',
      title: 'Incognito Question',
      createdAt: 1000,
      updatedAt: 1000,
      namespace: 'guest',
      isPinned: false,
      model: 'ayushlm-v1',
      isTemporary: true,
    };

    const tempMsg: Message = {
      id: 'temp-msg',
      conversationId: 'temp-conv',
      role: 'user',
      content: 'Secret transient query',
      createdAt: 1000,
      sequence: 1,
      status: 'complete',
    };

    await db.saveConversation(tempConv);
    await db.saveMessage(tempMsg, true);

    const list = await db.getConversations('guest');
    const msgs = await db.getMessages('temp-conv');

    expect(list.length).toBe(0);
    expect(msgs.length).toBe(0);
  });

  it('should save messages and delete them cleanly on cascade', async () => {
    const conv: Conversation = {
      id: 'conv-test-delete',
      title: 'Test Delete',
      createdAt: 1000,
      updatedAt: 1000,
      namespace: 'guest',
      isPinned: false,
      model: 'ayushlm-v1',
    };

    await db.saveConversation(conv);

    const msg1: Message = {
      id: 'msg-1',
      conversationId: conv.id,
      role: 'user',
      content: 'Hello AyushLM',
      createdAt: 1000,
      sequence: 1,
      status: 'complete',
    };

    const msg2: Message = {
      id: 'msg-2',
      conversationId: conv.id,
      role: 'assistant',
      content: 'Hello! How can I assist you?',
      createdAt: 1050,
      sequence: 2,
      status: 'complete',
    };

    await db.saveMessage(msg1);
    await db.saveMessage(msg2);

    let msgs = await db.getMessages(conv.id);
    expect(msgs.length).toBe(2);

    // Delete individual regenerated assistant message without removing conversation
    await db.deleteMessage('msg-2');
    msgs = await db.getMessages(conv.id);
    expect(msgs.length).toBe(1);
    expect(msgs[0].id).toBe('msg-1');

    // Delete conversation
    await db.deleteConversation(conv.id);

    const convAfter = await db.getConversation(conv.id);
    msgs = await db.getMessages(conv.id);

    expect(convAfter).toBeUndefined();
    expect(msgs.length).toBe(0);
  });

  it('should export and restore backup data faithfully', async () => {
    const conv: Conversation = {
      id: 'conv-export',
      title: 'Export Test',
      createdAt: 1000,
      updatedAt: 1000,
      namespace: 'guest',
      isPinned: true,
      model: 'ayushlm-v1',
    };
    await db.saveConversation(conv);

    const msg: Message = {
      id: 'msg-export',
      conversationId: conv.id,
      role: 'user',
      content: 'Export message test',
      createdAt: 1000,
      sequence: 1,
      status: 'complete',
    };
    await db.saveMessage(msg);

    const jsonBackup = await db.exportAllConversations('guest');
    const parsed = JSON.parse(jsonBackup);
    expect(parsed.conversations.length).toBe(1);

    // Clear and restore
    await db.clearHistory('guest');
    expect((await db.getConversations('guest')).length).toBe(0);

    const restoredCount = await db.importConversationsBackup(jsonBackup, 'guest');
    expect(restoredCount).toBe(1);

    const restoredList = await db.getConversations('guest');
    expect(restoredList.length).toBe(1);
    expect(restoredList[0].id).toBe('conv-export');
  });
});
