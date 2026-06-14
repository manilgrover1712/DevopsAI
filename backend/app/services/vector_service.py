from __future__ import annotations

import logging
from typing import List, Optional

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_collection_cache: dict = {}


def _get_client():
    import chromadb

    return chromadb.HttpClient(host=settings.chroma_host, port=settings.chroma_port)


def _collection_name(user_id: int) -> str:
    return f"opspilot_user_{user_id}"


def _get_collection(user_id: int):
    if user_id in _collection_cache:
        return _collection_cache[user_id]
    client = _get_client()
    collection = client.get_or_create_collection(
        name=_collection_name(user_id),
        metadata={"hnsw:space": "cosine"},
    )
    _collection_cache[user_id] = collection
    return collection


def index_document(
    user_id: int,
    doc_id: str,
    text: str,
    metadata: Optional[dict] = None,
) -> bool:
    """Index a document for RAG. Returns False if Chroma is unavailable."""
    if not text or not text.strip():
        return False
    try:
        collection = _get_collection(user_id)
        collection.upsert(
            ids=[doc_id],
            documents=[text[:8000]],
            metadatas=[metadata or {}],
        )
        return True
    except Exception as e:
        logger.warning("ChromaDB index failed: %s", e)
        return False


def search_documents(user_id: int, query: str, limit: int = 4) -> List[str]:
    """Return relevant document snippets for a query."""
    if not query.strip():
        return []
    try:
        collection = _get_collection(user_id)
        if collection.count() == 0:
            return []
        results = collection.query(query_texts=[query], n_results=min(limit, 10))
        docs = results.get("documents") or []
        if not docs or not docs[0]:
            return []
        return [d for d in docs[0] if d]
    except Exception as e:
        logger.warning("ChromaDB search failed: %s", e)
        return []


def build_rag_context(user_id: int, query: str, limit: int = 4) -> str:
    snippets = search_documents(user_id, query, limit=limit)
    if not snippets:
        return ""
    lines = ["\n\n--- RELEVANT KNOWLEDGE (from your logs & history) ---"]
    for i, snippet in enumerate(snippets, 1):
        lines.append(f"\n[{i}] {snippet[:1500]}")
    lines.append("--- END RELEVANT KNOWLEDGE ---")
    return "\n".join(lines)
