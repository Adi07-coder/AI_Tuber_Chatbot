// ===== IndexedDB Service for Chat Persistence =====
// Uses raw IndexedDB (no idb library dependency)

const DB_NAME = 'friday-chat-db';
const DB_VERSION = 1;

// ===== Types =====
export interface ConversationRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
  messageCount: number;
  preview: string;
  archived: boolean;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  timestamp: number;
  status: 'sending' | 'sent' | 'streaming' | 'done' | 'error';
  inputType: 'text' | 'voice';
  mood?: string;
  emotion?: string;
}

// ===== DB Init =====
let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };

    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Conversations store
      if (!db.objectStoreNames.contains('conversations')) {
        const convStore = db.createObjectStore('conversations', { keyPath: 'id' });
        convStore.createIndex('createdAt', 'createdAt', { unique: false });
        convStore.createIndex('lastMessageAt', 'lastMessageAt', { unique: false });
        convStore.createIndex('archived', 'archived', { unique: false });
      }

      // Messages store
      if (!db.objectStoreNames.contains('messages')) {
        const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
        msgStore.createIndex('conversationId', 'conversationId', { unique: false });
        msgStore.createIndex('createdAt', 'createdAt', { unique: false });
        msgStore.createIndex('conversationId_createdAt', ['conversationId', 'createdAt'], { unique: false });
      }
    };
  });

  return dbPromise;
}

// ===== Generic helpers =====
function txGet<T>(
  db: IDBDatabase,
  storeName: string,
  key: string
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function txPut<T>(
  db: IDBDatabase,
  storeName: string,
  value: T
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

function txDelete(
  db: IDBDatabase,
  storeName: string,
  key: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function txGetAllByIndex<T>(
  db: IDBDatabase,
  storeName: string,
  indexName: string,
  query: IDBValidKey | IDBKeyRange
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const index = store.index(indexName);
    const req = index.getAll(query);
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

function txGetAll<T>(
  db: IDBDatabase,
  storeName: string
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

function txClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ===== Conversation Operations =====

export async function createConversation(
  id: string,
  title: string
): Promise<ConversationRecord> {
  const db = await openDB();
  const now = Date.now();
  const conv: ConversationRecord = {
    id,
    title,
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
    messageCount: 0,
    preview: '',
    archived: false,
  };
  await txPut<ConversationRecord>(db, 'conversations', conv);
  return conv;
}

export async function getConversations(): Promise<ConversationRecord[]> {
  const db = await openDB();
  const all = await txGetAll<ConversationRecord>(db, 'conversations');
  return all
    .filter((c) => !c.archived)
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

export async function getConversationMessages(
  conversationId: string
): Promise<MessageRecord[]> {
  const db = await openDB();
  const msgs = await txGetAllByIndex<MessageRecord>(
    db,
    'messages',
    'conversationId',
    IDBKeyRange.only(conversationId)
  );
  return msgs.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveMessage(
  msg: MessageRecord
): Promise<void> {
  const db = await openDB();
  await txPut<MessageRecord>(db, 'messages', msg);

  // Update conversation metadata
  const conv = await txGet<ConversationRecord>(db, 'conversations', msg.conversationId);
  if (conv) {
    const updated: ConversationRecord = {
      ...conv,
      updatedAt: Date.now(),
      lastMessageAt: msg.createdAt,
      messageCount: conv.messageCount + 1,
      preview: msg.role === 'user'
        ? msg.content.slice(0, 100)
        : conv.preview || msg.content.slice(0, 100),
    };
    await txPut<ConversationRecord>(db, 'conversations', updated);
  }
}

export async function updateMessage(
  id: string,
  patch: Partial<Pick<MessageRecord, 'content' | 'status'>>
): Promise<void> {
  const db = await openDB();
  const existing = await txGet<MessageRecord>(db, 'messages', id);
  if (existing) {
    await txPut<MessageRecord>(db, 'messages', { ...existing, ...patch });
  }
}

export async function updateConversation(
  id: string,
  patch: Partial<Omit<ConversationRecord, 'id'>>
): Promise<void> {
  const db = await openDB();
  const existing = await txGet<ConversationRecord>(db, 'conversations', id);
  if (existing) {
    await txPut<ConversationRecord>(db, 'conversations', {
      ...existing,
      ...patch,
      updatedAt: Date.now(),
    });
  }
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await openDB();

  // Delete all messages for this conversation
  const msgs = await txGetAllByIndex<MessageRecord>(
    db,
    'messages',
    'conversationId',
    IDBKeyRange.only(id)
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('messages', 'readwrite');
    let pending = msgs.length;
    if (pending === 0) { resolve(); return; }
    for (const msg of msgs) {
      const req = tx.objectStore('messages').delete(msg.id);
      req.onsuccess = () => { pending--; if (pending === 0) resolve(); };
      req.onerror = () => reject(req.error);
    }
  });

  await txDelete(db, 'conversations', id);
}

export async function clearAllConversations(): Promise<void> {
  const db = await openDB();
  await txClear(db, 'messages');
  await txClear(db, 'conversations');
}

export async function searchConversations(
  query: string
): Promise<ConversationRecord[]> {
  if (!query.trim()) return getConversations();
  const all = await getConversations();
  const q = query.toLowerCase();
  return all.filter(
    (c) =>
      c.title.toLowerCase().includes(q) ||
      c.preview.toLowerCase().includes(q)
  );
}

export function generateTitle(firstMessage: string): string {
  const trimmed = firstMessage.trim();
  if (trimmed.length <= 40) return trimmed;
  // Try to cut at word boundary
  const cut = trimmed.slice(0, 40);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut) + '…';
}

// ===== Export / Import =====
export interface ExportData {
  exportedAt: number;
  version: number;
  conversations: ConversationRecord[];
  messages: MessageRecord[];
}

export async function exportAllData(): Promise<ExportData> {
  const db = await openDB();
  const conversations = await txGetAll<ConversationRecord>(db, 'conversations');
  const messages = await txGetAll<MessageRecord>(db, 'messages');
  return {
    exportedAt: Date.now(),
    version: DB_VERSION,
    conversations,
    messages,
  };
}

export async function importData(data: ExportData): Promise<void> {
  const db = await openDB();
  for (const conv of data.conversations) {
    await txPut<ConversationRecord>(db, 'conversations', conv);
  }
  for (const msg of data.messages) {
    await txPut<MessageRecord>(db, 'messages', msg);
  }
}
