import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Conversation, Message } from '../types';

interface AyushLMChatDB extends DBSchema {
  conversations: {
    key: string;
    value: Conversation;
    indexes: {
      'idx_updatedAt': number;
      'idx_namespace': string;
      'idx_isPinned': number;
    };
  };
  messages: {
    key: string;
    value: Message;
    indexes: {
      'idx_conversationId': string;
      'idx_createdAt': number;
    };
  };
}

const DB_NAME = 'ayushlm_chat_v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AyushLMChatDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<AyushLMChatDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AyushLMChatDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // 1. Conversations store
        if (!db.objectStoreNames.contains('conversations')) {
          const convStore = db.createObjectStore('conversations', { keyPath: 'id' });
          convStore.createIndex('idx_updatedAt', 'updatedAt');
          convStore.createIndex('idx_namespace', 'namespace');
          convStore.createIndex('idx_isPinned', 'isPinned');
        }

        // 2. Messages store
        if (!db.objectStoreNames.contains('messages')) {
          const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
          msgStore.createIndex('idx_conversationId', 'conversationId');
          msgStore.createIndex('idx_createdAt', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function getConversations(namespace: 'guest' | 'owner' = 'guest'): Promise<Conversation[]> {
  const db = await getDB();
  const tx = db.transaction('conversations', 'readonly');
  const index = tx.store.index('idx_updatedAt');
  const all = await index.getAll();
  // Filter by namespace and sort descending by updatedAt
  return all
    .filter((c) => c.namespace === namespace && !c.isTemporary)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getConversation(id: string): Promise<Conversation | undefined> {
  const db = await getDB();
  return db.get('conversations', id);
}

export async function saveConversation(conversation: Conversation): Promise<void> {
  if (conversation.isTemporary) return; // Never persist temporary chats
  const db = await getDB();
  await db.put('conversations', conversation);
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['conversations', 'messages'], 'readwrite');
  await tx.objectStore('conversations').delete(id);

  // Delete all messages belonging to this conversation
  const msgIndex = tx.objectStore('messages').index('idx_conversationId');
  const keys = await msgIndex.getAllKeys(id);
  for (const key of keys) {
    await tx.objectStore('messages').delete(key);
  }
  await tx.done;
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('idx_conversationId');
  const msgs = await index.getAll(conversationId);
  return msgs.sort((a, b) => a.sequence - b.sequence || a.createdAt - b.createdAt);
}

export async function saveMessage(message: Message, isTemporary = false): Promise<void> {
  if (isTemporary) return; // Never persist temporary messages
  const db = await getDB();
  const tx = db.transaction(['conversations', 'messages'], 'readwrite');
  
  await tx.objectStore('messages').put(message);

  // Update conversation updatedAt
  const conv = await tx.objectStore('conversations').get(message.conversationId);
  if (conv) {
    conv.updatedAt = message.createdAt;
    await tx.objectStore('conversations').put(conv);
  }
  await tx.done;
}

export async function deleteMessage(id: string, isTemporary = false): Promise<void> {
  if (isTemporary) return;
  const db = await getDB();
  await db.delete('messages', id);
}

export async function clearHistory(namespace: 'guest' | 'owner'): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['conversations', 'messages'], 'readwrite');
  const convs = await tx.objectStore('conversations').getAll();
  
  for (const conv of convs) {
    if (conv.namespace === namespace) {
      await tx.objectStore('conversations').delete(conv.id);
      const msgKeys = await tx.objectStore('messages').index('idx_conversationId').getAllKeys(conv.id);
      for (const k of msgKeys) {
        await tx.objectStore('messages').delete(k);
      }
    }
  }
  await tx.done;
}

export async function exportAllConversations(namespace: 'guest' | 'owner'): Promise<string> {
  const convs = await getConversations(namespace);
  const data: { conversation: Conversation; messages: Message[] }[] = [];
  
  for (const conv of convs) {
    const msgs = await getMessages(conv.id);
    data.push({ conversation: conv, messages: msgs });
  }

  return JSON.stringify({
    version: '1.0',
    exportedAt: new Date().toISOString(),
    namespace,
    conversations: data,
  }, null, 2);
}

export async function exportConversationAsMarkdown(conversationId: string): Promise<string> {
  const conv = await getConversation(conversationId);
  if (!conv) throw new Error('Conversation not found');
  const msgs = await getMessages(conversationId);

  let md = `# ${conv.title}\n\n`;
  md += `*Exported from AyushLM on ${new Date().toLocaleString()}*\n\n---\n\n`;

  for (const m of msgs) {
    const author = m.role === 'user' ? '### User' : '### AyushLM';
    md += `${author}\n\n${m.content}\n\n`;
  }
  return md;
}

export async function importConversationsBackup(jsonData: string, targetNamespace: 'guest' | 'owner'): Promise<number> {
  const parsed = JSON.parse(jsonData);
  if (!parsed.conversations || !Array.isArray(parsed.conversations)) {
    throw new Error('Invalid backup format: missing conversations array');
  }

  const db = await getDB();
  let importedCount = 0;

  for (const item of parsed.conversations) {
    if (!item.conversation || !item.conversation.id) continue;
    const tx = db.transaction(['conversations', 'messages'], 'readwrite');
    const conv: Conversation = {
      ...item.conversation,
      namespace: targetNamespace,
      updatedAt: Date.now(),
    };
    await tx.objectStore('conversations').put(conv);

    if (Array.isArray(item.messages)) {
      for (const msg of item.messages) {
        await tx.objectStore('messages').put(msg);
      }
    }
    await tx.done;
    importedCount++;
  }

  return importedCount;
}

export async function ensureDurableStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (!isPersisted) {
      return navigator.storage.persist();
    }
    return true;
  }
  return false;
}
