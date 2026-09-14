import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './ChatBox.css';

/**
 * Extracts a short, human-readable label from a LangGraph stream event.
 */
function getEventLabel(event) {
  const name = event.name || '';
  const type = event.event || '';

  if (type === 'on_tool_start') {
    return `🔧 Using tool: ${name}`;
  }
  if (type === 'on_tool_end') {
    return `✅ Tool finished: ${name}`;
  }
  if (type === 'on_chat_model_start') {
    return '🤔 Thinking...';
  }
  if (type === 'on_chat_model_stream') {
    return null; // Token chunks — don't show as activity
  }
  if (type === 'on_chat_model_end') {
    return '💡 Response ready';
  }
  if (type === 'on_chain_start') {
    return `⚙️ Running: ${name}`;
  }
  if (type === 'on_chain_end') {
    return null; // Too noisy
  }

  return null; // Skip unknown events
}

function ChatBox({ messages, onSendMessage, isStreaming, streamEvents }) {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive or stream events update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming, streamEvents]);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    }
  }, [inputValue]);

  const handleSend = () => {
    const trimmed = inputValue.trim();
    if (!trimmed || isStreaming) return;
    onSendMessage(trimmed);
    setInputValue('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Build the activity feed from stream events
  const activityLabels = [];
  if (streamEvents) {
    for (const event of streamEvents) {
      const label = getEventLabel(event);
      if (label && !activityLabels.includes(label)) {
        activityLabels.push(label);
      }
    }
  }

  const hasMessages = messages.length > 0;

  return (
    <main className="chatbox" id="chatbox">
      {/* Messages / Welcome */}
      {hasMessages ? (
        <div className="chatbox__messages" id="messages-container">
          {messages.map((msg) => (
            <div key={msg.id} className={`message message--${msg.sender}`}>
              <div className="message__avatar">
                {msg.sender === 'user' ? '👤' : '✦'}
              </div>
              <div>
                <div className="message__bubble">
                  {!msg.text ? (
                    <span className="message__placeholder">Thinking...</span>
                  ) : msg.sender === 'ai' ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.text}
                    </ReactMarkdown>
                  ) : (
                    msg.text
                  )}
                </div>
                <div className="message__time">{formatTime(msg.timestamp)}</div>
              </div>
            </div>
          ))}

          {/* Live Activity Feed during streaming */}
          {isStreaming && activityLabels.length > 0 && (
            <div className="chatbox__activity">
              {activityLabels.slice(-5).map((label, idx) => (
                <div
                  key={idx}
                  className={`chatbox__activity-item${
                    idx === activityLabels.slice(-5).length - 1
                      ? ' chatbox__activity-item--latest'
                      : ''
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>
          )}

          {/* Typing indicator while streaming but no tokens yet */}
          {isStreaming && (
            <div className="chatbox__typing">
              <div className="chatbox__typing-avatar">✦</div>
              <div className="chatbox__typing-dots">
                <span className="chatbox__typing-dot" />
                <span className="chatbox__typing-dot" />
                <span className="chatbox__typing-dot" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      ) : (
        <div className="chatbox__welcome" id="welcome-screen">
          <span className="chatbox__welcome-icon">✦</span>
          <h1 className="chatbox__welcome-heading">Welcome to Query Pilot</h1>
          <p className="chatbox__welcome-subtext">
            Your AI-powered SQL assistant. Ask me anything about your database — I'll
            translate your questions into precise SQL queries.
          </p>
        </div>
      )}

      {/* Input Area */}
      <div className="chatbox__input-area">
        <div className="chatbox__input-wrapper">
          <textarea
            ref={textareaRef}
            className="chatbox__input"
            id="message-input"
            rows={1}
            placeholder={isStreaming ? 'Waiting for response...' : 'Type your message...'}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
          />
          <button
            className="chatbox__send-btn"
            id="send-btn"
            onClick={handleSend}
            disabled={!inputValue.trim() || isStreaming}
            title="Send message"
          >
            ➤
          </button>
        </div>
      </div>
    </main>
  );
}

export default ChatBox;
