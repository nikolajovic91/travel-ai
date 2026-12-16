import {
  appendMessages,
  deleteChat,
  listChats,
  loadMessages,
  saveChat,
} from "./chat-store.ts";

const chatId = "proba-1";
saveChat(chatId, "Vikend u Lisabonu");
appendMessages(chatId, [
  { role: "user", content: "What is the weather like in Lisbon?" },
  {
    role: "assistant",
    content: [
      {
        type: "tool_use",
        id: "call_1",
        name: "get_weather",
        input: { city: "Lisbon" },
      },
    ],
  },
  {
    role: "user",
    content: [
      {
        type: "tool_result",
        tool_use_id: "call_1",
        content: "Lisbon, Portugal: 15°C",
      },
    ],
  },
  {
    role: "assistant",
    content: [{ type: "text", text: "It is 15°C in Lisbon." }],
  },
]);

console.log("Razgovori:", listChats());
console.log("Poruke:", JSON.stringify(loadMessages(chatId), null, 2));

deleteChat(chatId);
console.log("Posle brisanja:", listChats(), loadMessages(chatId));
