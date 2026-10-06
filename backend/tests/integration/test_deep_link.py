"""Deep-link partners (Ticketmaster) send no callback: the user confirms on return."""

from app.domains.booking import service as booking_service
from app.domains.search import service as search_service
from app.integrations.base import CheckoutStart, Offer, Partner, SearchQuery
from tests.conftest import USER


class DeepLinkStub(Partner):
    id, name, modes, has_webhooks = "stub_tickets", "Stub tickets", ("events",), False

    async def search(self, q: SearchQuery) -> list[Offer]:
        return [Offer(id="stub_tickets:e1", partner_ref="e1", mode="events", partner=self.info, title="Show",
                      price=80.0, currency="USD", start="2026-10-22T20:00", end=None, availability="On sale",
                      checkout="deep_link")]

    async def start_checkout(self, offer, session_id, return_url):
        return CheckoutStart(redirect_url="https://tickets.example/e1", partner_session_ref="e1")


async def test_manual_confirmation(client, monkeypatch):
    stub = DeepLinkStub()
    monkeypatch.setattr(search_service, "partners_for", lambda mode, car_mode=None: [stub])
    monkeypatch.setattr(booking_service, "partner_by_id", lambda pid: stub)
    offer = (await client.post("/v1/search", headers=USER, json={"mode": "events", "start_date": "2026-10-22"})).json()["offers"][0]
    out = (await client.post("/v1/checkout", headers=USER, json={"offer_id": offer["id"]})).json()
    assert out["checkout"] == "deep_link" and out["redirect_url"] == "https://tickets.example/e1"
    s = (await client.get(f"/v1/checkout/{out['session_id']}", headers=USER)).json()
    assert s["state"] == "external" and s["booking"] is None
    r = await client.post(f"/v1/checkout/{out['session_id']}/confirm", headers=USER,
                          json={"confirmation_code": "TM-12345", "travellers": ["Ada Rossi"]})
    b = r.json()["booking"]
    assert b["status"] == "confirmed" and b["source"] == "manual" and b["confirmation_code"] == "TM-12345"
