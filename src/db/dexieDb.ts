import Dexie, { type Table } from "dexie";

// Define Interfaces for our database
export interface DexieSession {
  key: string; // e.g. "current_user", "server_url"
  value: any;
}

export interface DexieUser {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  profilePhoto?: string;
  onlineStatus?: "online" | "offline";
  lastSeen?: number;
}

export interface DexieMessage {
  id: string; // Message ID (Firebase key or local temporary ID)
  chatId: string; // Combined sorted individual user IDs or group ID
  senderId: string;
  receiverId?: string; // Empty for group chat
  groupId?: string; // Empty for private chat
  type: "text" | "file";
  content: string; // Text content or download URL
  fileName?: string;
  fileUrl?: string;
  fileSize?: number;
  fileType?: string;
  timestamp: number;
  status: "sending" | "sent" | "delivered" | "seen";
  replyTo?: string | null;
  forwarded?: boolean;
  star?: boolean;
}

export interface DexieChat {
  chatId: string; // User ID or group ID
  type: "private" | "group";
  displayName: string;
  username?: string;
  profilePhoto?: string;
  lastMessageContent: string;
  lastMessageTime: number;
  unreadCount: number;
  pinned?: boolean;
}

export interface DexieMedia {
  url: string; // local blob URL or file server URL
  blob: Blob;
  filename: string;
  timestamp: number;
}

export interface DexiePendingMessage {
  id: string; // temporary generated ID
  chatId: string;
  senderId: string;
  receiverId?: string;
  groupId?: string;
  type: "text" | "file";
  content: string;
  fileName?: string;
  fileUrl?: string;
  fileSize?: number;
  fileType?: string;
  timestamp: number;
  replyTo?: string | null;
}

export interface DexiePendingUpload {
  id: string; // unique ID
  chatId: string;
  receiverId?: string;
  groupId?: string;
  fileBlob: Blob; // The actual file in IndexedDB
  fileName: string;
  fileSize: number;
  fileType: string;
  timestamp: number;
}

export interface DexieSetting {
  key: string; // e.g. "theme", "sounds_enabled", "notifications_enabled"
  value: any;
}

export class ChatWhatDexieDB extends Dexie {
  session!: Table<DexieSession, string>;
  users!: Table<DexieUser, string>;
  messages!: Table<DexieMessage, string>;
  cachedChats!: Table<DexieChat, string>;
  cachedMedia!: Table<DexieMedia, string>;
  pendingMessages!: Table<DexiePendingMessage, string>;
  pendingUploads!: Table<DexiePendingUpload, string>;
  settings!: Table<DexieSetting, string>;

  constructor() {
    super("chatwhat_db");
    this.version(1).stores({
      session: "key",
      users: "uid, username",
      messages: "id, chatId, timestamp, status",
      cachedChats: "chatId, lastMessageTime, pinned",
      cachedMedia: "url",
      pendingMessages: "id, chatId",
      pendingUploads: "id, chatId",
      settings: "key",
    });
  }
}

export const db = new ChatWhatDexieDB();
