"""Hotel search: every connected hotel partner at once, one card per property, one page per hotel.

Each room offer is also snapshotted as an `Offer` (mode "hotels", with `stay`), so the generic
checkout books exactly the room, dates and guests the user picked, at the partner that sells it.
"""

import asyncio
import hashlib
import time

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.config import get_settings
from app.db.models import HotelPhoto
from app.domains.hotels.merge import Cluster, Listing, km, merge
from app.domains.search.service import PartnerStatus
from app.integrations.base import Offer, StayDetails
from app.integrations.hotels import HotelContent, HotelPartner, HotelQuery, HotelResult, PartnerKind, Photo, RoomOffer
from app.integrations.registry import hotel_partners

# Whose content wins when partners disagree: the hotel's own chain, then booking sites, then bed banks.
PRIORITY: dict[str, int] = {"hotel_chain": 0, "booking_site": 1, "bed_bank": 2}


class PhotoOut(BaseModel):
    url: str
    caption: str | None
    credit: str


class PartnerOffers(BaseModel):
    id: str
    name: str
    kind: PartnerKind
    mock: bool
    offers: int
    from_total: float
    currency: str


class BestPrice(BaseModel):
    total: float
    per_night: float
    currency: str
    partner_id: str
    partner_name: str
    refundable: bool


class HotelCard(BaseModel):
    id: str
    name: str
    address: str
    lat: float
    lon: float
    stars: float | None
    review_score: float | None
    review_count: int | None
    review_source: str | None  # the partner whose guest reviews are shown
    distance_km: float  # from the search point
    photo: PhotoOut | None
    best: BestPrice
    free_cancellation_from: float | None  # cheapest refundable total, if any
    partners: list[PartnerOffers]  # every partner with rooms for these dates, cheapest first


class Source(BaseModel):
    partner_id: str
    partner_name: str
    kind: PartnerKind
    listed_as: str  # the property name in that partner's feed


class HotelDetail(HotelCard):
    description: str | None
    description_source: str | None
    amenities: list[str]
    house_rules: list[str]
    check_in_time: str | None
    check_out_time: str | None
    cancellation_summary: str | None
    phone: str | None
    photos: list[PhotoOut]
    sources: list[Source]


class RoomOfferOut(BaseModel):
    offer_id: str  # pass to POST /v1/checkout
    partner_id: str
    partner_name: str
    partner_kind: PartnerKind
    mock: bool
    room_name: str  # as this partner names it
    bed_type: str | None
    max_occupancy: int
    rooms: int
    price_per_night: float
    total: float
    currency: str
    taxes_included: float | None
    fees_at_property: float | None
    meal_plan: str
    refundable: bool
    cancellation: str
    available: int | None


class RoomGroup(BaseModel):
    room_type: str  # normalized: offers in one group are the same room type, comparable side by side
    name: str
    bed_type: str | None
    max_occupancy: int
    from_total: float
    offers: list[RoomOfferOut]  # cheapest first


class HotelSearchResponse(BaseModel):
    query: HotelQuery
    nights: int
    hotels: list[HotelCard]  # best price first
    partners: list[PartnerStatus]
    cached: bool = False


class HotelPage(BaseModel):
    query: HotelQuery
    nights: int
    hotel: HotelDetail
    rooms: list[RoomGroup]
    partners: list[PartnerStatus]


# Fan-out ----------------------------------------------------------------------


async def _ask(p: HotelPartner, q: HotelQuery) -> tuple[list[HotelResult], PartnerStatus]:
    t0 = time.monotonic()
    status, error, found = "ok", None, []
    try:
        found = await asyncio.wait_for(p.search_hotels(q), get_settings().partner_timeout_s)
    except TimeoutError:
        status, error = "timeout", f"no answer in {get_settings().partner_timeout_s:.0f} s"
    except Exception as e:  # one partner failing never fails the search
        status, error = "error", f"{type(e).__name__}: {e}"[:200]
    ms = int((time.monotonic() - t0) * 1000)
    return found, PartnerStatus(id=p.id, name=p.name, mock=p.mock, status=status, latency_ms=ms,
                                count=sum(len(r.offers) for r in found), error=error)


async def _gather(q: HotelQuery) -> tuple[list[Listing], list[PartnerStatus], bool]:
    key = "hotels:" + hashlib.sha256(q.model_dump_json().encode()).hexdigest()
    if hit := await cache.get(key):
        listings = [Listing(l["partner_id"], HotelContent(**l["content"]), [RoomOffer(**o) for o in l["offers"]])
                    for l in hit["listings"]]
        return listings, [PartnerStatus(**p) for p in hit["partners"]], True
    partners = hotel_partners()
    answers = await asyncio.gather(*(_ask(p, q) for p in partners))
    listings = [Listing(p.id, r.content, r.offers) for p, (found, _) in zip(partners, answers) for r in found]
    statuses = [st for _, st in answers]
    await cache.set(key, {"listings": [{"partner_id": l.partner_id, "content": l.content.model_dump(),
                                        "offers": [o.model_dump() for o in l.offers]} for l in listings],
                          "partners": [s.model_dump() for s in statuses]}, get_settings().search_cache_s)
    return listings, statuses, False


# Building cards and pages -----------------------------------------------------


def _partner(pid: str) -> HotelPartner:
    return next(p for p in hotel_partners() if p.id == pid)


def _ranked(c: Cluster) -> list[Listing]:
    return sorted(c.listings, key=lambda l: PRIORITY[_partner(l.partner_id).kind])


def offer_id(partner_id: str, o: RoomOffer) -> str:
    return f"{partner_id}:{o.partner_ref}"


def photo_id(url: str) -> str:
    return hashlib.sha256(url.encode()).hexdigest()[:32]


def _photo(p: Photo) -> PhotoOut:
    url = p.url if p.hosting == "hotlink" else f"{get_settings().api_base_url}/v1/hotels/photos/{photo_id(p.url)}"
    return PhotoOut(url=url, caption=p.caption, credit=p.credit)


def _all_offers(c: Cluster) -> list[tuple[Listing, RoomOffer]]:
    return sorted(((l, o) for l in c.listings for o in l.offers), key=lambda x: x[1].total)


def _card(c: Cluster, q: HotelQuery) -> dict:
    ranked = _ranked(c)
    lead = ranked[0].content
    reviewed = max((l for l in ranked if l.content.review_score is not None),
                   key=lambda l: l.content.review_count or 0, default=None)
    offers = _all_offers(c)
    cheapest_listing, cheapest = offers[0]
    refundable = next((o for _, o in offers if o.refundable), None)
    by_partner: dict[str, list[RoomOffer]] = {}
    for l, o in offers:
        by_partner.setdefault(l.partner_id, []).append(o)
    photos = [ph for l in ranked for ph in l.content.photos]
    stars = next((l.content.stars for l in ranked if l.content.stars is not None), None)
    return dict(
        id=c.id, name=lead.name, address=lead.address, lat=lead.lat, lon=lead.lon, stars=stars,
        review_score=reviewed.content.review_score if reviewed else None,
        review_count=reviewed.content.review_count if reviewed else None,
        review_source=_partner(reviewed.partner_id).name if reviewed else None,
        distance_km=round(km(q.lat, q.lon, lead.lat, lead.lon), 2),
        photo=_photo(photos[0]) if photos else None,
        best=BestPrice(total=cheapest.total, per_night=cheapest.price_per_night, currency=cheapest.currency,
                       partner_id=cheapest_listing.partner_id, partner_name=_partner(cheapest_listing.partner_id).name,
                       refundable=cheapest.refundable),
        free_cancellation_from=refundable.total if refundable else None,
        partners=[PartnerOffers(id=pid, name=_partner(pid).name, kind=_partner(pid).kind, mock=_partner(pid).mock,
                                offers=len(os), from_total=os[0].total, currency=os[0].currency)
                  for pid, os in by_partner.items()],
    )


def _union(lists: list[list[str]]) -> list[str]:
    seen, out = set(), []
    for item in (x for xs in lists for x in xs):
        if item.lower() not in seen:
            seen.add(item.lower())
            out.append(item)
    return out


def _detail(c: Cluster, q: HotelQuery) -> HotelDetail:
    ranked = _ranked(c)
    described = next((l for l in ranked if l.content.description), None)
    first = lambda attr: next((getattr(l.content, attr) for l in ranked if getattr(l.content, attr)), None)  # noqa: E731
    seen_urls: set[str] = set()
    photos = []
    for l in ranked:
        for ph in l.content.photos:
            if ph.url not in seen_urls:
                seen_urls.add(ph.url)
                photos.append(_photo(ph))
    return HotelDetail(
        **_card(c, q), description=described.content.description if described else None,
        description_source=_partner(described.partner_id).name if described else None,
        amenities=_union([l.content.amenities for l in ranked]), house_rules=_union([l.content.house_rules for l in ranked]),
        check_in_time=first("check_in_time"), check_out_time=first("check_out_time"),
        cancellation_summary=first("cancellation_summary"), phone=first("phone"), photos=photos[:24],
        sources=[Source(partner_id=l.partner_id, partner_name=_partner(l.partner_id).name, kind=_partner(l.partner_id).kind,
                        listed_as=l.content.name) for l in ranked],
    )


def _rooms(c: Cluster) -> list[RoomGroup]:
    ranked = {l.partner_id: i for i, l in enumerate(_ranked(c))}
    groups: dict[str, list[tuple[Listing, RoomOffer]]] = {}
    for l, o in _all_offers(c):
        groups.setdefault(o.room_type, []).append((l, o))
    out = []
    for rt, items in groups.items():
        named = min(items, key=lambda x: ranked[x[0].partner_id])[1]  # the name the most trusted source uses
        out.append(RoomGroup(
            room_type=rt, name=named.room_name, bed_type=named.bed_type, max_occupancy=max(o.max_occupancy for _, o in items),
            from_total=items[0][1].total,
            offers=[RoomOfferOut(offer_id=offer_id(l.partner_id, o), partner_id=l.partner_id, partner_name=_partner(l.partner_id).name,
                                 partner_kind=_partner(l.partner_id).kind, mock=_partner(l.partner_id).mock,
                                 **o.model_dump(exclude={"partner_ref", "room_type"})) for l, o in items],
        ))
    return sorted(out, key=lambda g: g.from_total)


async def _snapshot(c: Cluster, q: HotelQuery) -> None:
    """Every room offer becomes a bookable `Offer` carrying the stay, for POST /v1/checkout."""
    lead = _ranked(c)[0].content
    cin, cout = lead.check_in_time or "15:00", lead.check_out_time or "11:00"
    ttl = get_settings().offer_ttl_s
    for l, o in _all_offers(c):
        p = _partner(l.partner_id)
        stay = StayDetails(hotel_id=c.id, hotel_name=lead.name, address=lead.address, lat=lead.lat, lon=lead.lon,
                           room_name=o.room_name, room_type=o.room_type, bed_type=o.bed_type, meal_plan=o.meal_plan,
                           check_in=q.check_in, check_out=q.check_out, check_in_time=cin, check_out_time=cout,
                           nights=q.nights, guests=q.guests, rooms=q.rooms, price_per_night=o.price_per_night,
                           taxes_included=o.taxes_included, fees_at_property=o.fees_at_property)
        offer = Offer(
            id=offer_id(p.id, o), partner_ref=o.partner_ref, mode="hotels", partner=p.info, title=lead.name,
            subtitle=o.room_name, price=o.total, currency=o.currency, start=f"{q.check_in}T{cin}", end=f"{q.check_out}T{cout}",
            place=lead.address, availability=f"{o.available} left" if o.available else "Available", refundable=o.refundable,
            checkout="hosted", stay=stay,
            # One lead guest per room is asked at the partner; Aether never stores guest names for hotels.
            details={"Travellers": str(q.rooms), "Cancellation": o.cancellation, "Meal plan": o.meal_plan},
        )
        await cache.set(f"offer:{offer.id}", offer.model_dump(), ttl)


async def _register_photos(db: AsyncSession, clusters: list[Cluster]) -> None:
    """Photos whose partner forbids hotlinking are served from our store; remember where each comes from."""
    for c in clusters:
        for l in c.listings:
            for ph in l.content.photos:
                if ph.hosting == "copy" and not await db.get(HotelPhoto, photo_id(ph.url)):
                    db.add(HotelPhoto(id=photo_id(ph.url), partner_id=l.partner_id, source_url=ph.url, credit=ph.credit))
    await db.commit()


def _nearby(clusters: list[Cluster], q: HotelQuery) -> list[Cluster]:
    lead = lambda c: _ranked(c)[0].content  # noqa: E731
    return [c for c in clusters if km(q.lat, q.lon, lead(c).lat, lead(c).lon) <= q.radius_km and _all_offers(c)]


async def search_hotels(db: AsyncSession, q: HotelQuery) -> HotelSearchResponse:
    listings, statuses, cached = await _gather(q)
    clusters = _nearby(merge(listings), q)
    await _register_photos(db, clusters)
    cards = sorted((HotelCard(**_card(c, q)) for c in clusters), key=lambda h: h.best.total)
    return HotelSearchResponse(query=q, nights=q.nights, hotels=cards, partners=statuses, cached=cached)


async def hotel_page(db: AsyncSession, q: HotelQuery, hotel_id: str) -> HotelPage | None:
    listings, statuses, _ = await _gather(q)
    clusters = _nearby(merge(listings), q)
    c = next((c for c in clusters if hotel_id in c.aliases), None)
    if not c:
        return None
    await _register_photos(db, [c])
    await _snapshot(c, q)
    return HotelPage(query=q, nights=q.nights, hotel=_detail(c, q), rooms=_rooms(c), partners=statuses)
