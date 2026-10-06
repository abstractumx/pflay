from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import current_user
from app.domains.search.service import SearchResponse, search
from app.integrations.base import SearchQuery

router = APIRouter(tags=["search"])


@router.post("/search", response_model=SearchResponse)
async def run_search(q: SearchQuery, _: str = Depends(current_user)) -> SearchResponse:
    if q.mode == "hotels":  # hotels are merged per property and searched by point: POST /v1/hotels/search
        raise HTTPException(422, "Hotels are searched with POST /v1/hotels/search")
    return await search(q)
