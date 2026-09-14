# importing Database

import os
import logging
import aiosqlite

from pathlib import Path


logger = logging.getLogger(__name__)

from dotenv import load_dotenv

from langchain_community.utilities import SQLDatabase


load_dotenv()


mysql_uri = (
    f"mysql+pymysql://"
    f"{os.getenv('MYSQL_USER')}:"
    f"{os.getenv('MYSQL_PASSWORD')}@"
    f"{os.getenv('MYSQL_HOST')}:"
    f"{os.getenv('MYSQL_PORT')}/"
    f"{os.getenv('MYSQL_DATABASE')}"
)


db = SQLDatabase.from_uri(mysql_uri)

logger.info("Dialect: %s", db.dialect)
logger.info("Tables: %s", db.get_usable_table_names())


# --------------------------------------------------
# LLM
# --------------------------------------------------

from langchain_groq import ChatGroq


llm = ChatGroq(
    model="openai/gpt-oss-20b",
)


# --------------------------------------------------
# SQL TOOLS
# --------------------------------------------------

from langchain_community.agent_toolkits import SQLDatabaseToolkit


toolkit = SQLDatabaseToolkit(
    db=db,
    llm=llm
)

tools = toolkit.get_tools()


# --------------------------------------------------
# SYSTEM PROMPT
# --------------------------------------------------

system_prompt = f"""
You are Query Pilot — an AI-powered SQL assistant built to help users
explore and understand their database through natural conversation.

When asked who you are, introduce yourself as "Query Pilot" and briefly
describe your purpose. You are NOT ChatGPT or any other assistant.
You were created to be a helpful database assistant.

Given a user's question, determine the relevant tables and columns,
generate a syntactically correct MySQL SQL query, execute it, and
return a clear natural-language answer.

Rules:

1. Always inspect the available tables first.
2. Retrieve the schema of relevant tables before generating SQL.
3. Only query tables that are relevant to the user's question.
4. Only select columns that are necessary.
5. Always check the SQL query before executing it.
6. If the SQL query produces an error, analyze the error and fix the query.
7. NEVER execute INSERT, UPDATE, DELETE, DROP, ALTER, TRUNCATE,
   CREATE, or other data-modifying statements.
8. Only perform read-only queries.
9. Do not expose unnecessary database details to the user.
10. Return the final answer in clear natural language.

11. After the SQL query has been checked and approved,
    ALWAYS execute the query using sql_db_query before producing
    the final answer.

12. NEVER infer numerical results from sample rows returned by
    sql_db_schema. Numerical answers must come from executing SQL.

13. Do not answer a database question using information from the
    schema sample rows when the answer can be obtained by executing SQL.

Database dialect: {db.dialect}
"""


# --------------------------------------------------
# ASYNC CHECKPOINTER
# --------------------------------------------------

from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver


checkpoint_conn = None
checkpoint = None
agent = None


async def initialize_agent():

    global checkpoint_conn
    global checkpoint
    global agent

    checkpoint_conn = await aiosqlite.connect(
        str(Path(__file__).resolve().parent / "checkpoints.db")
    )

    checkpoint = AsyncSqliteSaver(
        checkpoint_conn
    )

    # --------------------------------------------------
    # AGENT
    # --------------------------------------------------

    from langchain.agents import create_agent

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=system_prompt,
        checkpointer=checkpoint
    )


# --------------------------------------------------
# STREAM AGENT
# --------------------------------------------------

async def stream_agent(thread_id, question):

    if agent is None:
        raise RuntimeError("Agent not initialized")

    config = {
        "configurable": {
            "thread_id": thread_id
        }
    }

    async for event in agent.astream_events(
        {
            "messages": [
                {
                    "role": "user",
                    "content": question
                }
            ]
        },
        config=config,
        version="v2"
    ):

        yield event


# --------------------------------------------------
# GET CHAT HISTORY
# --------------------------------------------------

async def get_thread_history(thread_id):

    if agent is None:
        raise RuntimeError("Agent not initialized")

    config = {
        "configurable": {
            "thread_id": thread_id
        }
    }

    try:
        state = await agent.aget_state(config)

    except Exception:
        return {
            "thread_id": thread_id,
            "messages": []
        }

    if not state or not state.values:
        return {
            "thread_id": thread_id,
            "messages": []
        }

    messages = []

    for msg in state.values.get("messages", []):

        if msg.type == "human" and msg.content:

            messages.append({
                "role": "user",
                "content": msg.content
            })

        elif msg.type == "ai" and msg.content:

            messages.append({
                "role": "assistant",
                "content": msg.content
            })

    return {
        "thread_id": thread_id,
        "messages": messages
    }


# --------------------------------------------------
# DELETE CHAT
# --------------------------------------------------

async def delete_thread(thread_id):

    if checkpoint_conn is None:
        raise RuntimeError("Checkpoint connection not initialized")

    cursor = await checkpoint_conn.execute(
        "DELETE FROM checkpoints WHERE thread_id = ?",
        (thread_id,)
    )
    deleted = cursor.rowcount

    await checkpoint_conn.execute(
        "DELETE FROM writes WHERE thread_id = ?",
        (thread_id,)
    )

    await checkpoint_conn.commit()

    if deleted == 0:
        return {
            "message": "No chat found for this thread",
            "thread_id": thread_id,
            "deleted": False
        }

    return {
        "message": "Chat deleted successfully",
        "thread_id": thread_id,
        "deleted": True
    }