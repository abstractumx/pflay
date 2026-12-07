from fastapi import APIRouter, Depends

from app.core.auth import current_user
from app.domains.incidents.classify import ClassifyIn, IncidentCandidate, classify
from app.domains.incidents.eu261 import Eu261In, Eu261Out, estimate

router = APIRouter(tags=["incidents"])


@router.post("/incidents/classify", response_model=list[IncidentCandidate])
async def classify_events(body: ClassifyIn, _: str = Depends(current_user)):
    """Which status events are incident candidates. Nothing is stored: the client writes the node to iCloud."""
    return [classify(e) for e in body.events]


@router.post("/incidents/eu261", response_model=Eu261Out)
async def eu261_estimate(body: Eu261In, _: str = Depends(current_user)):
    """EU261 entitlement estimate for one disruption. An estimate, not legal advice; nothing is stored."""
    return estimate(body)
