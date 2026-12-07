"""Receipt parsing heuristics: merchant, date, total, currency and a category guess, from text, HTML and PDF."""

import pytest

from app.domains.costs.receipts import ReceiptError, parse

ITALIAN = """Ristorante Da Mario
Via Roma 12, 20121 Milano
P.IVA 01234567890
18/11/2026 13:05
2 Coperto            5,00
1 Pizza margherita   9,50
Totale IVA inclusa € 14,50
Contanti 20,00
Resto 5,50
"""

RIDE = """UBER
Thanks for riding
Nov 3, 2026
Trip fare $23.10
Booking fee $2.50
Total $25.60
"""

HOTEL_HTML = """<html><head><style>.x { color: red }</style><title>Your folio</title></head><body>
<h1>Hotel Brera</h1><table><tr><td>Check-in</td><td>2026-11-16</td></tr>
<tr><td>City tax</td><td>EUR 7.00</td></tr><tr><td><b>Total due</b></td><td>EUR 412.00</td></tr></table></body></html>"""


def minimal_pdf(lines: list[str]) -> bytes:
    """A one-page PDF with a text layer, written by hand so the test needs no PDF writer."""
    ops = "BT /F1 12 Tf 72 720 Td 14 TL " + " ".join(f"({ln}) Tj T*" for ln in lines) + " ET"
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            f"<< /Length {len(ops)} >>\nstream\n{ops}\nendstream",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]
    out, offsets = b"%PDF-1.4\n", []
    for i, body in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{body}\nendobj\n".encode("latin-1")
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


def test_italian_restaurant_receipt():
    r = parse(ITALIAN.encode(), "text/plain")
    assert (r.merchant, r.date, r.total, r.currency, r.category) == ("Ristorante Da Mario", "2026-11-18", 14.5, "EUR", "Food")
    assert r.stored is False and r.source == "text"


def test_ride_receipt_in_dollars():
    r = parse(RIDE.encode(), "text/plain")
    assert (r.merchant, r.date, r.total, r.currency, r.category) == ("UBER", "2026-11-03", 25.6, "USD", "Transport")
    assert "$ read as US dollars" in r.warnings


def test_hotel_email_receipt():
    r = parse(HOTEL_HTML.encode(), "text/html")
    assert (r.merchant, r.date, r.total, r.currency, r.category) == ("Hotel Brera", "2026-11-16", 412.0, "EUR", "Hotel")


def test_number_formats_and_ambiguous_dates():
    assert parse("Kaufhaus\nGesamtbetrag 1.234,56 EUR\n".encode(), "text/plain").total == 1234.56
    assert parse("Store\nTOTAL USD 1,234.56\n".encode(), "text/plain").total == 1234.56
    r = parse("Bakery\n03/04/2026\nTotal 4.20 CHF\n".encode(), "text/plain")
    assert r.date == "2026-04-03" and any("swapped" in w for w in r.warnings)
    r = parse("Diner\n03/04/2026\nTotal $4.20\n".encode(), "text/plain")
    assert r.date == "2026-03-04"  # dollars: read month first
    r = parse("Kiosk\nespresso 1.20\n".encode(), "text/plain")
    assert r.total == 1.2 and "No total line found: took the largest amount" in r.warnings and r.currency is None


def test_pdf_text_layer():
    pdf = minimal_pdf(["Trenitalia", "Biglietto treno Milano - Roma", "Data 22.10.2026", "Totale EUR 89.90"])
    r = parse(pdf, "application/pdf")
    assert (r.merchant, r.date, r.total, r.currency, r.category, r.source) == (
        "Trenitalia", "2026-10-22", 89.9, "EUR", "Trains", "pdf")
    with pytest.raises(ReceiptError):
        parse(b"%PDF-1.4 not really", "application/pdf")
    with pytest.raises(ReceiptError):
        parse(b"   \n  ", "text/plain")
