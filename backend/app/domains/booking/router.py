from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user, require_admin
from app.db.models import Booking
from app.db.session import get_db
from app.domains.booking import service
from app.domains.booking.schemas import (
    AbandonIn,
    BookingOut,
    CheckoutIn,
    CheckoutOut,
    ManualConfirmIn,
    SandboxStatusIn,
    SessionOut,
)
import hmac

from pydantic import BaseModel, Field, ValidationError

from app.integrations.base import Offer, Postback, WebhookRejected
from app.integrations.mock.partner import MockPartner
from app.integrations.registry import partner_by_id

router = APIRouter()


def _session_out(session, booking) -> SessionOut:
    return SessionOut(id=session.id, state=session.state, partner_id=session.partner_id, mode=session.mode,
                      offer=Offer(**session.offer), booking=BookingOut.model_validate(booking) if booking else None)


# Checkout: hand the user to the partner. No card data is ever sent to or through Aether.

@router.post("/checkout", response_model=CheckoutOut, tags=["checkout"])
async def checkout(body: CheckoutIn, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    session, url, offer = await service.start_checkout(db, user, body.offer_id)
    return CheckoutOut(session_id=session.id, redirect_url=url, checkout=offer.checkout)


@router.get("/checkout/{session_id}", response_model=SessionOut, tags=["checkout"])
async def checkout_status(session_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    session = await service.own_session(db, user, session_id)
    booking = await service.check_session(db, session)
    return _session_out(session, booking)


@router.post("/checkout/{session_id}/confirm", response_model=SessionOut, tags=["checkout"])
async def checkout_confirm(session_id: str, body: ManualConfirmIn, user: str = Depends(current_user),
                           db: AsyncSession = Depends(get_db)):
    session = await service.own_session(db, user, session_id)
    booking = await service.manual_confirm(db, session, body.confirmation_code, body.travellers)
    return _session_out(session, booking)


@router.post("/checkout/{session_id}/abandon", response_model=SessionOut, tags=["checkout"])
async def checkout_abandon(session_id: str, body: AbandonIn, user: str = Depends(current_user),
                           db: AsyncSession = Depends(get_db)):
    session = await service.own_session(db, user, session_id)
    booking = await service.check_session(db, session)
    if not booking:
        session.state = body.outcome
        await db.commit()
    return _session_out(session, booking)


# Bookings: the user's dashboard.

@router.get("/bookings", response_model=list[BookingOut], tags=["bookings"])
async def bookings(user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Booking).where(Booking.user_id == user).order_by(Booking.start))
    return rows.all()


@router.get("/bookings/{booking_id}", response_model=BookingOut, tags=["bookings"])
async def booking(booking_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await db.get(Booking, booking_id)
    if not b or b.user_id != user:
        raise HTTPException(404, "Booking not found")
    return b


# Webhooks: partners report new and changed bookings, even after the user closed the tab.

@router.post("/webhooks/{partner_id}", tags=["webhooks"])
async def webhook(partner_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    partner = partner_by_id(partner_id)
    if not partner:
        raise HTTPException(404, "Unknown partner")
    body = await request.body()
    try:
        events = partner.parse_webhook({k.lower(): v for k, v in request.headers.items()}, body)
    except WebhookRejected as e:
        raise HTTPException(401, str(e)) from e
    ids = [(await service.record(db, ev.booking, partner, "webhook", ev.event_id, ev.note)).id for ev in events]
    return {"received": len(events), "bookings": ids}


# Affiliate postbacks: the partner (or its affiliate network) reports a completed booking, its final
# price and our fee. GET with query parameters, as networks send them, or POST form/JSON.

@router.get("/postbacks/{partner_id}", tags=["webhooks"], operation_id="postback_get")
@router.post("/postbacks/{partner_id}", tags=["webhooks"], operation_id="postback_post")
async def postback(partner_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    partner = partner_by_id(partner_id)
    if not partner:
        raise HTTPException(404, "Unknown partner")
    params = dict(request.query_params)
    if request.method == "POST":
        if request.headers.get("content-type", "").startswith("application/json"):
            params |= await request.json()
        else:
            params |= dict(await request.form())
    try:
        pb = Postback(**params)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False)) from e
    if not partner.postback_token or not hmac.compare_digest(pb.token, partner.postback_token):
        raise HTTPException(401, "Bad postback token")
    booking = await service.record_postback(db, partner, pb)
    return {"booking": booking.id, "status": booking.status}


# Admin tracking.

@router.get("/admin/bookings", response_model=list[BookingOut], tags=["admin"], dependencies=[Depends(require_admin)])
async def admin_bookings(status: str | None = None, partner_id: str | None = None, mode: str | None = None,
                         db: AsyncSession = Depends(get_db)):
    q = select(Booking).order_by(Booking.created_at.desc())
    if status:
        q = q.where(Booking.status == status)
    if partner_id:
        q = q.where(Booking.partner_id == partner_id)
    if mode:
        q = q.where(Booking.mode == mode)
    return (await db.scalars(q.limit(500))).all()


class SandboxRailIn(BaseModel):
    delay_min: int | None = Field(default=None, ge=0, le=600)
    platform: str | None = Field(default=None, max_length=8)


@router.post("/admin/bookings/{booking_id}/sandbox-rail", response_model=BookingOut, tags=["admin"],
             dependencies=[Depends(require_admin)])
async def sandbox_rail(booking_id: str, body: SandboxRailIn, db: AsyncSession = Depends(get_db)):
    """Make the sandbox operator feed report a delay or a platform change for a train booking."""
    from app.integrations.mock.rail import RailSandbox

    b = await db.get(Booking, booking_id)
    partner = partner_by_id(b.partner_id) if b else None
    if not b or not isinstance(partner, RailSandbox) or not partner.get(b.partner_ref):
        raise HTTPException(404, "Not a live sandbox train booking")
    note = " · ".join(x for x in (f"Delay {body.delay_min} min" if body.delay_min is not None else "",
                                  f"Platform {body.platform}" if body.platform else "") if x)
    await partner.send_webhook(partner.live_update(b.partner_ref, body.delay_min, body.platform), note=f"Operator feed: {note}")
    await db.refresh(b)
    return b


class SandboxArtIn(BaseModel):
    status: Literal["shipped", "delivered", "damaged", "lost"]


@router.post("/admin/bookings/{booking_id}/sandbox-art", response_model=BookingOut, tags=["admin"],
             dependencies=[Depends(require_admin)])
async def sandbox_art(booking_id: str, body: SandboxArtIn, db: AsyncSession = Depends(get_db)):
    """Make the sandbox gallery's courier report a shipping update for an art purchase."""
    from app.integrations.mock.art import ArtSandbox

    b = await db.get(Booking, booking_id)
    partner = partner_by_id(b.partner_id) if b else None
    ref = b.partner_ref if b else ""
    if not b or not isinstance(partner, ArtSandbox) or not partner.get(ref) or not (partner.get(ref).art and partner.get(ref).art.shipping
                                                                                     and partner.get(ref).art.shipping.method == "ship"):
        raise HTTPException(404, "Not a shipped sandbox art purchase")
    await partner.send_webhook(partner.ship_update(ref, body.status), note=f"Courier: {body.status}")
    await db.refresh(b)
    return b


@router.post("/admin/bookings/{booking_id}/sandbox-status", response_model=BookingOut, tags=["admin"],
             dependencies=[Depends(require_admin)])
async def sandbox_status(booking_id: str, body: SandboxStatusIn, db: AsyncSession = Depends(get_db)):
    """Make a sandbox partner change a booking and send its webhook, to test status updates."""
    b = await db.get(Booking, booking_id)
    partner = partner_by_id(b.partner_id) if b else None
    if not b or not isinstance(partner, MockPartner) or not partner.get(b.partner_ref):
        raise HTTPException(404, "Not a live sandbox booking")
    await partner.send_webhook(partner.set_status(b.partner_ref, body.status), note=f"Sandbox partner set {body.status}")
    await db.refresh(b)
    return b
