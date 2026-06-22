export interface UserProfile {
  uid: string;
  username: string; // telegram style without the '@' inside state, but showing prefix
  displayName: string;
  bio?: string;
  profilePhoto?: string;
  onlineStatus?: "online" | "offline";
  lastSeen?: number;
}

export type MessageStatus = "sending" | "sent" | "delivered" | "seen";

export interface Message {
  id: string;
  senderId: string;
  type: "text" | "file";
  content: string; // The text content of the message OR the file server url
  timestamp: number;
  status: MessageStatus;
  
  // File properties
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  fileUrl?: string;

  // Rich metadata
  replyTo?: string | null; // Message id being replied to
  forwarded?: boolean;
  starredBy?: { [uid: string]: boolean }; // Star status
  reactions?: { [uid: string]: string }; // Map of userIds to emojis
  edited?: boolean;
}

export interface GroupInfo {
  groupId: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: number;
  groupPhoto?: string;
  members: { [uid: string]: boolean };
  admins: { [uid: string]: boolean };
}

export interface DirectChat {
  chatId: string;
  type: "private" | "group";
  displayName: string;
  username?: string;
  profilePhoto?: string;
  lastMessageContent: string;
  lastMessageTime: number;
  unreadCount: number;
}
