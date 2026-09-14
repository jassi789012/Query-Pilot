const API_BASE = 'http://127.0.0.1:8000';

/**
 * Invoke the agent with streaming SSE response.
 * Calls `onEvent(eventObj)` for each parsed SSE event.
 * Returns when the stream ends.
 *
 * @param {string} threadId - The chat thread ID
 * @param {string} question - The user's question
 * @param {(event: object) => void} onEvent - Callback for each parsed event
 * @param {AbortSignal} [signal] - Optional abort signal to cancel the request
 */
export async function streamAgent(threadId, question, onEvent, signal) {
  const response = await fetch(`${API_BASE}/invoke-agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ thread_id: threadId, question }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // SSE format: "data: {...}\n\n"
    const parts = buffer.split('\n\n');
    buffer = parts.pop(); // keep the incomplete chunk

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;

      // Remove "data: " prefix
      const jsonStr = trimmed.startsWith('data: ')
        ? trimmed.slice(6)
        : trimmed;

      try {
        const event = JSON.parse(jsonStr);
        onEvent(event);
      } catch {
        // Skip unparseable chunks
      }
    }
  }
}

/**
 * Fetch chat history for a specific thread.
 *
 * @param {string} threadId
 * @returns {Promise<{ thread_id: string, messages: Array<{ role: string, content: string }> }>}
 */
export async function getChatHistory(threadId) {
  const response = await fetch(`${API_BASE}/chat-history/${threadId}`);

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  return response.json();
}

/**
 * Delete a chat thread from the backend.
 *
 * @param {string} threadId
 * @returns {Promise<{ message: string, thread_id: string, deleted: boolean }>}
 */
export async function deleteChat(threadId) {
  const response = await fetch(`${API_BASE}/delete-chat/${threadId}`, {
    method: 'DELETE',
  });

  return response.json();
}
