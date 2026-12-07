"""Trains booked through Explore: the seller's operator feed, as recorded on the booking (ADR 0006).

The seller reports a delay or a platform change in its booking webhook (`ticket.delay_min`, `ticket.platform`);
for the rail sandbox that is `POST /v1/admin/bookings/{id}/sandbox-rail`. This feed reads it back, so a booked
train needs no second status provider. The ticket describes the first departure, so the first leg carries the
delay and platform; every leg is cancelled with the booking. The status is labelled with the seller: a sandbox
seller's feed is a sandbox feed.
"""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException

from app.db.models import Booking
from app.db.session import SessionLocal
from app.domains.trips.service import split_train_number
from app.integrations.base import PartnerInfo, RailDetails, TicketDetails
from app.integrations.registry import partner_by_id
from app.integrations.status import SegmentRef, SegmentStatus, StatusProvider, StopStatus, phase_at, shifted


def _ids(leg) -> tuple[str, str] | None:
    try:
        return split_train_number(leg.number, leg.operator)
    except HTTPException:
        return None


def _seller(b: Booking) -> PartnerInfo:
    """The booking's seller labels its feed: a sandbox seller (or one no longer known) is a sandbox feed."""
    partner = partner_by_id(b.partner_id)
    return PartnerInfo(id=b.partner_id, name=f"{b.partner_name} · operator feed", mock=partner.mock if partner else True)


class BookingFeed(StatusProvider):
    id = "booking_feed"
    name = "Seller operator feed"
    mock = True  # without its booking the seller is unknown: never shown as live
    modes = ("train",)

    def feed_key(self, seg: SegmentRef) -> str:
        return f"{self.id}:{seg.booking_id}:{seg.origin}:{seg.carrier}{seg.number}"

    async def _booking(self, seg: SegmentRef) -> Booking | None:
        async with SessionLocal() as db:
            return await db.get(Booking, seg.booking_id)

    async def info_for(self, seg: SegmentRef) -> PartnerInfo:
        b = await self._booking(seg)
        return _seller(b) if b else self.info

    async def fetch(self, seg: SegmentRef) -> SegmentStatus | None:
        b = await self._booking(seg)
        if not b or not b.rail:
            return None
        rail = RailDetails(**b.rail)
        legs = [(i, leg) for i, leg in enumerate(rail.legs) if leg.origin_id == seg.origin and _ids(leg) == (seg.carrier, seg.number)]
        if not legs:
            return None
        i, leg = legs[0]
        info = _seller(b)
        ticket = TicketDetails(**(b.ticket or {}))
        delay = (ticket.delay_min or 0) if i == 0 else 0
        cancelled = b.status in ("cancelled", "refunded")
        clock = datetime.now(UTC)
        dep_at, arr_at = datetime.fromisoformat(seg.departs_at), datetime.fromisoformat(seg.arrives_at)
        phase = phase_at(clock, dep_at + timedelta(minutes=delay), arr_at + timedelta(minutes=delay), cancelled, False)
        dep = StopStatus(code=seg.origin, scheduled=seg.departs_at,
                         platform=(ticket.platform if i == 0 and ticket.platform else leg.platform_from))
        arr = StopStatus(code=seg.destination, scheduled=seg.arrives_at, platform=leg.platform_to)
        if not cancelled:
            dep.estimated, arr.estimated = shifted(seg.departs_at, delay), shifted(seg.arrives_at, delay)
            dep.actual = dep.estimated if phase in ("departed", "arrived") else None
            arr.actual = arr.estimated if phase == "arrived" else None
        d = 0 if cancelled else delay
        return SegmentStatus(phase=phase, departure=dep, arrival=arr, departure_delay_min=d, arrival_delay_min=d,
                             delay_min=d, provider=info, observed_at=clock)


BOOKING_FEED = BookingFeed()
