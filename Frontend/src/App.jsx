import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import Sidebar from './Components/Sidebar';
import ChatBox from './Components/ChatBox';
import { streamAgent, getChatHistory, deleteChat } from './api';
import './App.css';

// ─── LocalStorage helpers ────────────────────────────────────
const STORAGE_KEY = 'querypilot_chats';

function loadChatsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    // Ensure every chat has a messages array (localStorage only stores metadata)
    return JSON.parse(raw).map((chat) => ({
      ...chat,
      messages: chat.messages || [],
    }));
  } catch {
    return [];
  }
}

function saveChatsToStorage(chats) {
  // Save only metadata (id, title, createdAt) — not messages
  // Messages come from the backend on demand
  const meta = chats.map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
}

// ─── Helpers ─────────────────────────────────────────────────

function createChat(title = 'New Chat') {
  return {
    id: uuidv4(),
    title,
    messages: [],
    createdAt: Date.now(),
  };
}

function deriveTitle(text) {
  const maxLen = 30;
  const cleaned = text.replace(/\n/g, ' ').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) + '…' : cleaned;
}

// ─── App ─────────────────────────────────────────────────────

function App() {
  const [chats, setChats] = useState(() => loadChatsFromStorage());
  const [activeChatId, setActiveChatId] = useState(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamEvents, setStreamEvents] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Track the current abort controller so we can cancel streams
  const abortRef = useRef(null);

  // Persist chat metadata to localStorage whenever chats change
  useEffect(() => {
    saveChatsToStorage(chats);
  }, [chats]);

  // Derive the active chat from state
  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  // ─── Load history when switching chats ─────────────────────
  const handleSelectChat = useCallback(async (chatId) => {
    setActiveChatId(chatId);
    setStreamEvents([]);

    // Check if messages are already loaded
    const chat = chats.find((c) => c.id === chatId);
    if (chat && chat.messages.length > 0) return;

    // Fetch from backend
    try {
      const data = await getChatHistory(chatId);

      if (data.messages && data.messages.length > 0) {
        const formatted = data.messages.map((msg) => ({
          id: uuidv4(),
          sender: msg.role === 'user' ? 'user' : 'ai',
          text: msg.content,
          timestamp: Date.now(),
        }));

        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId ? { ...c, messages: formatted } : c
          ),
        );
      }
    } catch (err) {
      console.error('Failed to load chat history:', err);
    }
  }, [chats]);

  // ─── New Chat ──────────────────────────────────────────────
  const handleNewChat = useCallback(() => {
    if (activeChat && activeChat.messages.length === 0) return;

    const chat = createChat();
    setChats((prev) => [chat, ...prev]);
    setActiveChatId(chat.id);
    setStreamEvents([]);
  }, [activeChat]);

  // ─── Delete Chat ───────────────────────────────────────────
  const handleDeleteChat = useCallback(
    async (chatId) => {
      // Remove from frontend immediately
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (chatId === activeChatId) {
        setActiveChatId(null);
        setStreamEvents([]);
      }

      // Delete from backend (fire and forget)
      try {
        await deleteChat(chatId);
      } catch (err) {
        console.error('Failed to delete chat from backend:', err);
      }
    },
    [activeChatId],
  );

  // ─── Send Message (streams from backend) ───────────────────
  const handleSendMessage = useCallback(
    async (text) => {
      // Auto-create a chat if none is active
      let chatId = activeChatId;

      if (!chatId) {
        const newChat = createChat(deriveTitle(text));
        chatId = newChat.id;

        const userMsg = {
          id: uuidv4(),
          sender: 'user',
          text,
          timestamp: Date.now(),
        };
        newChat.messages = [userMsg];

        setChats((prev) => [newChat, ...prev]);
        setActiveChatId(chatId);
      } else {
        const userMsg = {
          id: uuidv4(),
          sender: 'user',
          text,
          timestamp: Date.now(),
        };

        setChats((prev) =>
          prev.map((chat) => {
            if (chat.id !== chatId) return chat;
            const isFirstMessage = chat.messages.length === 0;
            return {
              ...chat,
              title: isFirstMessage ? deriveTitle(text) : chat.title,
              messages: [...chat.messages, userMsg],
            };
          }),
        );
      }

      // ── Stream from backend ──
      setIsStreaming(true);
      setStreamEvents([]);

      const aiMsgId = uuidv4();
      let fullAiText = '';

      // Add an empty AI message bubble that we'll fill as tokens arrive
      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId) return chat;
          return {
            ...chat,
            messages: [
              ...chat.messages,
              { id: aiMsgId, sender: 'ai', text: '', timestamp: Date.now() },
            ],
          };
        }),
      );

      // Cancel any previous stream
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await streamAgent(
          chatId,
          text,
          (event) => {
            // Capture all events for live activity display
            setStreamEvents((prev) => [...prev, event]);

            // When a new LLM call starts, reset the accumulated text.
            // This clears intermediate output (SQL queries from tool calls)
            // so only the FINAL answer's tokens are shown.
            if (event.event === 'on_chat_model_start') {
              fullAiText = '';

              setChats((prev) =>
                prev.map((chat) => {
                  if (chat.id !== chatId) return chat;
                  return {
                    ...chat,
                    messages: chat.messages.map((msg) =>
                      msg.id === aiMsgId
                        ? { ...msg, text: '' }
                        : msg,
                    ),
                  };
                }),
              );
            }

            // Extract text tokens from the simplified stream events
            // Backend sends: { event: "on_chat_model_stream", token: "..." }
            if (event.event === 'on_chat_model_stream' && event.token) {
              fullAiText += event.token;
              const updatedText = fullAiText;

              setChats((prev) =>
                prev.map((chat) => {
                  if (chat.id !== chatId) return chat;
                  return {
                    ...chat,
                    messages: chat.messages.map((msg) =>
                      msg.id === aiMsgId
                        ? { ...msg, text: updatedText }
                        : msg,
                    ),
                  };
                }),
              );
            }
          },
          controller.signal,
        );
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Stream error:', err);

          // Show error in the AI message bubble
          setChats((prev) =>
            prev.map((chat) => {
              if (chat.id !== chatId) return chat;
              return {
                ...chat,
                messages: chat.messages.map((msg) =>
                  msg.id === aiMsgId
                    ? { ...msg, text: `⚠️ Error: ${err.message}` }
                    : msg,
                ),
              };
            }),
          );
        }
      } finally {
        setIsStreaming(false);
      }
    },
    [activeChatId],
  );

  return (
    <div className="app-layout">
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        isOpen={sidebarOpen}
        onToggle={toggleSidebar}
      />
      <ChatBox
        messages={activeChat ? activeChat.messages : []}
        onSendMessage={handleSendMessage}
        isStreaming={isStreaming}
        streamEvents={streamEvents}
      />
    </div>
  );
}

export default App;
