import { useEffect, useRef } from "react";
import { Navigate, useParams } from "react-router-dom";
import type { Chat } from "../types";
import ChatMessage from "../components/ChatMessage";
import ChatInput from "../components/ChatInput";

interface ChatPageProps {
  chats: Chat[];
  pendingChatIds: Set<string>;
  onSend: (chatId: string, text: string) => void;
}

function ChatPage({ chats, pendingChatIds, onSend }: ChatPageProps) {
  const { chatId } = useParams();
  const chat = chats.find((c) => c.id === chatId);
  const messagesRef = useRef<HTMLDivElement>(null);
  const pending = chat ? pendingChatIds.has(chat.id) : false;

  // Keep the latest message in view as new messages and streamed text arrive.
  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat?.messages]);

  if (!chat) {
    return <Navigate to={chats.length ? `/chat/${chats[0].id}` : "/"} replace />;
  }

  const lastMessage = chat.messages[chat.messages.length - 1];

  return (
    <main className="chat">
      <header className="chat__header">
        <div>
          <h1 className="chat__title">Planning: {chat.title}</h1>
          <p className="chat__subtitle">{pending ? "Assistant is typing…" : "AI assistant is online"}</p>
        </div>
      </header>

      <div className="chat__messages" ref={messagesRef} aria-live="polite">
        {chat.messages.map((message) => (
          <ChatMessage
            key={message.id}
            {...message}
            typing={pending && message === lastMessage && !message.text}
          />
        ))}
      </div>

      <ChatInput onSend={(text) => onSend(chat.id, text)} disabled={pending} />
    </main>
  );
}

export default ChatPage;
