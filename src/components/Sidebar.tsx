import { NavLink } from "react-router-dom";
import type { Chat } from "../types";
import { useTheme } from "../theme";

interface SidebarProps {
  chats: Chat[];
  onNewChat: () => void;
}

function Sidebar({ chats, onNewChat }: SidebarProps) {
  const { theme, toggleTheme } = useTheme();
  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <span className="sidebar__logo">✈️</span>
        <span className="sidebar__title">AI Travel Assistant</span>
      </div>

      <button className="sidebar__new-chat" type="button" onClick={onNewChat}>
        + New conversation
      </button>

      <NavLink
        to="/itinerary"
        className={({ isActive }) =>
          "sidebar__list-item sidebar__plan-link" + (isActive ? " sidebar__list-item--active" : "")
        }
      >
        🗓️ Plan a trip
      </NavLink>

      <div className="sidebar__section">
        <span className="sidebar__section-title">Trip ideas</span>
        <ul className="sidebar__list">
          {chats.map((chat) => (
            <li key={chat.id}>
              <NavLink
                to={`/chat/${chat.id}`}
                className={({ isActive }) =>
                  "sidebar__list-item" + (isActive ? " sidebar__list-item--active" : "")
                }
              >
                {chat.title}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      <div className="sidebar__footer">
        <div className="sidebar__avatar">N</div>
        <span>Nikola</span>
        <button
          className="sidebar__theme"
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}
        >
          {theme === "dark" ? "☀️" : "🌙"}
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
