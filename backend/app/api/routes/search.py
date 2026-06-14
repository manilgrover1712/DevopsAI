import asyncio

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.core.deps import get_current_user
from app.models.user import User
from app.services.vector_service import search_documents

router = APIRouter(prefix="/search", tags=["Search"])


class SearchResponse(BaseModel):
    query: str
    results: list[str]
    count: int


@router.get("", response_model=SearchResponse)
async def semantic_search(
    q: str = Query(..., min_length=1, max_length=500),
    limit: int = Query(5, ge=1, le=20),
    current_user: User = Depends(get_current_user),
):
    results = await asyncio.to_thread(search_documents, current_user.id, q, limit)
    return SearchResponse(query=q, results=results, count=len(results))
