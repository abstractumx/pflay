"""Normalization and webhook signatures for the real partner adapters, on recorded-shape fixtures."""

import hashlib
import hmac
import json

import pytest

from app.integrations.base import SearchQuery, WebhookRejected
from app.integrations.duffel.partner import DuffelPartner, _minutes
from app.integrations.ticketmaster.partner import TicketmasterPartner

SEG = {"departing_at": "2026-10-21T14:35:00", "arriving_at": "2026-10-21T17:20:00",
       "marketing_carrier": {"iata_code": "AZ", "name": "ITA Airways"}, "marketing_carrier_flight_number": "610"}
SLICE = {"origin": {"iata_code": "MXP"}, "destination": {"iata_code": "JFK"}, "duration": "PT8H45M", "segments": [SEG]}
OFFER = {"id": "off_1", "total_amount": "612.40", "total_currency": "EUR", "owner": {"name": "ITA Airways"},
         "slices": [SLICE], "expires_at": "2026-10-06T12:00:00Z", "conditions": {"refund_before_departure": {"allowed": True}}}
ORDER = {"id": "ord_1", "booking_reference": "RZPVXS", "owner": {"name": "ITA Airways"}, "slices": [SLICE],
         "passengers": [{"given_name": "Ada", "family_name": "Rossi", "type": "adult"}], "total_amount": "612.40",
         "total_currency": "EUR", "metadata": {"aether_session": "s1"}}


def test_duffel_offer_and_order():
    d = DuffelPartner("tok", "whsec")
    o = d._offer(OFFER)
    assert (o.id, o.price, o.start, o.end, o.duration_min, o.stops, o.refundable) == (
        "duffel:off_1", 612.4, "2026-10-21T14:35", "2026-10-21T17:20", 525, 0, True)
    b = d._booking(ORDER)
    assert b.confirmation_code == "RZPVXS" and b.session_ref == "s1" and b.travellers[0]["name"] == "Ada Rossi"
    assert o.route == ["MXP", "JFK"]
    assert _minutes("P1DT2H5M") == 1565


def test_duffel_webhook_signature():
    d = DuffelPartner("tok", "whsec")
    body = json.dumps({"id": "wev_1", "type": "order.airline_initiated_change_detected", "data": {"object": ORDER}}).encode()
    sig = hmac.new(b"whsec", b"1700000000." + body, hashlib.sha256).hexdigest()
    [ev] = d.parse_webhook({"x-duffel-signature": f"t=1700000000,v1={sig}"}, body)
    assert ev.event_id == "wev_1" and ev.booking.status == "changed"
    with pytest.raises(WebhookRejected):
        d.parse_webhook({"x-duffel-signature": "t=1700000000,v1=00"}, body)


def test_ticketmaster_offer():
    e = {"id": "G5v", "name": "Knicks vs Celtics", "url": "https://tm.example/G5v",
         "dates": {"start": {"localDate": "2026-10-22", "localTime": "19:30:00"}, "status": {"code": "onsale"}},
         "priceRanges": [{"min": 85.0, "currency": "USD"}], "classifications": [{"segment": {"name": "Sports"}}],
         "_embedded": {"venues": [{"name": "Madison Square Garden", "city": {"name": "New York"}}]}}
    o = TicketmasterPartner("k")._offer(e, SearchQuery(mode="events", start_date="2026-10-21", travellers=2))
    assert (o.price, o.start, o.place, o.checkout, o.availability) == (
        170.0, "2026-10-22T19:30", "Madison Square Garden, New York", "deep_link", "On sale")


def test_geocode_variants():
    from app.core.geocode import variants

    assert variants("The Greenwich Hotel, 377 Greenwich St, New York, NY") == [
        "The Greenwich Hotel, 377 Greenwich St, New York, NY", "377 Greenwich St, New York, NY",
        "The Greenwich Hotel, 377 Greenwich St, New York", "The Greenwich Hotel, 377 Greenwich St"]
    assert variants("JFK Terminal 1, Jamaica, NY") == ["JFK Terminal 1, Jamaica, NY", "JFK Terminal 1, Jamaica", "JFK Terminal 1"]
