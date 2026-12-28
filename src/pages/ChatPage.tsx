import { useEffect, useRef } from "react";
import { Navigate, useParams } from "react-router-dom";
import type { Chat, ChatUsage } from "../types";
import ChatMessage from "../components/ChatMessage";
import ChatInput from "../components/ChatInput";

function usageText(usage: ChatUsage): string {
  const tokens = (n: number) => n.toLocaleString("en-US");
  return `${tokens(usage.inputTokens)} tokens in, ${tokens(usage.outputTokens)} out, $${usage.costUsd.toFixed(4)}`;
}

interface ChatPageProps {
  chats: Chat[];
  pendingChatIds: Set<string>;
  onSend: (chatId: string, text: string) => void;
  onDecide: (chatId: string, messageId: string, approved: boolean) => void;
}

function ChatPage({ chats, pendingChatIds, onSend, onDecide }: ChatPageProps) {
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
  // A booking request waits for the buttons, so the user cannot write past it.
  const awaitingDecision = chat.messages.some(
    (m) => m.confirmation?.status === "pending" || m.confirmation?.status === "sending",
  );

  return (
    <main className="chat">
      <header className="chat__header">
        <div>
          <h1 className="chat__title">Planning: {chat.title}</h1>
          <p className="chat__subtitle">{pending ? "Assistant is typing…" : "AI assistant is online"}</p>
        </div>
        {chat.usage && chat.usage.inputTokens > 0 && (
          <p className="chat__usage" title="Every model call in this conversation">
            {usageText(chat.usage)}
          </p>
        )}
      </header>

      <div className="chat__messages" ref={messagesRef} aria-live="polite">
        {chat.messages.map((message) => (
          <ChatMessage
            key={message.id}
            {...message}
            typing={pending && message === lastMessage && !message.text}
            onDecide={(approved) => onDecide(chat.id, message.id, approved)}
          />
        ))}
      </div>

      <ChatInput
        onSend={(text) => onSend(chat.id, text)}
        disabled={pending || awaitingDecision}
        placeholder={awaitingDecision ? "Confirm or cancel the booking request first." : undefined}
      />
    </main>
  );
}

export default ChatPage;
