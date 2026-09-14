import './Sidebar.css';

function Sidebar({ chats, activeChatId, onNewChat, onSelectChat, onDeleteChat, isOpen, onToggle }) {
  return (
    <aside className={`sidebar${isOpen ? '' : ' sidebar--collapsed'}`} id="sidebar">

      {/* ── Collapsed strip: logo swaps to hamburger on hover (CSS-only) ── */}
      <div className="sidebar__collapsed-strip" onClick={onToggle} title="Open sidebar">
        <div className="sidebar__strip-logo">QP</div>
        <div className="sidebar__strip-hamburger">
          <span className="sidebar__hamburger-line" />
          <span className="sidebar__hamburger-line" />
          <span className="sidebar__hamburger-line" />
        </div>
      </div>

      {/* ── Full sidebar content ── */}
      <div className="sidebar__content">
        {/* Top row: brand + hamburger */}
        <div className="sidebar__top-row">
          <div className="sidebar__brand">
            <div className="sidebar__logo">QP</div>
            <span className="sidebar__title">Query Pilot</span>
          </div>
          <button
            className="sidebar__hamburger"
            id="sidebar-toggle"
            onClick={onToggle}
            title="Close sidebar"
          >
            <span className="sidebar__hamburger-line" />
            <span className="sidebar__hamburger-line" />
            <span className="sidebar__hamburger-line" />
          </button>
        </div>

        {/* New Chat Button */}
        <button
          className="sidebar__new-chat-btn"
          id="new-chat-btn"
          onClick={onNewChat}
        >
          <span className="sidebar__new-chat-icon">＋</span>
          <span className="sidebar__new-chat-label">New Chat</span>
        </button>

        {/* History Label */}
        <span className="sidebar__history-label">History</span>

        {/* History List */}
        <div className="sidebar__history" id="chat-history">
          {chats.length === 0 ? (
            <div className="sidebar__empty">
              <span className="sidebar__empty-icon">💬</span>
              <span className="sidebar__empty-text">
                No conversations yet.<br />Start a new chat to begin!
              </span>
            </div>
          ) : (
            chats.map((chat) => (
              <div
                key={chat.id}
                className={`sidebar__history-item${chat.id === activeChatId ? ' sidebar__history-item--active' : ''}`}
                onClick={() => onSelectChat(chat.id)}
                title={chat.title}
              >
                <span className="sidebar__history-icon">💬</span>
                <span className="sidebar__history-text">{chat.title}</span>

                <button
                  className="sidebar__history-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteChat(chat.id);
                  }}
                  title="Delete chat"
                >
                  ✕
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
