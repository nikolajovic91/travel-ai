import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import "./App.css";
import Sidebar from "./components/Sidebar";
import ChatPage from "./pages/ChatPage";
import ItineraryPage from "./pages/ItineraryPage";
import { useChats } from "./hooks/useChats";

function App() {
  const { chats, loading, pendingChatIds, createChat, sendMessage, confirmBooking } = useChats();
  const navigate = useNavigate();

  const handleNewChat = () => {
    navigate(`/chat/${createChat()}`);
  };

  if (loading) {
    return <div className="app app--loading">Loading conversations…</div>;
  }

  return (
    <div className="app">
      <Sidebar chats={chats} onNewChat={handleNewChat} />
      <Routes>
        <Route path="/" element={<Navigate to={`/chat/${chats[0].id}`} replace />} />
        <Route path="/itinerary" element={<ItineraryPage />} />
        <Route
          path="/chat/:chatId"
          element={
            <ChatPage
              chats={chats}
              pendingChatIds={pendingChatIds}
              onSend={sendMessage}
              onDecide={confirmBooking}
            />
          }
        />
      </Routes>
    </div>
  );
}

export default App;
