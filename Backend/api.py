# command to run API server
# uv run uvicorn api:app --reload

# interactive interface
# http://127.0.0.1:8000/docs


import json
import logging

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse

from functions import (
    initialize_agent,
    stream_agent,
    get_thread_history,
    delete_thread,
    checkpoint_conn
)


logger = logging.getLogger(__name__)


# --------------------------------------------------
# FASTAPI LIFESPAN
# --------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):

    await initialize_agent()
    logger.info("Agent initialized successfully")

    yield

    from functions import checkpoint_conn as conn
    if conn:
        await conn.close()
        logger.info("Checkpoint connection closed")


app = FastAPI(
    lifespan=lifespan
)

# Add CORS middleware to allow requests from the React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 1. INVOKE AGENT
# --------------------------------------------------

# {
#     "thread_id": "thread_123",
#     "question": "How many customers do we have?"
# }


def simplify_event(event):
    """
    Extract only what the frontend needs from a raw
    LangGraph astream_events v2 event.

    Returns a small, clean dict that is always JSON-serializable.
    """
    etype = event.get("event", "")
    name = event.get("name", "")

    simplified = {
        "event": etype,
        "name": name,
    }

    data = event.get("data", {})

    if etype == "on_chat_model_stream":
        chunk = data.get("chunk", None)
        # chunk is an AIMessageChunk — grab its .content attribute
        if chunk and hasattr(chunk, "content"):
            simplified["token"] = chunk.content
        elif isinstance(chunk, dict):
            simplified["token"] = chunk.get("content", "")

    elif etype == "on_tool_start":
        tool_input = data.get("input", "")
        simplified["tool_input"] = str(tool_input)[:500]

    elif etype == "on_tool_end":
        output = data.get("output", "")
        # output may be a ToolMessage or a string
        if hasattr(output, "content"):
            simplified["tool_output"] = str(output.content)[:500]
        else:
            simplified["tool_output"] = str(output)[:500]

    return simplified


@app.post("/invoke-agent")
async def invoke_agent_api(data: dict):

    async def event_stream():

        try:
            async for event in stream_agent(
                data["thread_id"],
                data["question"]
            ):

                clean = simplify_event(event)

                yield (
                    f"data: "
                    f"{json.dumps(clean)}"
                    f"\n\n"
                )

        except Exception as e:
            logger.error("Stream error: %s", e)
            yield (
                f"data: "
                f"{json.dumps({'error': str(e)})}"
                f"\n\n"
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream"
    )


# --------------------------------------------------
# 2. CHAT HISTORY
# --------------------------------------------------

# thread_id = "thread_123"

@app.get("/chat-history/{thread_id}")
async def get_chat_history_api(thread_id: str):

    return await get_thread_history(
        thread_id
    )


# --------------------------------------------------
# 3. DELETE CHAT
# --------------------------------------------------

# DELETE /delete-chat/thread_123

@app.delete("/delete-chat/{thread_id}")
async def delete_chat_api(thread_id: str):

    result = await delete_thread(thread_id)

    if not result.get("deleted", True):
        return JSONResponse(
            status_code=404,
            content=result
        )

    return result