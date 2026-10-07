"""Checkout hand-off and the booking record.

A booking reaches us three ways, all through `record`: the partner's webhook, the
partner's booking-status API (on return and in the reconcile job), or a manual
confirmation for deep-link partners. Whichever comes first creates the booking; later
ones update it, and replayed webhook events are ignored.
"""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import Booking, BookingEvent, CheckoutSession
from app.domains.search.service import offer_snapshot
from app.integrations.base import Offer, Partner, PartnerBooking, Postback
from app.integrations.registry import partner_by_id

FIELDS = ("confirmation_code", "mode", "title", "start", "end", "origin", "destination", "place", "travellers",
          "price", "currency", "status", "cancellation_rules", "manage_url", "cancel_url", "car_mode", "provider",
          "service_level", "fee_rate", "commission", "commission_currency", "commission_status", "stay", "raw", "rail", "ticket", "art")


def _partner(partner_id: str) -> Partner:
    p = partner_by_id(partner_id)
    if not p:
        raise HTTPException(404, f"Unknown partner {partner_id}")
    return p


def as_partner_booking(b: Booking) -> PartnerBooking:
    return PartnerBooking(partner_ref=b.partner_ref, session_ref=b.session_id,
                          **{f: getattr(b, f) for f in FIELDS if getattr(b, f) is not None})


async def record(db: AsyncSession, pb: PartnerBooking, partner: Partner, source: str,
                 event_id: str | None = None, note: str | None = None) -> Booking:
    if event_id:
        seen = await db.scalar(select(BookingEvent).where(
            BookingEvent.partner_id == partner.id, BookingEvent.partner_event_id == event_id))
        if seen:
            return await db.get(Booking, seen.booking_id)

    session = None
    if pb.session_ref:
        session = await db.get(CheckoutSession, pb.session_ref) or await db.scalar(
            select(CheckoutSession).where(CheckoutSession.partner_session_ref == pb.session_ref))

    booking = await db.scalar(select(Booking).where(Booking.partner_id == partner.id, Booking.partner_ref == pb.partner_ref))
    previous = booking.status if booking else None
    if booking is None:
        booking = Booking(partner_id=partner.id, partner_name=partner.name, partner_ref=pb.partner_ref, source=source,
                          user_id=session.user_id if session else None, session_id=session.id if session else None)
        db.add(booking)
    elif session and not booking.user_id:
        booking.user_id, booking.session_id = session.user_id, session.id
    if pb.stay:
        pb = pb.model_copy(update={"travellers": []})  # hotel guest data stays at the partner
    for f in FIELDS:
        value = getattr(pb, f)
        if f in ("stay", "rail", "ticket", "art") and value is not None:
            value = value.model_dump()  # JSON columns
        if value is not None and value != [] and value != {}:
            setattr(booking, f, value)
    await db.flush()

    if previous != booking.status or event_id:
        db.add(BookingEvent(booking_id=booking.id, partner_id=partner.id, partner_event_id=event_id,
                            status=booking.status, source=source, note=note))
    if session and session.booking_id is None:
        session.booking_id, session.state = booking.id, "completed"
    await db.commit()
    await db.refresh(booking)
    return booking


async def start_checkout(db: AsyncSession, user_id: str, offer_id: str) -> tuple[CheckoutSession, str, Offer]:
    offer = await offer_snapshot(offer_id)
    if not offer:
        raise HTTPException(410, "Offer expired; search again")
    partner = _partner(offer.partner.id)
    session = CheckoutSession(user_id=user_id, partner_id=partner.id, mode=offer.mode, offer=offer.model_dump())
    db.add(session)
    await db.flush()
    return_url = f"{get_settings().web_origin}/explore/return?session={session.id}"
    start = await partner.start_checkout(offer, session.id, return_url)
    session.partner_session_ref = start.partner_session_ref
    session.state = "redirected" if offer.checkout == "hosted" else "external"
    await db.commit()
    return session, start.redirect_url, offer


async def own_session(db: AsyncSession, user_id: str, session_id: str) -> CheckoutSession:
    session = await db.get(CheckoutSession, session_id)
    if not session or session.user_id != user_id:
        raise HTTPException(404, "Checkout session not found")
    return session


async def check_session(db: AsyncSession, session: CheckoutSession) -> Booking | None:
    """On return from the partner: ask its booking-status API, so a late or lost webhook doesn't matter."""
    if session.booking_id:
        return await db.get(Booking, session.booking_id)
    if session.state != "redirected":
        return None
    partner = _partner(session.partner_id)
    pb = await partner.fetch_booking(session.id, session.partner_session_ref)
    return await record(db, pb, partner, "status_api") if pb else None


async def manual_confirm(db: AsyncSession, session: CheckoutSession, code: str, travellers: list[str]) -> Booking:
    offer = Offer(**session.offer)
    if session.state != "external" or offer.checkout != "deep_link":
        raise HTTPException(409, "Only deep-link checkouts are confirmed by hand")
    pb = PartnerBooking(
        partner_ref=f"{offer.partner_ref}:{code}", confirmation_code=code, session_ref=session.id, status="confirmed",
        mode=offer.mode, title=offer.title, start=offer.start, end=offer.end, origin=offer.origin,
        destination=offer.destination, place=offer.place, travellers=[{"name": t} for t in travellers if t.strip()],
        price=offer.price, currency=offer.currency, cancellation_rules="Set by the partner; see your confirmation email",
        raw={"event_id": offer.partner_ref, "manual": True},
    )
    return await record(db, pb, _partner(session.partner_id), "manual", note="Confirmed by the user on return")


async def record_postback(db: AsyncSession, partner: Partner, pb: Postback) -> Booking:
    """Affiliate conversion: the partner's report (price, order id, fee) merged with the offer the user chose."""
    session = await db.get(CheckoutSession, pb.subid)
    if not session or session.partner_id != partner.id:
        raise HTTPException(404, "Postback names no checkout session of this partner")
    offer = Offer(**session.offer)
    manage, cancel = partner.manage_links(offer, pb.order_id)
    booking = PartnerBooking(
        partner_ref=pb.order_id, confirmation_code=pb.order_id, session_ref=session.id, status=pb.status, mode=offer.mode,
        title=f"{offer.provider} · {offer.title}" if offer.provider else offer.title, start=pb.start or offer.start, end=offer.end,
        origin=offer.origin, destination=offer.destination, place=offer.place, price=pb.amount,
        currency=pb.currency or offer.currency, car_mode=offer.car_mode, provider=offer.provider,
        service_level=pb.service_level or offer.service_level, fee_rate=pb.rate, commission=pb.commission,
        commission_currency=(pb.currency or offer.currency) if pb.commission is not None else None,
        commission_status=pb.commission_status, cancellation_rules="Set by the provider; see its app or confirmation email"
        if not offer.inclusions else f"Insurance: {offer.inclusions.insurance} · Mileage: {offer.inclusions.mileage} · Deposit: {offer.inclusions.deposit}",
        manage_url=manage, cancel_url=cancel, raw={"postback": pb.model_dump(exclude={"token"})},
    )
    # Networks resend identical postbacks; a new amount, status or fee state is a new event.
    event_id = f"{pb.order_id}:{pb.status}:{pb.amount}:{pb.commission}:{pb.commission_status}"
    note = "Affiliate postback" + (f" · fee {pb.commission} {pb.currency or offer.currency or ''} ({pb.commission_status or 'pending'})"
                                    if pb.commission is not None else " · fee not reported yet")
    return await record(db, booking, partner, "postback", event_id, note)


async def reconcile(db: AsyncSession) -> int:
    """Background pass: open checkouts with no booking, then status refresh for partners without webhooks."""
    s, now = get_settings(), datetime.now(UTC)
    found = 0
    open_sessions = await db.scalars(select(CheckoutSession).where(
        CheckoutSession.state == "redirected", CheckoutSession.booking_id.is_(None),
        CheckoutSession.created_at < now - timedelta(seconds=s.reconcile_after_s),
        CheckoutSession.created_at > now - timedelta(days=1)))
    for session in open_sessions.all():
        if await check_session(db, session):
            found += 1
    stale = await db.scalars(select(Booking).where(
        Booking.status.in_(["pending", "confirmed", "changed"]),
        Booking.updated_at < now - timedelta(seconds=s.refresh_interval_s)))
    for b in stale.all():
        partner = partner_by_id(b.partner_id)
        if not partner or partner.has_webhooks:
            continue
        current = await partner.refresh(as_partner_booking(b))
        if current and current.status != b.status:
            await record(db, current, partner, "status_api", note="Status refresh")
        else:
            b.updated_at = now
            await db.commit()
    return found
