"""Costs routes: receipt parsing in memory (nothing written to disk or logs), sample rates and conversion."""

import builtins
import logging
import tempfile

import pypdf  # noqa: F401  (imported before files are blocked below)

from tests.conftest import USER
from tests.unit.test_receipts import ITALIAN, minimal_pdf


async def test_receipt_routes(client):
    r = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "text/plain; charset=utf-8"},
                          content=ITALIAN.encode())
    assert r.status_code == 200
    body = r.json()
    assert (body["merchant"], body["total"], body["currency"], body["category"], body["stored"]) == (
        "Ristorante Da Mario", 14.5, "EUR", "Food", False)
    pdf = minimal_pdf(["Hotel Brera", "Check-in 16 Nov 2026", "Total due EUR 412.00"])
    r = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "application/pdf"}, content=pdf)
    assert (r.json()["total"], r.json()["date"], r.json()["source"]) == (412.0, "2026-11-16", "pdf")
    photo = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "image/jpeg"}, content=b"\xff\xd8")
    assert photo.status_code == 415 and "on the device" in photo.text
    assert (await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "application/json"},
                              content=b"{}")).status_code == 415
    assert (await client.post("/v1/costs/receipts/parse", headers={"content-type": "text/plain"},
                              content=b"x")).status_code == 401
    bad = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "application/pdf"}, content=b"%PDF-1.4 x")
    assert bad.status_code == 422 and bad.json()["detail"] == "This PDF could not be read"  # never quotes the receipt


async def test_receipt_is_never_written_or_logged(client, monkeypatch, caplog):
    def refuse(*a, **kw):
        raise AssertionError("a receipt must not touch the disk")

    for name in ("SpooledTemporaryFile", "NamedTemporaryFile", "TemporaryFile", "mkstemp"):
        monkeypatch.setattr(tempfile, name, refuse)
    monkeypatch.setattr(builtins, "open", refuse)
    caplog.set_level(logging.DEBUG)
    r = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "text/plain"}, content=ITALIAN.encode())
    big = await client.post("/v1/costs/receipts/parse", headers={**USER, "content-type": "text/plain"},
                            content=b"a" * 5_000_001)
    monkeypatch.undo()
    assert r.status_code == 200 and big.status_code == 413
    assert "Mario" not in caplog.text and "14,50" not in caplog.text


async def test_rates_and_convert(client):
    assert (await client.get("/v1/costs/rates")).status_code == 401  # signed in, like every route (a paid provider later)
    t = (await client.get("/v1/costs/rates", headers=USER)).json()
    assert t["base"] == "EUR" and t["rates"]["EUR"] == 1 and t["provider"]["mock"] and "not market rates" in t["note"]
    usd = (await client.get("/v1/costs/rates", headers=USER, params={"base": "usd"})).json()
    assert usd["base"] == "USD" and usd["rates"]["USD"] == 1 and round(usd["rates"]["EUR"] * t["rates"]["USD"], 4) == 1
    assert (await client.get("/v1/costs/rates", headers=USER, params={"base": "XXX"})).status_code == 422
    out = (await client.post("/v1/costs/convert", headers=USER, json={"to": "JPY", "items": [
        {"amount": 10, "currency": "EUR"}, {"amount": 10.8, "currency": "USD"}]})).json()
    assert [i["converted"] for i in out["items"]] == [1620.0, 1620.0] and out["total"] == 3240.0  # yen: no decimals
    assert out["provider"]["mock"] and out["as_of"]
    eur = (await client.post("/v1/costs/convert", headers=USER, json={"to": "eur", "items": [{"amount": 1, "currency": "GBP"}]})).json()
    assert eur["items"][0]["converted"] == 1.18
    assert (await client.post("/v1/costs/convert", headers=USER, json={"to": "EUR", "items": [
        {"amount": 1, "currency": "XYZ"}]})).status_code == 422
