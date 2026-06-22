import React, { useState, useEffect, useRef } from "react";
import { 
  auth, 
  rtdb 
} from "./firebaseConfig";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail
} from "firebase/auth";
import { 
  ref, 
  set, 
  push, 
  onValue, 
  off, 
  update, 
  onChildAdded,
  onDisconnect,
  get
} from "firebase/database";
import { 
  db, 
  DexieUser, 
  DexieMessage, 
  DexieChat,
  DexiePendingMessage,
  DexiePendingUpload
} from "./db/dexieDb";
import { useLiveQuery } from "dexie-react-hooks";
import { 
  testServerConnection, 
  uploadFileToServer, 
  formatServerUrl 
} from "./api";
import { 
  Send, 
  Search, 
  Phone, 
  Video, 
  Settings, 
  LogOut, 
  FolderSync, 
  Menu, 
  Check, 
  CheckCheck, 
  Paperclip, 
  Mic, 
  Square, 
  UserPlus, 
  Users, 
  ArrowLeft, 
  Lock, 
  Sun, 
  Moon, 
  User, 
  UploadCloud, 
  Download, 
  Heart, 
  Smile, 
  Star, 
  Plus, 
  FileText, 
  CornerUpLeft, 
  Forward, 
  Trash2, 
  Edit3, 
  Pin, 
  X,
  Volume2,
  FileCode,
  Image as ImageIcon,
  MessageCircle,
  HelpCircle,
  ShieldCheck,
  Smartphone,
  Globe,
  PlusCircle,
  FileArchive,
  RefreshCw,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  // Global configurations
  const [serverUrl, setServerUrl] = useState<string>(() => localStorage.getItem("chatwhat_server") || "");
  const [isServerConnected, setIsServerConnected] = useState<boolean>(false);
  const [connectingServer, setConnectingServer] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string>("");
  const [serverDeferred, setServerDeferred] = useState<boolean>(() => localStorage.getItem("chatwhat_server_deferred") === "true");

  // Auth States
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authDisplayName, setAuthDisplayName] = useState<string>("");
  const [authUsername, setAuthUsername] = useState<string>("");
  const [authBio, setAuthBio] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  const [authFeedback, setAuthFeedback] = useState<string>("");

  // Settings & Navigation
  const [currentView, setCurrentView] = useState<"chat_list" | "active_chat" | "settings" | "online_users" | "search_users" | "group_creation" | "shared_media">("chat_list");
  const [theme, setTheme] = useState<"light" | "dark animate">(() => (localStorage.getItem("chatwhat_theme") as any) || "dark animate");
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [activeChatType, setActiveChatType] = useState<"private" | "group" | "gemini_ai">("private");

  // Interaction / Active UI States
  const [typedMessage, setTypedMessage] = useState<string>("");
  const [isPeerTyping, setIsPeerTyping] = useState<boolean>(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [replyingMessage, setReplyingMessage] = useState<DexieMessage | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<DexieMessage | null>(null);
  const [globalUsersSearch, setGlobalUsersSearch] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [allRegisteredUsers, setAllRegisteredUsers] = useState<any[]>([]);
  const [onlinePresenceMap, setOnlinePresenceMap] = useState<{ [uid: string]: any }>({});
  
  // Media Sharing / Voice Recorder States
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [voiceDuration, setVoiceDuration] = useState<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Group Details States
  const [groupName, setGroupName] = useState<string>("");
  const [groupDescription, setGroupDescription] = useState<string>("");
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);

  // Local Offline queue tracking
  const isOnline = navigator.onLine;
  const [syncStatus, setSyncStatus] = useState<string>("Synced");

  // Load IndexedDB live queries
  const cachedChats = useLiveQuery(() => db.cachedChats.orderBy("lastMessageTime").reverse().toArray()) || [];
  const activeChatMessages = useLiveQuery(() => 
    activeChatId ? db.messages.where("chatId").equals(activeChatId).sortBy("timestamp") : Promise.resolve([])
  ) || [];
  const pendingMessagesList = useLiveQuery(() => db.pendingMessages.toArray()) || [];
  const pendingUploadsList = useLiveQuery(() => db.pendingUploads.toArray()) || [];

  // ----------------------------------------------------
  // INITIALIZATION & CONNECTION EFFECTS
  // ----------------------------------------------------
  useEffect(() => {
    // Theme toggle applicator
    const rootClass = document.documentElement.classList;
    if (theme.includes("dark")) {
      rootClass.add("dark");
    } else {
      rootClass.remove("dark");
    }
    localStorage.setItem("chatwhat_theme", theme);
  }, [theme]);

  // Test Server on load if URL is saved
  useEffect(() => {
    if (serverUrl) {
      setConnectingServer(true);
      testServerConnection(serverUrl).then((res) => {
        if (res.success) {
          setIsServerConnected(true);
          setServerError("");
        } else {
          setIsServerConnected(false);
          setServerError("🔴 File Server URL unreachable. Please recheck server connection.");
        }
        setConnectingServer(false);
      });
    }
  }, []);

  // Monitor Offline queues
  useEffect(() => {
    const handleOnlineStatus = () => {
      if (navigator.onLine) {
        processOfflineQueues();
      }
    };
    window.addEventListener("online", handleOnlineStatus);
    window.addEventListener("offline", handleOnlineStatus);
    return () => {
      window.removeEventListener("online", handleOnlineStatus);
      window.removeEventListener("offline", handleOnlineStatus);
    };
  }, [serverUrl, user]);

  // Auto scroll messages
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeChatMessages]);

  // Firebase auth state observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        // Persist session key
        await db.session.put({ key: "current_user", value: { uid: currentUser.uid, email: currentUser.email } });
        
        // Start Firebase Presence system
        setupUserPresence(currentUser.uid);
        // Sync Realtime Users Directory
        syncUsersAndProfile(currentUser.uid);
        // Sync Live Private/Group messages
        subscribeToLiveMessages(currentUser.uid);
      } else {
        setUser(null);
        await db.session.delete("current_user");
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // ----------------------------------------------------
  // FIREBASE USER PRESENCE SYSTEM
  // ----------------------------------------------------
  const setupUserPresence = (userId: string) => {
    const presenceRef = ref(rtdb, `presence/${userId}`);
    const connectedRef = ref(rtdb, ".info/connected");

    onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        // When I disconnect, change status in Realtime Database to offline
        onDisconnect(presenceRef).set({
          status: "offline",
          lastSeen: Date.now()
        }).then(() => {
          // Set status to online
          set(presenceRef, {
            status: "online",
            lastSeen: Date.now()
          });
          // Also set online inside the users register
          update(ref(rtdb, `users/${userId}`), {
            onlineStatus: "online",
            lastSeen: Date.now()
          });
        });
      }
    });

    // Listen to all users' presence
    const allPresenceRef = ref(rtdb, "presence");
    onValue(allPresenceRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        setOnlinePresenceMap(val);
      }
    });
  };

  // Synchronize dynamic profile data and users directory
  const syncUsersAndProfile = (myId: string) => {
    const usersRef = ref(rtdb, "users");
    onValue(usersRef, async (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const usersList: any[] = [];
        for (const uid in data) {
          const u = data[uid];
          // Put in indexedDB for ultra-fast local directory caching
          await db.users.put({
            uid,
            username: u.username || `user_${uid.slice(0, 5)}`,
            displayName: u.displayName || "ChatWhat-user",
            bio: u.bio || "Available on ChatWhat",
            profilePhoto: u.profilePhoto || "",
            onlineStatus: u.onlineStatus || "offline",
            lastSeen: u.lastSeen || 0
          });
          usersList.push({ uid, ...u });
        }
        setAllRegisteredUsers(usersList);
      }
    });
  };

  // ----------------------------------------------------
  // MESSAGES LISTENING SYSTEM (REALTIME)
  // ----------------------------------------------------
  const subscribeToLiveMessages = (myId: string) => {
    // Listen to all typing statuses for chats
    const typingRef = ref(rtdb, "typing");
    onValue(typingRef, (snapshot) => {
      const val = snapshot.val();
      if (val && activeChatId) {
        const peerTyping = val[activeChatId]?.[Object.keys(val[activeChatId]).find(k => k !== myId) || ""];
        setIsPeerTyping(!!peerTyping);
      } else {
        setIsPeerTyping(false);
      }
    });

    // Listen for new messages incoming to my chats
    const messagesRef = ref(rtdb, "messages");
    // We fetch current messages snapshot and subscribe for additions
    onValue(messagesRef, async (snapshot) => {
      const data = snapshot.val();
      if (!data) return;

      for (const chatId in data) {
        // Only process chats that involve me
        // A private chat has chatId like 'uid1_uid2' or is a group chat at standard group name
        const isMyPrivateChat = chatId.includes(myId);
        
        // Check group membership locally or in Firebase
        let belongsToGroup = false;
        if (chatId.startsWith("group_")) {
          // Check if myId is a member
          const groupSnap = await get(ref(rtdb, `group_members/${chatId}/${myId}`));
          belongsToGroup = groupSnap.exists();
        }

        if (isMyPrivateChat || belongsToGroup) {
          const chatMessagesObject = data[chatId];
          let lastMessageText = "";
          let lastMsgTime = Date.now();

          for (const msgId in chatMessagesObject) {
            const m = chatMessagesObject[msgId];
            
            // Save to Dexie local DB to ensure Offline cache
            const existingLocally = await db.messages.get(msgId);
            if (!existingLocally) {
              await db.messages.put({
                id: msgId,
                chatId: chatId,
                senderId: m.senderId,
                type: m.type,
                content: m.content,
                fileName: m.fileName || undefined,
                fileUrl: m.fileUrl || undefined,
                fileSize: m.fileSize || undefined,
                fileType: m.fileType || undefined,
                timestamp: m.timestamp,
                status: m.senderId === myId ? "sent" : "seen", // Update receipts
                replyTo: m.replyTo || null,
                forwarded: m.forwarded || false,
                star: m.star || false
              });
            }

            lastMessageText = m.type === "file" ? `📁 ${m.fileName}` : m.content;
            lastMsgTime = m.timestamp;
          }

          // Compute Peer profile representation
          let displayTitle = "Group Chat";
          let userAvatar = "";
          let userHandle = "";

          if (chatId.startsWith("group_")) {
            const gSnap = await get(ref(rtdb, `groups/${chatId}`));
            if (gSnap.exists()) {
              const gInfo = gSnap.val();
              displayTitle = gInfo.name;
              userAvatar = gInfo.groupPhoto || "";
            }
          } else {
            // Find peer user id
            const peerId = chatId.split("_").find(id => id !== myId) || "";
            const peerSnap = await get(ref(rtdb, `users/${peerId}`));
            if (peerSnap.exists()) {
              const peer = peerSnap.val();
              displayTitle = peer.displayName || peer.username;
              userAvatar = peer.profilePhoto || "";
              userHandle = peer.username ? `@${peer.username}` : "";
            }
          }

          // Put into dynamic local chat summaries list
          await db.cachedChats.put({
            chatId: chatId,
            type: chatId.startsWith("group_") ? "group" : "private",
            displayName: displayTitle,
            username: userHandle,
            profilePhoto: userAvatar,
            lastMessageContent: lastMessageText,
            lastMessageTime: lastMsgTime,
            unreadCount: 0 // set to 0 for simplicity, or we can audit read index
          });
        }
      }
    });
  };

  // ----------------------------------------------------
  // ACTION handlers (SEND, RECORD, SEEDED CONFIGS)
  // ----------------------------------------------------
  const handleServerConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUrl.trim()) {
      setServerError("Please enter a valid File Server URL!");
      return;
    }
    setConnectingServer(true);
    setServerError("");
    
    const checked = await testServerConnection(serverUrl);
    if (checked.success) {
      setIsServerConnected(true);
      localStorage.setItem("chatwhat_server", formatServerUrl(serverUrl));
      setAuthFeedback("✅ File Server Connected Successfully");
    } else {
      setIsServerConnected(false);
      setServerError(`❌ Server Error: ${checked.message}`);
    }
    setConnectingServer(false);
  };

  const handleDisconnectServer = () => {
    setIsServerConnected(false);
    setServerDeferred(false);
    localStorage.removeItem("chatwhat_server");
    localStorage.removeItem("chatwhat_server_deferred");
    setServerUrl("");
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthFeedback("");

    if (!authUsername.trim() || !authDisplayName.trim()) {
      setAuthError("Please fill out username and display name");
      return;
    }

    const cleanUsername = authUsername.trim().toLowerCase().replace("@", "");

    try {
      // 1. Create authenticated user first (guarantees auth != null for subsequent writes/reads)
      const cred = await createUserWithEmailAndPassword(auth, authEmail, authPassword);
      const myId = cred.user.uid;

      try {
        // 2. Double-check username reservation
        const usernameSnap = await get(ref(rtdb, `usernames/${cleanUsername}`));
        if (usernameSnap.exists() && usernameSnap.val() !== myId) {
          await cred.user.delete();
          setAuthError("Username already taken. Please choose another one.");
          return;
        }

        // 3. Update Native firebase displayname
        await updateProfile(cred.user, {
          displayName: authDisplayName
        });

        // 4. Register Username reservation & user Profile together
        await set(ref(rtdb, `usernames/${cleanUsername}`), myId);
        await set(ref(rtdb, `users/${myId}`), {
          uid: myId,
          username: cleanUsername,
          displayName: authDisplayName,
          bio: authBio || "Just joined ChatWhat!",
          onlineStatus: "online",
          lastSeen: Date.now(),
          profilePhoto: ""
        });

        setAuthFeedback("Account Registered Successfully! Welcome.");
        setCurrentView("chat_list");
      } catch (innerErr: any) {
        // Safe rollback in case of validation/write failures
        await cred.user.delete();
        throw innerErr;
      }
    } catch (err: any) {
      setAuthError(err.message || "Registration failed");
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthFeedback("");

    try {
      await signInWithEmailAndPassword(auth, authEmail, authPassword);
      setAuthFeedback("Logged in successfully!");
      setCurrentView("chat_list");
    } catch (e: any) {
      setAuthError(e.message || "Invalid credentials credentials");
    }
  };

  const handleLogout = async () => {
    if (user) {
      // Unset presence online indicator safely
      await set(ref(rtdb, `presence/${user.uid}`), {
        status: "offline",
        lastSeen: Date.now()
      });
      await update(ref(rtdb, `users/${user.uid}`), {
        onlineStatus: "offline",
        lastSeen: Date.now()
      });
      await signOut(auth);
      setUser(null);
      setCurrentView("chat_list");
    }
  };

  // ----------------------------------------------------
  // MESSAGING CORE LOGIC
  // ----------------------------------------------------
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!typedMessage.trim() && !replyingMessage) return;

    const myId = user?.uid;
    if (!myId || !activeChatId) return;

    const tempMessageText = typedMessage;
    setTypedMessage("");

    // Setup message structure
    const messagePayload: Partial<DexieMessage> = {
      id: "local_" + Date.now() + Math.round(Math.random() * 100),
      chatId: activeChatId,
      senderId: myId,
      type: "text",
      content: tempMessageText,
      timestamp: Date.now(),
      status: "sending",
      replyTo: replyingMessage ? replyingMessage.id : null
    };

    setReplyingMessage(null);

    // If Offline: Queue messages locally
    if (!navigator.onLine) {
      setSyncStatus("Queued Unsent");
      // Add to dexie messages so it displays instantly in the chat UI as sending
      await db.messages.put(messagePayload as DexieMessage);
      await db.pendingMessages.put({
        id: messagePayload.id!,
        chatId: activeChatId,
        senderId: myId,
        type: "text",
        content: tempMessageText,
        timestamp: messagePayload.timestamp!,
        replyTo: messagePayload.replyTo
      });
      return;
    }

    // Interactive custom Gemini AI Direct connection in Chat List!
    if (activeChatType === "gemini_ai") {
      // Store user prompt locally in dexie
      const userMsgId = "gemini_prompt_" + Date.now();
      const userMsg: DexieMessage = {
        id: userMsgId,
        chatId: activeChatId,
        senderId: myId,
        type: "text",
        content: tempMessageText,
        timestamp: Date.now(),
        status: "seen"
      };
      await db.messages.put(userMsg);

      // Trigger Gemini response via server REST endpoint
      triggerGeminiChatbotResponse(tempMessageText);
      return;
    }

    // standard RTDB publish
    try {
      const messagesRef = ref(rtdb, `messages/${activeChatId}`);
      const newMsgRef = push(messagesRef);
      const firebasePayload = {
        senderId: messagePayload.senderId,
        type: messagePayload.type,
        content: messagePayload.content,
        timestamp: messagePayload.timestamp,
        replyTo: messagePayload.replyTo || null,
        forwarded: false
      };
      
      await set(newMsgRef, firebasePayload);
    } catch (err) {
      console.error("Firebase write error, auto-queued fallback:", err);
      // Fallback save to IndexedDB pending list
      await db.pendingMessages.put(messagePayload as DexiePendingMessage);
    }
  };

  // Server-side Gemini chat execution helper
  const triggerGeminiChatbotResponse = async (userPrompt: string) => {
    // Generate typing states
    const aiId = "gemini_thinking_" + Date.now();
    await db.messages.put({
      id: aiId,
      chatId: "gemini_companion",
      senderId: "gemini_system",
      type: "text",
      content: "🧠 Gemini is formulating an answer...",
      timestamp: Date.now(),
      status: "sending"
    });

    if (!isServerConnected) {
      await db.messages.delete(aiId);
      await db.messages.put({
        id: "gemini_err_" + Date.now(),
        chatId: "gemini_companion",
        senderId: "gemini_system",
        type: "text",
        content: "⚠️ Gemini Assistant requires a connected File Server URL. Please configure the File Server URL in Settings to activate the AI Companion!",
        timestamp: Date.now(),
        status: "seen"
      });
      return;
    }

    try {
      // Gather conversation context from IndexedDB
      const history = await db.messages.where("chatId").equals("gemini_companion").sortBy("timestamp");
      const cleanHistory = history
        .filter(m => m.id !== aiId)
        .slice(-6) // Send up to last 6 messages
        .map(m => ({
          role: m.senderId === user.uid ? "user" : "model",
          parts: [{ text: m.content }]
        }));

      // Post of Gemini helper proxy API endpoint
      const response = await fetch(`${formatServerUrl(serverUrl)}/api/gemini`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: cleanHistory,
          systemInstruction: "You are CHATWHAT's integrated Smart Personal Assistant. Be concise, highly helpful, bulletproof to code and files, and friendly."
        })
      });

      const res = await response.json();
      await db.messages.delete(aiId); // remove temporary thinking item

      const aiReply = res.text || "I was unable to answer. Please test your GEMINI_API_KEY environment config variables.";
      await db.messages.put({
        id: "gemini_ans_" + Date.now(),
        chatId: "gemini_companion",
        senderId: "gemini_system",
        type: "text",
        content: aiReply,
        timestamp: Date.now(),
        status: "seen"
      });
    } catch (e: any) {
      await db.messages.delete(aiId);
      await db.messages.put({
        id: "gemini_err_" + Date.now(),
        chatId: "gemini_companion",
        senderId: "gemini_system",
        type: "text",
        content: `❌ Error connecting to Gemini proxy backend: ${e.message}. Double-check your server is running.`,
        timestamp: Date.now(),
        status: "seen"
      });
    }
  };

  // ----------------------------------------------------
  // MULTIME-MEDIA & RECORDING FLOWS
  // ----------------------------------------------------
  const handleAttachFileClick = () => {
    if (!isServerConnected) {
      alert("⚠️ File sharing requires a connected File Server URL. Please configure or verify your server connection in Settings.");
      return;
    }
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];

    const myId = user?.uid;
    if (!myId || !activeChatId) return;

    // Trigger local display preview immediately as inline loading
    const localBlobUrl = URL.createObjectURL(file);
    const tempMsgId = "local_upload_" + Date.now();

    // Store upload task as pending queue block
    await db.pendingUploads.put({
      id: tempMsgId,
      chatId: activeChatId,
      receiverId: activeChatId.startsWith("group_") ? undefined : activeChatId.split("_").find(id => id !== myId),
      groupId: activeChatId.startsWith("group_") ? activeChatId : undefined,
      fileBlob: file,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      timestamp: Date.now()
    });

    // Populate temporary local UI preview
    await db.messages.put({
      id: tempMsgId,
      chatId: activeChatId,
      senderId: myId,
      type: "file",
      content: localBlobUrl,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      fileUrl: localBlobUrl,
      timestamp: Date.now(),
      status: "sending"
    });

    if (navigator.onLine) {
      processOfflineQueues();
    } else {
      setSyncStatus("Queued Upload");
    }
  };

  // Native HTML5 Voice Recorder
  const startVoiceRecording = async () => {
    if (!isServerConnected) {
      alert("⚠️ Voice recordings require a connected File Server URL. Please configure or verify your server connection in Settings.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/ogg; codecs=opus" });
        const voiceFileName = `VoiceNote-${Date.now()}.ogg`;
        const myId = user?.uid;

        if (myId && activeChatId) {
          const tempMsgId = "voice_upload_" + Date.now();
          const localUrl = URL.createObjectURL(audioBlob);

          // Save pending upload representation
          await db.pendingUploads.put({
            id: tempMsgId,
            chatId: activeChatId,
            fileBlob: audioBlob,
            fileName: voiceFileName,
            fileSize: audioBlob.size,
            fileType: "audio/ogg",
            timestamp: Date.now()
          });

          // Show immediate local waveform preview
          await db.messages.put({
            id: tempMsgId,
            chatId: activeChatId,
            senderId: myId,
            type: "file",
            content: localUrl,
            fileName: voiceFileName,
            fileSize: audioBlob.size,
            fileType: "audio/ogg",
            fileUrl: localUrl,
            timestamp: Date.now(),
            status: "sending"
          });

          if (navigator.onLine) {
            processOfflineQueues();
          }
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setVoiceDuration(0);
      voiceTimerRef.current = setInterval(() => {
        setVoiceDuration(prev => prev + 1);
      }, 1000);
    } catch (e: any) {
      alert(`Unable to access micro: ${e.message}`);
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      // Stop all tracks to free microphone access
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      setIsRecording(false);
      clearInterval(voiceTimerRef.current);
    }
  };

  // ----------------------------------------------------
  // OFFLINE SYNC PROCESSING SYSTEM
  // ----------------------------------------------------
  const processOfflineQueues = async () => {
    if (!navigator.onLine || !user) return;
    setSyncStatus("Synchronizing...");

    try {
      // 1. Process pending file uploads
      const pendingUploads = await db.pendingUploads.toArray();
      for (const upload of pendingUploads) {
        try {
          // Upload payload to Multer backend
          const fileUrl = await uploadFileToServer(serverUrl, upload.fileBlob, upload.fileName);
          
          // Publish finalized message to Firebase Realtime Database
          const messagesRef = ref(rtdb, `messages/${upload.chatId}`);
          const newMsgRef = push(messagesRef);
          await set(newMsgRef, {
            senderId: user.uid,
            type: "file",
            content: fileUrl,
            fileName: upload.fileName,
            fileSize: upload.fileSize,
            fileType: upload.fileType,
            fileUrl: fileUrl,
            timestamp: upload.timestamp
          });

          // Delete temporary uploaded records
          await db.pendingUploads.delete(upload.id);
          await db.messages.delete(upload.id);
        } catch (err) {
          console.error("Refused upload sync task error:", err);
        }
      }

      // 2. Process pending text messages
      const pendingMsgs = await db.pendingMessages.toArray();
      for (const pMsg of pendingMsgs) {
        try {
          const messagesRef = ref(rtdb, `messages/${pMsg.chatId}`);
          const newMsgRef = push(messagesRef);
          await set(newMsgRef, {
            senderId: pMsg.senderId,
            type: pMsg.type,
            content: pMsg.content,
            timestamp: pMsg.timestamp,
            replyTo: pMsg.replyTo || null,
            forwarded: false
          });

          await db.pendingMessages.delete(pMsg.id);
          await db.messages.delete(pMsg.id);
        } catch (err) {
          console.error("Refused text sync task error:", err);
        }
      }

      setSyncStatus("Synced");
    } catch (e) {
      console.error("Sync orchestration error:", e);
      setSyncStatus("Sync Paused");
    }
  };

  // ----------------------------------------------------
  // MESSAGES INTERACTIONS (REACTIONS, EDIT, STAR, FORWARD)
  // ----------------------------------------------------
  const toggleStarMessage = async (msgId: string, currentStarValue: boolean) => {
    await db.messages.update(msgId, { star: !currentStarValue });
    // Update live database if online
    if (navigator.onLine && activeChatId) {
      update(ref(rtdb, `messages/${activeChatId}/${msgId}`), {
        star: !currentStarValue
      });
    }
  };

  const deleteMessage = async (msgId: string) => {
    await db.messages.delete(msgId);
    if (navigator.onLine && activeChatId) {
      set(ref(rtdb, `messages/${activeChatId}/${msgId}`), null);
    }
  };

  // Profile update handler
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAuthError("");
    setAuthFeedback("");

    try {
      await set(ref(rtdb, `users/${user.uid}`), {
        uid: user.uid,
        username: authUsername.trim() || `user_${user.uid.slice(0, 5)}`,
        displayName: authDisplayName.trim(),
        bio: authBio.trim(),
        profilePhoto: user.photoURL || "",
        onlineStatus: "online",
        lastSeen: Date.now()
      });
      setAuthFeedback("Profile updated successfully!");
    } catch (err: any) {
      setAuthError(err.message || "Failed to edit your profile");
    }
  };

  // Start new Chat selector
  const startDirectChatWithUser = async (targetUser: any) => {
    const sortedIds = [user.uid, targetUser.uid].sort();
    const chatId = `${sortedIds[0]}_${sortedIds[1]}`;

    // Seed chat metadata locally
    await db.cachedChats.put({
      chatId: chatId,
      type: "private",
      displayName: targetUser.displayName || targetUser.username,
      username: `@${targetUser.username}`,
      profilePhoto: targetUser.profilePhoto || "",
      lastMessageContent: "Click to start talking",
      lastMessageTime: Date.now(),
      unreadCount: 0
    });

    setActiveChatId(chatId);
    setActiveChatType("private");
    setCurrentView("active_chat");
  };

  // Group creation logic
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;

    const groupId = "group_" + Date.now();
    const myId = user?.uid;

    const groupPayload = {
      groupId: groupId,
      name: groupName,
      description: groupDescription || "No group description",
      createdBy: myId,
      createdAt: Date.now(),
      groupPhoto: ""
    };

    // Save group and members
    try {
      await set(ref(rtdb, `groups/${groupId}`), groupPayload);
      const membersPayload: { [uid: string]: boolean } = { [myId]: true };
      selectedGroupMembers.forEach(uid => {
        membersPayload[uid] = true;
      });
      await set(ref(rtdb, `group_members/${groupId}`), membersPayload);

      // Add default welcome text
      const newMsgRef = push(ref(rtdb, `messages/${groupId}`));
      await set(newMsgRef, {
        senderId: myId,
        type: "text",
        content: `Created group matches "${groupName}" successfully!`,
        timestamp: Date.now()
      });

      setGroupName("");
      setGroupDescription("");
      setSelectedGroupMembers([]);
      setActiveChatId(groupId);
      setActiveChatType("group");
      setCurrentView("active_chat");
    } catch (e: any) {
      alert("Error creating group: " + e.message);
    }
  };

  // ----------------------------------------------------
  // ASSISTANCE RENDERING HELPERS
  // ----------------------------------------------------
  const renderInitials = (nameStr: string) => {
    const words = nameStr.split(" ");
    return words.map(w => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  };

  // Formatter for timestamp logs
  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  // Trigger demo seeded Gemini chat
  const setupGeminiAssistantChat = async () => {
    const companionId = "gemini_companion";
    await db.cachedChats.put({
      chatId: companionId,
      type: "private",
      displayName: "Gemini Smart Companion",
      username: "@gemini",
      profilePhoto: "google_ai_avatar",
      lastMessageContent: "Let me assist you offline or complete analytical editing tasks!",
      lastMessageTime: Date.now(),
      unreadCount: 0,
      pinned: true
    });

    // Add optional default greeting
    const welcomeId = "gemini_welcome";
    const existingWelcome = await db.messages.get(welcomeId);
    if (!existingWelcome) {
      await db.messages.put({
        id: welcomeId,
        chatId: companionId,
        senderId: "gemini_system",
        type: "text",
        content: "Hi there! I am your server-side integrated Gemini Personal AI Assistant 🧠 Spark. Enter prompt questions or upload content details for analysis immediately!",
        timestamp: Date.now(),
        status: "seen"
      });
    }

    setActiveChatId(companionId);
    setActiveChatType("gemini_ai");
    setCurrentView("active_chat");
  };

  // ----------------------------------------------------
  // PRESENTATION RENDERING ROUTER
  // ----------------------------------------------------
  return (
    <div className={`min-h-screen ${theme.includes("dark") ? "bg-[#0b0e11] text-gray-100" : "bg-gray-50 text-gray-800"} font-sans antialiased overflow-x-hidden flex flex-col`}>
      
      {/* GLOBAL PWA HEADER BAR */}
      <header className={`sticky top-0 z-40 ${theme.includes("dark") ? "bg-[#121b22] border-gray-850" : "bg-indigo-600 border-indigo-700"} text-white px-4 py-3 flex items-center justify-between shadow-md border-b`}>
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center font-display font-bold text-white shadow-lg shadow-teal-500/15">
            CW
          </div>
          <div>
            <h1 className="font-display font-medium text-lg leading-tight tracking-tight">CHATWHAT</h1>
            <p className="text-[10px] text-slate-300 font-mono tracking-wider">CONNECT • SAVE • SHARE</p>
          </div>
        </div>

        {/* Sync / PWA Indicators */}
        <div className="flex items-center gap-4">
          {isServerConnected ? (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] uppercase font-mono font-bold bg-[#005c4b]/30 text-emerald-400 border border-emerald-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Upload Live
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] uppercase font-mono font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              File Server Offline
            </span>
          )}

          {/* Sync badge info */}
          <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">{syncStatus}</span>

          <button onClick={() => setTheme(prev => prev.includes("dark") ? "light" : "dark animate")} className={`p-1.5 rounded-lg ${theme.includes("dark") ? "bg-[#202c33] hover:bg-[#2a3942]" : "bg-indigo-750 hover:bg-indigo-700"} hover:text-teal-400 transition-colors`}>
            {theme.includes("dark") ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-2 sm:p-4 flex flex-col h-[calc(100vh-62px)] relative">
        <AnimatePresence mode="wait">
          
          {/* STEP 1 & 2: FILE SERVER TUNNEL SPECIFICATION */}
          {!isServerConnected && !serverDeferred && (
            <motion.div 
              id="server-connector"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="flex-1 flex items-center justify-center p-3"
            >
              <div className={`max-w-md w-full ${theme.includes("dark") ? "bg-[#121b22] border-gray-800" : "bg-white border-slate-200"} border rounded-2xl p-6 sm:p-8 text-center shadow-xl`}>
                <div className="mx-auto h-16 w-16 bg-gradient-to-br from-indigo-500 to-emerald-500 rounded-2xl flex items-center justify-center text-white text-3xl font-bold mb-4 shadow-lg shadow-indigo-500/10">
                  ⚡
                </div>
                <h2 className={`text-xl sm:text-2xl font-display font-semibold ${theme.includes("dark") ? "text-white" : "text-slate-800"} tracking-tight mb-2`}>Connect File Server</h2>
                <p className={`text-sm ${theme.includes("dark") ? "text-slate-400" : "text-slate-500"} mb-6`}>
                  Provide custom Node.js backend upload server URL to carry binary share APKs, audio recordings, and visual notes securely.
                </p>

                <form onSubmit={handleServerConnect} className="space-y-4 text-left">
                  <div>
                    <label className={`block text-xs font-mono font-bold uppercase tracking-wider ${theme.includes("dark") ? "text-slate-400" : "text-slate-500"} mb-2`}>File Server Address</label>
                    <input 
                      type="text"
                      className={`w-full px-4 py-3 ${theme.includes("dark") ? "bg-[#202c33] border-gray-800 text-white placeholder-slate-500" : "bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400"} border rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-sm`}
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      placeholder="e.g. http://192.168.0.100:3000"
                    />
                  </div>

                  {serverError && (
                    <div className="p-3 bg-rose-500/10 text-rose-400 rounded-xl text-xs border border-rose-500/20 font-sans">
                      {serverError}
                    </div>
                  )}

                  <button 
                    disabled={connectingServer}
                    type="submit"
                    className="w-full py-3 bg-[#00a884] hover:bg-[#008f70] text-white font-medium rounded-xl active:scale-95 transition cursor-pointer font-sans"
                  >
                    {connectingServer ? "Testing Tunnel..." : "Connect Server & Proceed"}
                  </button>

                  <button 
                    type="button"
                    onClick={() => {
                      setServerDeferred(true);
                      localStorage.setItem("chatwhat_server_deferred", "true");
                    }}
                    className="w-full mt-2 py-2.5 bg-transparent border border-gray-700 hover:border-gray-500 hover:text-white text-gray-400 font-medium rounded-xl transition cursor-pointer text-xs font-sans animate-fade-in"
                  >
                    Skip & Proceed with Live Messaging Only
                  </button>
                </form>

                <div className="mt-6 flex items-center justify-center gap-2 text-[11px] font-mono text-slate-400">
                  <Smartphone className="text-emerald-400" size={13} />
                  <span>Fully optimized for sketchware WebView app wrappers</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* AUTHENTICATION LAYER */}
          {(isServerConnected || serverDeferred) && !user && !authLoading && (
            <motion.div 
              id="auth-gateway"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex-1 flex items-center justify-center p-3"
            >
              <div className="max-w-md w-full bg-[#121b22] border border-gray-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative">
                
                {/* Server URL reset fallback */}
                <button 
                  onClick={handleDisconnectServer}
                  className="absolute top-4 right-4 p-2 text-gray-400 hover:text-rose-400 rounded-xl hover:bg-[#202c33] transition"
                  title="Disconnect File Server"
                >
                  <RefreshCw size={15} />
                </button>

                <div className="mb-6 text-center">
                  <h2 className="text-2xl font-display font-semibold text-white tracking-tight">
                    {isRegisterMode ? "Create ChatWhat ID" : "Welcome Back"}
                  </h2>
                  <p className="text-sm text-gray-400">
                    {isRegisterMode ? "Setup Telegram-style user and bio info" : "Access real-time secure messaging hub"}
                  </p>
                </div>

                <form onSubmit={isRegisterMode ? handleRegister : handleLogin} className="space-y-4">
                  {isRegisterMode && (
                    <>
                      <div>
                        <label className="block text-xs font-mono font-bold uppercase text-gray-400 mb-1">Telegram username (@)</label>
                        <input 
                          type="text"
                          required
                          className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono text-sm"
                          value={authUsername}
                          onChange={(e) => setAuthUsername(e.target.value)}
                          placeholder="e.g. janesmith"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-mono font-bold uppercase text-gray-400 mb-1">Display Name</label>
                        <input 
                          type="text"
                          required
                          className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          value={authDisplayName}
                          onChange={(e) => setAuthDisplayName(e.target.value)}
                          placeholder="Jane Smith"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-mono font-bold uppercase text-gray-400 mb-1">Bio (Optional)</label>
                        <input 
                          type="text"
                          className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          value={authBio}
                          onChange={(e) => setAuthBio(e.target.value)}
                          placeholder="Available on ChatWhat"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-mono font-bold uppercase text-gray-400 mb-1">Email Address</label>
                    <input 
                      type="email"
                      required
                      className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="jane@company.com"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-bold uppercase text-gray-400 mb-1">Password</label>
                    <input 
                      type="password"
                      required
                      className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>

                  {authError && (
                    <div className="p-3 bg-rose-500/10 text-rose-400 rounded-xl text-xs border border-rose-500/20">
                      {authError}
                    </div>
                  )}

                  {authFeedback && (
                    <div className="p-3 bg-[#005c4b]/30 text-emerald-400 rounded-xl text-xs border border-emerald-500/20">
                      {authFeedback}
                    </div>
                  )}

                  <button 
                    type="submit"
                    className="w-full py-3 bg-[#00a884] hover:bg-[#008f70] text-white font-medium rounded-xl transition active:scale-95 cursor-pointer"
                  >
                    {isRegisterMode ? "Create Account & Sync" : "Login Securely"}
                  </button>
                </form>

                <div className="mt-6 text-center text-sm">
                  <span className="text-gray-400">
                    {isRegisterMode ? "Already verified?" : "First time using ChatWhat?"}
                  </span>
                  <button 
                    onClick={() => {
                      setIsRegisterMode(!isRegisterMode);
                      setAuthError("");
                      setAuthFeedback("");
                    }}
                    className="ml-1.5 font-semibold text-emerald-400 hover:underline"
                  >
                    {isRegisterMode ? "Sign In" : "Register Profile"}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* APPLICATION HOMEPAGE (AUTHENTICATED SHELL WITH CHATS LISTS) */}
          {user && (isServerConnected || serverDeferred) && (
            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4 h-full">

              {/* LEFT COLUMN: NAVIGATION RAIL AND INTERACTIVE DIRECTORIES */}
              <div className={`md:col-span-5 flex flex-col h-full bg-[#121b22] border border-gray-800/80 rounded-2xl overflow-hidden shadow-lg ${currentView === "active_chat" ? "hidden md:flex" : "flex"}`}>
                
                {/* Quick tab nav header */}
                <div className="p-4 bg-[#202c33] border-b border-gray-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
                    <span className="font-display font-semibold text-white">My Conversations</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button 
                      onClick={setupGeminiAssistantChat}
                      className="p-1.5 text-gray-400 hover:text-indigo-400 rounded-lg hover:bg-[#2a3942] transition"
                      title="AI Co-pilot Spark Assistant"
                    >
                      <Sparkles size={16} className="text-indigo-400 animate-pulse" />
                    </button>
                    <button 
                      onClick={() => setCurrentView("search_users")}
                      className="p-1.5 text-gray-400 hover:text-emerald-400 rounded-lg hover:bg-[#2a3942] transition"
                      title="Search & add Users"
                    >
                      <UserPlus size={16} />
                    </button>
                    <button 
                      onClick={() => setCurrentView("group_creation")}
                      className="p-1.5 text-gray-400 hover:text-emerald-400 rounded-lg hover:bg-[#2a3942] transition"
                      title="New Group Chat"
                    >
                      <Users size={16} />
                    </button>
                    <button 
                      onClick={() => setCurrentView("settings")}
                      className="p-1.5 text-gray-400 hover:text-emerald-400 rounded-lg hover:bg-[#2a3942] transition"
                      title="Application Settings"
                    >
                      <Settings size={16} />
                    </button>
                  </div>
                </div>

                {/* SEARCH CHAT LIST INPUT */}
                <div className="p-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                    <input 
                      type="text"
                      className="w-full pl-9 pr-4 py-2 bg-[#202c33] border border-transparent rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      placeholder="Lookup locally cached conversations..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>

                {/* CACHED CHATS LISTENER */}
                <div className="flex-1 overflow-y-auto divide-y divide-gray-800/40">
                  {cachedChats.length === 0 ? (
                    <div className="h-44 flex flex-col items-center justify-center text-center p-4">
                      <MessageCircle className="text-gray-500 mb-2" size={32} />
                      <p className="text-xs text-gray-400 font-medium">No cached messages yet.</p>
                      <button 
                        onClick={() => setCurrentView("search_users")}
                        className="mt-2 text-[11px] bg-[#202c33] text-emerald-400 px-3 py-1 rounded-full font-medium hover:bg-[#2a3942] transition"
                      >
                        Find someone to chat with
                      </button>
                    </div>
                  ) : (
                    cachedChats.map((chat) => (
                      <div 
                        key={chat.chatId}
                        onClick={() => {
                          setActiveChatId(chat.chatId);
                          setActiveChatType(chat.chatId === "gemini_companion" ? "gemini_ai" : chat.type);
                          setCurrentView("active_chat");
                        }}
                        className={`p-3.5 cursor-pointer flex items-center gap-3 transition ${activeChatId === chat.chatId ? "bg-[#2a3942]" : "hover:bg-[#202c33]"}`}
                      >
                        {/* Profile photo initials or icon fallback */}
                        <div className="relative flex-shrink-0 h-11 w-11 rounded-full bg-[#1d232a] border border-gray-700 flex items-center justify-center text-gray-100 font-display font-semibold text-sm">
                          {chat.profilePhoto ? (
                            <img src={chat.profilePhoto} alt={chat.displayName} referrerPolicy="no-referrer" className="h-full w-full rounded-full object-cover" />
                          ) : (
                            renderInitials(chat.displayName)
                          )}
                          
                          {/* Active presence dot indicator */}
                          {chat.chatId !== "gemini_companion" && !chat.chatId.startsWith("group_") && (
                            <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#121b22] ${
                              onlinePresenceMap[chat.chatId.split("_").find(id => id !== user.uid) || ""]?.status === "online" 
                                ? "bg-emerald-400" 
                                : "bg-gray-500"
                            }`} />
                          )}
                        </div>

                        {/* Text summaries */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-sm text-gray-100 truncate pr-2">{chat.displayName}</span>
                            <span className="text-[10px] text-gray-400 font-mono flex-shrink-0">{formatTime(chat.lastMessageTime)}</span>
                          </div>
                          
                          <div className="flex items-center justify-between mt-0.5">
                            <p className="text-xs text-gray-400 truncate pr-4">{chat.lastMessageContent}</p>
                            {chat.pinned && (
                              <Pin size={11} className="text-emerald-400" />
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* FOOTER USER CAPTION BAR */}
                <div className="bg-[#202c33] p-3 border-t border-gray-805 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-display font-medium text-xs">
                      {renderInitials(user.displayName || "CW")}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-100">{user.displayName || "Verified User"}</h4>
                      <p className="text-[10px] text-gray-400 font-mono truncate max-w-[150px]">{user.email}</p>
                    </div>
                  </div>

                  <button 
                    onClick={handleLogout}
                    className="p-1.5 text-gray-400 hover:text-rose-450 rounded-lg hover:bg-[#2a3942] transition"
                    title="Sign Out"
                  >
                    <LogOut size={15} />
                  </button>
                </div>
              </div>


              {/* RIGHT COLUMN: ACTIVE CONVERSATION ACTIVE CONTEXT */}
              <div className={`md:col-span-7 flex flex-col h-full bg-[#0b141a] border border-gray-800/80 rounded-2xl overflow-hidden shadow-lg ${currentView !== "active_chat" ? "hidden md:flex" : "flex"}`}>
                
                {/* ACTIVE CHAT SCREEN */}
                {activeChatId ? (
                  <div className="flex-1 flex flex-col h-full relative">
                    
                    {/* CHAT CHIEF WINDOW HEADER */}
                    <div className="p-3 h-16 bg-[#202c33] border-b border-gray-800 flex items-center justify-between px-6">
                      <div className="flex items-center gap-2.5">
                        <button 
                          onClick={() => {
                            setActiveChatId(""); 
                            setCurrentView("chat_list");
                          }}
                          className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#2a3942] transition md:hidden"
                        >
                          <ArrowLeft size={16} />
                        </button>

                        {/* Title details */}
                        <div>
                          <h3 className="font-semibold text-sm text-gray-100 flex items-center gap-1.5">
                            {activeChatId === "gemini_companion" ? "Gemini Companion AI" : activeChatMessages[0]?.chatId?.startsWith("group_") ? "Team Chat" : "Secure Direct"}
                            {activeChatId === "gemini_companion" && <Sparkles size={11} className="text-emerald-450 animate-pulse" />}
                          </h3>
                          <p className="text-[10px] text-gray-400">
                            {isPeerTyping ? (
                              <span className="text-emerald-400 font-mono animate-pulse">typing...</span>
                            ) : (
                              "End-to-End synced locally"
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Header action widgets */}
                      <div className="flex items-center gap-2">
                        {activeChatId !== "gemini_companion" && (
                          <button 
                            onClick={async () => {
                              // Perform standard manual Star filter on current chat
                              const starCount = activeChatMessages.filter(m => m.star).length;
                              alert(`Stars pinned in this chat: ${starCount}`);
                            }} 
                            className="p-1.5 text-gray-400 hover:text-emerald-400 rounded-lg transition"
                            title="Filter Starred messages"
                          >
                            <Star size={15} />
                          </button>
                        )}
                        <button 
                          onClick={() => setCurrentView("shared_media")} 
                          className="p-1.5 text-gray-400 hover:text-emerald-400 rounded-lg transition"
                          title="Shared Attachments Gallery"
                        >
                          <Paperclip size={15} />
                        </button>
                      </div>
                    </div>

                    {/* CONVERSATION MESSAGE LIST SCROLLER CONTAINER */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#0b141a]">
                      {activeChatMessages.map((msg) => {
                        const isMine = msg.senderId === user.uid;
                        const isSystem = msg.senderId === "gemini_system";

                        return (
                          <div 
                            key={msg.id}
                            className={`flex ${isMine ? "justify-end" : "justify-start"} items-end gap-1.5`}
                          >
                            {/* System Avatar prefix */}
                            {isSystem && (
                              <div className="h-6 w-6 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                                AI
                              </div>
                            )}

                            {/* Message Bubble box */}
                            <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 relative shadow-md group border transition-all ${
                              isMine 
                                ? "bg-[#005c4b] border-teal-800/10 text-white rounded-tr-none" 
                                : isSystem 
                                  ? "bg-[#1d232a] border-gray-700/55 text-gray-200 rounded-tl-none"
                                  : "bg-[#202c33] border-gray-700/50 text-gray-200 rounded-tl-none"
                            }`}>
                              
                              {/* Reply indicator segment */}
                              {msg.replyTo && (
                                <div className="p-1.5 mb-1 bg-[#121b22] rounded-lg text-[10.5px] border-l-2 border-emerald-500 text-gray-400 truncate">
                                  ↪ Replying to message
                                </div>
                              )}

                              {/* TEXT MESSAGE CONTENT */}
                              {msg.type === "text" && (
                                <p className="text-xs leading-relaxed font-sans select-all whitespace-pre-wrap">{msg.content}</p>
                              )}

                              {/* ATTACHMENT SHARED FILES VIEWPORTS */}
                              {msg.type === "file" && (
                                <div className="space-y-2">
                                  {/* IMAGE PREVIEW PIPELINE */}
                                  {msg.fileType?.startsWith("image/") ? (
                                    <div className="rounded-xl overflow-hidden max-w-xs border border-gray-700">
                                      <img 
                                        src={msg.fileUrl || "/placeholder.jpg"} 
                                        alt={msg.fileName}
                                        referrerPolicy="no-referrer"
                                        className="object-cover h-36 w-full cursor-zoom-in hover:scale-102 transition duration-200"
                                        onClick={() => window.open(msg.fileUrl, "_blank")}
                                      />
                                    </div>
                                  ) : msg.fileType?.startsWith("video/") ? (
                                    // VIDEO PLAYER PIPELINE
                                    <video 
                                      src={msg.fileUrl} 
                                      controls 
                                      className="rounded-xl max-w-full h-auto max-h-48 border border-gray-700" 
                                    />
                                  ) : msg.fileType?.startsWith("audio/") ? (
                                    // VOICE / AUDIO RECORDINGS PLAYER
                                    <div className="flex items-center gap-2 p-1 border border-gray-700 rounded-xl bg-[#1d232a] max-w-sm">
                                      <Volume2 size={16} className="text-emerald-400" />
                                      <audio src={msg.fileUrl} controls className="h-8 max-w-xs scale-90" />
                                    </div>
                                  ) : (
                                    // OTHER DOCUMENTS, APK FILTERS, ZIP ARCHIVES
                                    <div className="flex items-center gap-2.5 p-2 bg-[#121b22] border border-gray-800 rounded-xl">
                                      {msg.fileName?.endsWith(".apk") ? (
                                        <Smartphone className="text-emerald-400" size={24} />
                                      ) : msg.fileName?.endsWith(".zip") ? (
                                        <FileArchive className="text-yellow-400" size={24} />
                                      ) : (
                                        <FileText className="text-cyan-400" size={24} />
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs text-gray-200 font-medium truncate">{msg.fileName}</p>
                                        <p className="text-[10px] text-gray-400 font-mono">{(msg.fileSize ? (msg.fileSize / 1024 / 1024).toFixed(2) : "?")} MB</p>
                                      </div>
                                      <a 
                                        href={msg.fileUrl} 
                                        download={msg.fileName} 
                                        className="p-1.5 bg-[#202c33] text-emerald-400 rounded-lg hover:bg-gray-800 transition" 
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        <Download size={14} />
                                      </a>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Status receipts, timestamp flags, star indicator */}
                              <div className="flex items-center justify-end gap-1.5 mt-1 text-[9px] text-gray-400 font-mono">
                                <span>{formatTime(msg.timestamp)}</span>
                                {msg.star && <Star size={8} className="fill-yellow-400 text-yellow-400" />}
                                {isMine && (
                                  msg.status === "sending" ? (
                                    <span className="pulse-slow">•</span>
                                  ) : msg.status === "sent" ? (
                                    <Check size={10} />
                                  ) : (
                                    <CheckCheck size={10} className="text-emerald-400" />
                                  )
                                )}
                              </div>

                              {/* ABSOLUTE FLOATING INTERACTION BUBBLE CONTROLS */}
                              <div className="absolute -top-3 right-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 px-1 bg-[#121b22] border border-gray-750 rounded-full py-0.5 shadow-md transition-opacity z-10 duration-200">
                                <button 
                                  onClick={() => setReplyingMessage(msg)}
                                  className="p-1 text-gray-400 hover:text-emerald-400"
                                  title="Reply"
                                >
                                  <CornerUpLeft size={10} />
                                </button>
                                <button 
                                  onClick={() => toggleStarMessage(msg.id, !!msg.star)}
                                  className="p-1 text-gray-400 hover:text-yellow-400"
                                  title="Star message"
                                >
                                  <Star size={10} />
                                </button>
                                <button 
                                  onClick={() => deleteMessage(msg.id)}
                                  className="p-1 text-gray-400 hover:text-rose-400"
                                  title="Delete message"
                                >
                                  <Trash2 size={10} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={chatBottomRef} />
                    </div>

                    {/* REPLYING PREVIEW OVERLAY BAR */}
                    {replyingMessage && (
                      <div className="bg-[#1d232a] p-2.5 px-4 border-t border-gray-800 flex items-center justify-between text-xs text-gray-300">
                        <div className="flex-1 truncate">
                          <span className="font-semibold text-emerald-400">Replying to: </span>
                          <span className="italic">{replyingMessage.type === "file" ? `📁 ${replyingMessage.fileName}` : replyingMessage.content}</span>
                        </div>
                        <button onClick={() => setReplyingMessage(null)} className="p-1 text-gray-400 hover:text-white rounded-full bg-gray-800">
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    {/* CONVERSATION MESSAGE COMPOSER / INPUT BAR */}
                    <div className="p-4 bg-[#202c33] border-t border-gray-800/40 shadow-inner">
                      <div className="flex items-center gap-2">
                        
                        {/* Hidden native input file select */}
                        <input 
                          type="file" 
                          ref={fileInputRef} 
                          onChange={handleFileSelect} 
                          className="hidden" 
                          accept="*/*"
                        />
                        
                        <button 
                          onClick={handleAttachFileClick}
                          className="p-3 bg-[#1d232a] text-gray-400 hover:text-emerald-400 hover:bg-[#2a3942] rounded-xl transition cursor-pointer shrink-0"
                          title="Attach document APK, audio voice or image files"
                        >
                          <Paperclip size={18} />
                        </button>

                        {/* Interactive Voice recorder widget layout */}
                        {isRecording ? (
                          <div className="flex-1 flex items-center justify-between px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl font-mono text-sm">
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                              <span>Recording Voice: {voiceDuration}s</span>
                            </div>
                            <button 
                              onClick={stopVoiceRecording}
                              className="p-1 px-3 bg-rose-500 text-white rounded-lg hover:bg-rose-600 transition flex items-center gap-1.5"
                            >
                              <Square size={12} />
                              Stop & Send
                            </button>
                          </div>
                        ) : (
                          <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-1.5">
                            <input 
                              type="text"
                              className="flex-1 px-4 py-3 bg-[#2a3942] border border-transparent rounded-xl text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              placeholder={activeChatType === "gemini_ai" ? "Ask Gemini anything or execute smart editing..." : "Write a secure message..."}
                              value={typedMessage}
                              onChange={(e) => setTypedMessage(e.target.value)}
                            />

                            <button 
                              type="button"
                              onClick={startVoiceRecording}
                              className="p-3 bg-[#1d232a] text-gray-400 hover:text-emerald-400 rounded-xl transition"
                              title="Record dynamic Audio voice-note"
                            >
                              <Mic size={17} />
                            </button>

                            <button 
                              type="submit"
                              disabled={!typedMessage.trim()}
                              className="w-11 h-11 bg-[#00a884] hover:bg-[#008f70] text-white rounded-full flex items-center justify-center shadow-lg transition duration-200 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Send size={15} />
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                  </div>
                ) : (
                  // EMPTY CHAT SELECTION WELCOME SCREEN
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-20 w-20 bg-gradient-to-tr from-teal-500/20 to-emerald-400/20 rounded-3xl flex items-center justify-center text-emerald-400 mb-6 border border-emerald-500/10">
                      <MessageCircle size={38} className="animate-bounce duration-1000" />
                    </div>
                    <h3 className="text-xl font-display font-semibold text-white tracking-tight">No Active Conversation</h3>
                    <p className="text-xs text-slate-400 max-w-sm mt-3 leading-relaxed">
                      Select an existing contact from the chat list summaries sidebar, look up global users, or initialize a custom smart AI Co-pilot assistant!
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                      <button 
                        onClick={setupGeminiAssistantChat} 
                        className="p-2.5 px-4 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:opacity-90 active:scale-95 text-white text-xs font-semibold rounded-xl flex items-center gap-2 transition"
                      >
                        <Sparkles size={14} />
                        Activate AI Co-pilot
                      </button>

                      <button 
                        onClick={() => setCurrentView("search_users")} 
                        className="p-2.5 px-4 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-100 text-xs font-semibold rounded-xl flex items-center gap-2 transition"
                      >
                        <Search size={14} />
                        Lookup Users
                      </button>
                    </div>
                  </div>
                )}

              </div>

            </div>
          )}

          {/* SHARED ATTACHMENTS MEDIA GALLERY DRAWER */}
          {user && (isServerConnected || serverDeferred) && currentView === "shared_media" && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col bg-[#121b22] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl p-5"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <Paperclip className="text-emerald-400" />
                  <h3 className="font-display font-semibold text-lg text-white">Shared Media Repository</h3>
                </div>
                <button onClick={() => setCurrentView("active_chat")} className="p-2 bg-[#202c33] hover:bg-[#2a3942] text-gray-400 hover:text-white rounded-xl">
                  <ArrowLeft size={16} />
                </button>
              </div>

              {/* Media categories showcase */}
              <div className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {activeChatMessages
                    .filter(m => m.type === "file")
                    .map((msg, idx) => (
                      <div key={idx} className="bg-[#202c33] p-3 border border-gray-750 rounded-xl flex flex-col justify-between">
                        <div className="flex-1 min-w-0 mb-3">
                          <p className="text-xs text-white font-medium truncate">{msg.fileName}</p>
                          <p className="text-[10px] text-gray-400 font-mono mt-0.5">{(msg.fileSize ? (msg.fileSize/1024/1024).toFixed(2) : "?")} MB</p>
                        </div>
                        <a 
                          href={msg.fileUrl} 
                          target="_blank" 
                          referrerPolicy="no-referrer"
                          className="w-full py-1.5 bg-[#2a3942] text-emerald-400 hover:bg-[#00a884] hover:text-white text-[11px] font-semibold rounded-lg text-center transition block"
                        >
                          Open Resource
                        </a>
                      </div>
                    ))}
                  
                  {activeChatMessages.filter(m => m.type === "file").length === 0 && (
                    <div className="col-span-12 h-44 flex flex-col items-center justify-center text-gray-500">
                      <FolderSync size={32} className="mb-2" />
                      <p className="text-xs">No shared attachments found in this chat session.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* GLOBAL USERS DIRECTORY VIEW */}
          {user && (isServerConnected || serverDeferred) && currentView === "search_users" && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex-1 flex flex-col bg-[#121b22] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl p-5"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <UserPlus className="text-emerald-400" />
                  <h3 className="font-display font-semibold text-lg text-white">Find ChatWhat Associates</h3>
                </div>
                <button onClick={() => setCurrentView("chat_list")} className="p-2 bg-[#202c33] hover:bg-[#2a3942] text-gray-400 hover:text-white rounded-xl">
                  <ArrowLeft size={16} />
                </button>
              </div>

              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-3.5 text-gray-400" size={16} />
                  <input 
                    type="text"
                    className="w-full pl-9 pr-4 py-3 bg-[#202c33] border border-transparent rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    placeholder="Search users by name, account ID, or custom bios..."
                    value={globalUsersSearch}
                    onChange={(e) => setGlobalUsersSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* Users listing */}
              <div className="flex-1 overflow-y-auto divide-y divide-gray-800/40 max-h-[350px]">
                {allRegisteredUsers
                  .filter(u => u.uid !== user.uid && (
                    u.displayName?.toLowerCase().includes(globalUsersSearch.toLowerCase()) ||
                    u.username?.toLowerCase().includes(globalUsersSearch.toLowerCase())
                  ))
                  .map((tUser) => (
                    <div key={tUser.uid} className="py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-[#1d232a] text-teal-400 flex items-center justify-center font-bold text-sm">
                          {renderInitials(tUser.displayName)}
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-white">{tUser.displayName}</h4>
                          <p className="text-xs text-gray-400">@{tUser.username || "no-username"}</p>
                          <p className="text-[10px] text-gray-500 italic max-w-sm truncate">{tUser.bio}</p>
                        </div>
                      </div>

                      <button 
                        onClick={() => startDirectChatWithUser(tUser)}
                        className="py-1.5 px-4 bg-[#00a884] hover:bg-[#008f70] text-white text-xs font-semibold rounded-xl transition active:scale-95 cursor-pointer"
                      >
                        Start Secure Chat
                      </button>
                    </div>
                  ))}

                {allRegisteredUsers.filter(u => u.uid !== user.uid).length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    No other users registered yet. Suggest them to register account profile!
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* APPLICATION SETTINGS VIEW */}
          {user && (isServerConnected || serverDeferred) && currentView === "settings" && (
            <motion.div 
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="flex-1 flex flex-col bg-[#121b22] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl p-5"
            >
              <div className="flex items-center justify-between border-b border-gray-805 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <Settings className="text-emerald-400" />
                  <h3 className="font-display font-semibold text-lg text-white">Application Settings Management</h3>
                </div>
                <button onClick={() => setCurrentView("chat_list")} className="p-2 bg-[#202c33] hover:bg-[#2a3942] text-gray-400 hover:text-white rounded-xl">
                  <ArrowLeft size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6 max-h-[450px]">
                
                {/* 1. Profile information config */}
                <div className="bg-[#202c33] p-4 rounded-xl border border-gray-750">
                  <h4 className="font-semibold text-sm text-emerald-405 mb-3 flex items-center gap-1.5">
                    <User size={15} /> Profile Information
                  </h4>
                  <form onSubmit={handleUpdateProfile} className="space-y-3">
                    <div>
                      <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-gray-400 mb-1">Display Name</label>
                      <input 
                        type="text"
                        className="w-full px-3 py-2 bg-[#2a3942] border border-transparent rounded-lg text-xs text-white"
                        value={authDisplayName}
                        onChange={(e) => setAuthDisplayName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-gray-400 mb-1">Telegram username (@)</label>
                      <input 
                        type="text"
                        className="w-full px-3 py-2 bg-[#2a3942] border border-transparent rounded-lg text-xs text-white"
                        value={authUsername}
                        onChange={(e) => setAuthUsername(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-gray-400 mb-1">User Bio</label>
                      <textarea 
                        rows={2}
                        className="w-full px-3 py-2 bg-[#2a3942] border border-transparent rounded-lg text-xs text-white"
                        value={authBio}
                        onChange={(e) => setAuthBio(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="w-full py-2 bg-[#00a884] hover:bg-[#008f70] text-white text-xs font-semibold rounded-lg transition cursor-pointer">
                      Save Profile Updates
                    </button>
                    {authFeedback && <p className="text-[11px] text-emerald-400 font-medium">{authFeedback}</p>}
                  </form>
                </div>

                {/* 2. File Server Tunnel Config */}
                <div className="bg-[#202c33] p-4 rounded-xl border border-gray-750 flex flex-col justify-between">
                  <div>
                    <h4 className="font-semibold text-sm text-emerald-405 mb-1 flex items-center gap-1.5">
                      <FolderSync size={15} /> File Server Config
                    </h4>
                    <p className="text-[11px] text-gray-400 mb-3">Modify custom Node.js Multer and Express backend file uploads routing</p>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-gray-400 mb-1">Connected URL</label>
                        <input 
                          type="text"
                          className="w-full px-3 py-2 bg-[#2a3942] border border-transparent rounded-lg text-xs text-white font-mono"
                          value={serverUrl}
                          onChange={(e) => setServerUrl(e.target.value)}
                        />
                      </div>
                      <div className="p-3.5 bg-[#1d232a] rounded-lg border border-gray-750 flex items-center justify-between text-xs font-medium">
                        <span>Database:</span>
                        <span className="text-[10px] text-emerald-400 font-mono">Realtime Database Syncing</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-4">
                    <button 
                      onClick={() => {
                        testServerConnection(serverUrl).then(res => {
                          if (res.success) {
                            setIsServerConnected(true);
                            setServerDeferred(false);
                            localStorage.setItem("chatwhat_server", formatServerUrl(serverUrl));
                            localStorage.removeItem("chatwhat_server_deferred");
                            alert("✅ File Server connection online and successfully bound!");
                          } else {
                            alert(`❌ Failed connection check: ${res.message}`);
                          }
                        });
                      }}
                      className="flex-1 py-2 bg-[#2a3942] hover:bg-gray-800 text-gray-200 text-xs font-semibold rounded-lg transition"
                    >
                      Verify Pipeline
                    </button>
                    <button 
                      onClick={() => {
                        localStorage.removeItem("chatwhat_server");
                        localStorage.removeItem("chatwhat_server_deferred");
                        setIsServerConnected(false);
                        setServerDeferred(false);
                        setServerUrl("");
                      }}
                      className="flex-1 py-2 bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-lg hover:bg-rose-500 hover:text-white transition cursor-pointer"
                    >
                      Disconnect Server
                    </button>
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          {/* GROUP CREATION VIEW */}
          {user && (isServerConnected || serverDeferred) && currentView === "group_creation" && (
            <motion.div 
              initial={{ y: 15, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -15, opacity: 0 }}
              className="flex-1 flex flex-col bg-[#121b22] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl p-5"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <Users className="text-emerald-400" />
                  <h3 className="font-display font-semibold text-lg text-white">Assemble Custom Team / Group Channel</h3>
                </div>
                <button onClick={() => setCurrentView("chat_list")} className="p-2 bg-[#202c33] hover:bg-[#2a3942] text-gray-400 hover:text-white rounded-xl">
                  <ArrowLeft size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateGroup} className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[400px]">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase font-mono mb-1">Group Channel Name</label>
                    <input 
                      type="text"
                      className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-xs text-white"
                      placeholder="e.g. Android Developers Group"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase font-mono mb-1">Mission / Description</label>
                    <textarea 
                      rows={3}
                      className="w-full px-4 py-2.5 bg-[#202c33] border border-transparent rounded-xl text-xs text-white"
                      placeholder="Enter team goals or rules..."
                      value={groupDescription}
                      onChange={(e) => setGroupDescription(e.target.value)}
                    />
                  </div>

                  <button type="submit" className="w-full py-3 bg-[#00a884] hover:bg-[#008f70] text-white font-medium rounded-xl transition cursor-pointer">
                    Finalize & Launch Channel
                  </button>
                </div>

                <div className="bg-[#202c33] p-4 border border-gray-750 rounded-xl">
                  <h4 className="text-xs font-bold uppercase font-mono text-gray-400 mb-2">Include Members</h4>
                  <div className="space-y-2 overflow-y-auto max-h-[220px]">
                    {allRegisteredUsers
                      .filter(u => u.uid !== user.uid)
                      .map((u) => (
                        <label key={u.uid} className="flex items-center justify-between p-2 hover:bg-[#2a3942] rounded-lg cursor-pointer">
                          <span className="text-xs text-gray-300">{u.displayName} (@{u.username})</span>
                          <input 
                            type="checkbox"
                            checked={selectedGroupMembers.includes(u.uid)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedGroupMembers(prev => [...prev, u.uid]);
                              } else {
                                setSelectedGroupMembers(prev => prev.filter(uid => uid !== u.uid));
                              }
                            }}
                            className="h-4 w-4 rounded bg-[#1d232a] border-gray-700 text-emerald-500 focus:ring-emerald-500"
                          />
                        </label>
                      ))}

                    {allRegisteredUsers.filter(u => u.uid !== user.uid).length === 0 && (
                      <p className="text-xs text-gray-500 text-center py-4">No associates found to include in matches.</p>
                    )}
                  </div>
                </div>
              </form>
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}

// Subordinate helper states matching simple state hook
function setQuery(v: string) {
  // matching placeholder hook inside App shell
}
function setQueryState(v: string) {
}
