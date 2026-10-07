"""Pages that stand in for a partner's own checkout and manage-booking screens.

They exist only for sandbox partners. A real partner hosts these on its own site and
takes payment there; these pages ask for traveller names only and never for card data.
"""

import hashlib
from html import escape
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import CheckoutSession
from app.db.session import get_db
from app.integrations.base import Offer
from app.integrations.mock.affiliate import AffiliateSandbox, provider_link
from app.integrations.mock.art import ArtSandbox
from app.integrations.mock.partner import MockPartner
from app.integrations.registry import partner_by_id

router = APIRouter(prefix="/sandbox", include_in_schema=False)

STYLE = """<style>body{background:#000;color:#e6edf3;font:15px/1.5 ui-monospace,Menlo,monospace;max-width:560px;margin:40px auto;padding:0 16px}
h1{font-size:18px;letter-spacing:.12em;text-transform:uppercase}.tag{border:1px solid #f5c542;color:#f5c542;padding:2px 6px;font-size:11px}
.box{border:1px solid #2a2f36;padding:16px;margin:16px 0}input{background:#000;color:#e6edf3;border:1px solid #2a2f36;padding:8px;width:100%;margin:4px 0 10px;box-sizing:border-box}
button{background:#4fc3f7;color:#000;border:0;padding:10px 14px;font:inherit;font-weight:700;text-transform:uppercase;margin:4px 4px 0 0;cursor:pointer}
button.alt{background:transparent;color:#9aa4ae;border:1px solid #2a2f36}p.muted{color:#7d8590;font-size:12px}</style>"""


def _mock(partner_id: str) -> MockPartner:
    p = partner_by_id(partner_id)
    if not isinstance(p, MockPartner):
        raise HTTPException(404, "Not a sandbox partner")
    return p


def _safe_return(url: str) -> str:
    if not url.startswith(get_settings().web_origin + "/"):
        raise HTTPException(400, "Return URL must point at the Aether web app")
    return url


def _stay_box(link: dict[str, str], o: Offer) -> str:
    """Hotel deep link: the stay as the partner reads it from the link Aether opened."""
    s = o.stay
    rows = [("Hotel", link.get("hotel")), ("Room", link.get("room")), ("Check-in", f"{link.get('check_in')} from {s.check_in_time or '—'}"),
            ("Check-out", f"{link.get('check_out')} by {s.check_out_time or '—'}"), ("Guests", link.get("guests")),
            ("Rooms", link.get("rooms")), ("Meal plan", s.meal_plan), ("Cancellation", o.details.get("Cancellation")),
            ("Total", f"{o.price:,.2f} {o.currency}" + (f" (incl. {s.taxes_included:,.2f} taxes)" if s.taxes_included else "")),
            ("Due at property", f"{s.fees_at_property:,.2f} {o.currency} city tax" if s.fees_at_property else None)]
    body = "".join(f"<tr><td class=muted>{escape(k)}</td><td>{escape(str(v))}</td></tr>" for k, v in rows if v)
    return f"<div class=box><p class=muted>Filled in from Aether's link (affiliate id {escape(link.get('aid', '—'))})</p><table>{body}</table></div>"


@router.get("/{partner_id}/checkout/{session_id}", response_class=HTMLResponse)
async def checkout_page(partner_id: str, session_id: str, return_url: str, request: Request, db: AsyncSession = Depends(get_db)):
    partner = _mock(partner_id)
    session = await db.get(CheckoutSession, session_id)
    if not session:
        raise HTTPException(404, "Unknown session")
    o = Offer(**session.offer)
    n = int(o.details.get("Travellers") or 1)
    label = (lambda i: f"Lead guest, room {i + 1}") if o.stay else (lambda i: f"Traveller {i + 1} full name")
    names = "".join(f'<input name="traveller" placeholder="{label(i)}" required>' for i in range(max(1, n)))
    if o.stay:
        names = _stay_box(dict(request.query_params), o) + names + \
            "<p class=muted>A real hotel partner asks for guest details, payment and any deposit here.</p>"
    price = f"{o.price:,.2f} {o.currency}" if o.price is not None else "Price on request"
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>{escape(partner.name)} checkout</title>{STYLE}
<h1>{escape(partner.name)} <span class=tag>SANDBOX</span></h1>
<p class=muted>This page stands in for the partner's checkout. A real partner takes payment here, on its own site; Aether never sees card data. Nothing is charged.</p>
<div class=box><b>{escape(o.title)}</b><br>{escape(o.subtitle or "")}<br>{escape(o.start or "")}{" → " + escape(o.end) if o.end else ""}<br><b>{escape(price)}</b></div>
<form method=post>{names}<input type=hidden name=return_url value="{escape(return_url)}">
<button name=action value=confirm>Confirm booking</button>
{'<button name=action value=confirm style="background:#fff">Pay with Apple Pay</button>' if o.rail and o.rail.apple_pay else ''}
{_delivery(o)}
<button class=alt name=action value=drop title="Confirm without sending the webhook, to test the reconcile path">Confirm, drop webhook</button>
<button class=alt name=action value=cancel formnovalidate>Cancel</button></form>"""


@router.post("/{partner_id}/checkout/{session_id}")
async def checkout_submit(partner_id: str, session_id: str, tasks: BackgroundTasks, action: str = Form(...),
                          return_url: str = Form(...), traveller: list[str] = Form(default=[]), delivery: str | None = Form(None),
                          db: AsyncSession = Depends(get_db)):
    partner = _mock(partner_id)
    back = _safe_return(return_url)
    if action == "cancel":
        return RedirectResponse(f"{back}&{urlencode({'outcome': 'cancelled'})}", 303)
    session = await db.get(CheckoutSession, session_id)
    if not session:
        raise HTTPException(404, "Unknown session")
    offer = Offer(**session.offer)
    travellers = [{"name": t} for t in traveller if t.strip()]
    booking = (partner.confirm_art(session_id, offer, travellers, delivery or "ship") if isinstance(partner, ArtSandbox)
               else partner.confirm(session_id, offer, travellers))
    if action != "drop":
        tasks.add_task(partner.send_webhook, booking, "Booking confirmed")
    return RedirectResponse(back, 303)


@router.get("/{partner_id}/manage/{ref}", response_class=HTMLResponse)
async def manage_page(partner_id: str, ref: str):
    partner = _mock(partner_id)
    b = partner.get(ref)
    if not b:
        raise HTTPException(404, "Booking not found at the partner (sandbox data resets on restart)")
    who = ", ".join(escape(t.get("name", "")) for t in b.travellers)
    cancel = "" if b.status in ("cancelled", "refunded") else (
        '<form method=post action="cancel" id=cancel><button>Cancel this booking</button></form>')
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Manage booking</title>{STYLE}
<h1>{escape(partner.name)} · manage booking <span class=tag>SANDBOX</span></h1>
<div class=box>Ref <b>{escape(b.partner_ref)}</b> · code <b>{escape(b.confirmation_code or "")}</b><br>{escape(b.title)}<br>
{escape(b.start or "")}<br>{who}<br>Status: <b>{escape(b.status.upper())}</b><br><span class=muted>{escape(b.cancellation_rules or "")}</span></div>{cancel}
<p class=muted>Changes made here reach Aether through the partner's webhook.</p>"""


@router.post("/{partner_id}/manage/{ref}/cancel")
async def manage_cancel(partner_id: str, ref: str):
    partner = _mock(partner_id)
    if not partner.get(ref):
        raise HTTPException(404, "Booking not found")
    await partner.send_webhook(partner.set_status(ref, "cancelled"), note="Cancelled at the partner")
    return RedirectResponse(f"/sandbox/{partner_id}/manage/{ref}", 303)


# Affiliate hand-off (rides and rentals): stands in for the provider's own app or booking flow.

@router.get("/{partner_id}/handoff/{session_id}", response_class=HTMLResponse)
async def handoff_page(partner_id: str, session_id: str, return_url: str, db: AsyncSession = Depends(get_db)):
    partner = _mock(partner_id)
    session = await db.get(CheckoutSession, session_id)
    if not isinstance(partner, AffiliateSandbox) or not session:
        raise HTTPException(404, "Unknown hand-off")
    o = Offer(**session.offer)
    price = f"{o.price:,.2f}{f' – {o.price_max:,.2f}' if o.price_max else ''} {o.currency}" if o.price is not None else "Price at provider"
    if o.car_mode == "ride":
        filled = [("Pickup", o.origin), ("Drop-off", o.destination), ("Time", (o.start or "").replace("T", " ")),
                  ("Service", f"{o.title} ({o.service_level})")]
    else:
        filled = [("Pickup", o.origin), ("Return", o.destination), ("From", (o.start or "").replace("T", " ")),
                  ("Until", (o.end or "").replace("T", " ")), ("Vehicle", f"{o.service_level}: {o.title}")]
        if o.inclusions:
            filled += [("Insurance", o.inclusions.insurance), ("Mileage", o.inclusions.mileage), ("Deposit", o.inclusions.deposit)]
    rows = "".join(f"<tr><td class=muted>{escape(k)}</td><td>{escape(v or '')}</td></tr>" for k, v in filled)
    link = provider_link(o, session_id)
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>{escape(o.provider or partner.name)} · hand-off</title>{STYLE}
<h1>{escape(o.provider or "")} <span class=tag>SANDBOX</span></h1>
<p class=muted>This page stands in for {escape(o.provider or "the provider")}'s own {"app" if o.car_mode == "ride" else "booking flow"}, opened with the search filled in. The provider takes payment and deposits; Aether never sees card data. Nothing is charged here.</p>
<div class=box><table>{rows}</table><p><b>{escape(price)}</b></p>
<p class=muted>Real link that would open: <a href="{escape(link)}" target=_blank rel=noreferrer style="color:#4fc3f7;word-break:break-all">{escape(link)}</a></p></div>
<form method=post><input type=hidden name=return_url value="{escape(return_url)}">
<button name=action value=complete>Complete {"ride" if o.car_mode == "ride" else "booking"}</button>
<button class=alt name=action value=nofee title="The partner confirms the booking but has not reported our fee yet">Complete, fee not reported</button>
<button class=alt name=action value=cancel>Cancel</button></form>
<p class=muted>Completing sends the affiliate postback a real partner would: order id, final price, our fee.</p>"""


@router.post("/{partner_id}/handoff/{session_id}", response_class=HTMLResponse)
async def handoff_submit(partner_id: str, session_id: str, action: str = Form(...), return_url: str = Form(...),
                         db: AsyncSession = Depends(get_db)):
    partner = _mock(partner_id)
    back = _safe_return(return_url)
    session = await db.get(CheckoutSession, session_id)
    if not isinstance(partner, AffiliateSandbox) or not session:
        raise HTTPException(404, "Unknown hand-off")
    if action == "cancel":
        return RedirectResponse(f"{back}&{urlencode({'outcome': 'cancelled'})}", 303)
    booking = partner.complete(session_id, Offer(**session.offer), with_fee=action == "complete")
    await partner.send_webhook(booking)
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Done</title>{STYLE}
<h1>{escape(booking.provider or "")} · confirmed <span class=tag>SANDBOX</span></h1>
<div class=box>Trip / booking id <b>{escape(booking.partner_ref)}</b><br>Final price <b>{booking.price:,.2f} {escape(booking.currency or "")}</b><br>
Aether fee: {f"{booking.commission:,.2f} {escape(booking.currency or '')} ({booking.fee_rate:.0%}, pending)" if booking.commission is not None else "not reported yet"}</div>
<p class=muted>The postback has reached Aether. You can close this tab.</p><a href="{escape(back)}"><button>Back to Aether</button></a>"""


@router.get("/{partner_id}/photos/{name}.svg")
async def sandbox_photo(partner_id: str, name: str):
    """Invented hotel 'photo' for sandbox listings: a drawn scene, plainly labeled, never a real property."""
    _mock(partner_id)
    h = int(hashlib.sha256(name.encode()).hexdigest()[:8], 16)
    hue, kind = h % 360, ["Facade", "Lobby", "Room", "Bathroom", "Breakfast room", "Terrace"][int(name.rsplit("-", 1)[-1]) % 6]
    win = "".join(f'<rect x="{60 + (i % 6) * 90}" y="{70 + (i // 6) * 80}" width="50" height="46" fill="hsl({hue},40%,{55 + (h >> i) % 20}%)"/>'
                  for i in range(18)) if kind == "Facade" else ""
    bed = ('<rect x="160" y="230" width="320" height="90" fill="hsl(0,0%,92%)"/><rect x="160" y="200" width="320" height="40" '
           f'fill="hsl({hue},30%,40%)"/>') if kind == "Room" else ""
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl({hue},45%,30%)"/><stop offset="1" stop-color="hsl({(hue + 40) % 360},35%,12%)"/></linearGradient></defs>
<rect width="640" height="400" fill="url(#g)"/>{win}{bed}
<rect x="0" y="0" width="640" height="44" fill="rgba(0,0,0,.55)"/>
<text x="20" y="29" fill="#fff" font-family="monospace" font-size="20">{escape(kind)} · SANDBOX PHOTO</text></svg>"""
    return Response(svg, media_type="image/svg+xml", headers={"cache-control": "public, max-age=86400"})


@router.get("/{partner_id}/tickets/{ref}", response_class=HTMLResponse)
async def ticket_page(partner_id: str, ref: str, format: str = "pdf"):
    """Stands in for the seller's PDF ticket or Wallet pass (a real seller returns a .pdf / signed .pkpass)."""
    partner = _mock(partner_id)
    b = partner.get(ref)
    if not b or not b.ticket:
        raise HTTPException(404, "Ticket not found (sandbox data resets on restart)")
    t, legs = b.ticket, (b.rail.legs if b.rail else [])
    rows = "".join(f"<tr><td>{escape(leg.number)}</td><td>{escape(leg.origin)} {escape(leg.depart[11:])}</td>"
                   f"<td>{escape(leg.destination)} {escape(leg.arrive[11:])}</td></tr>" for leg in legs)
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Ticket {escape(t.reference or "")}</title>{STYLE}
<h1>{"Wallet pass" if format == "wallet" else "Ticket"} <span class=tag>SANDBOX</span></h1>
<div class=box>Reference <b>{escape(t.reference or "")}</b> · coach <b>{escape(t.coach or "")}</b> · seat <b>{escape(t.seat or "")}</b><br>
<table>{rows}</table><span class=muted>{escape(b.rail.travel_class if b.rail else "")} · {escape(b.cancellation_rules or "")}</span></div>
<p class=muted>A real seller sends a PDF and a signed Apple Wallet pass here.</p>"""


def _delivery(o: Offer) -> str:
    """Art: the gallery asks how the work goes home (carry only when it packs it for hand carry)."""
    if not o.art:
        return ""
    carry = ""
    if o.art.carry_ok:
        carry = "<label><input type=radio name=delivery value=carry> Carry it home (packed for hand carry)</label><br>"
    quote = ""
    if o.art.ship_price:
        quote = f" (+{o.art.ship_price:,.0f} {escape(o.currency or '')}, about {o.art.ship_days} days)"
    ship = f"<label><input type=radio name=delivery value=ship checked> Ship insured to my home{quote}</label>"
    return f"<div class=box>{carry}{ship}</div>"


@router.get("/{partner_id}/documents/{ref}", response_class=HTMLResponse)
async def art_documents(partner_id: str, ref: str, doc: str = "invoice"):
    """Stands in for the gallery's invoice and certificate of authenticity (real ones are PDFs from the gallery)."""
    partner = _mock(partner_id)
    b = partner.get(ref)
    if not b or not b.art:
        raise HTTPException(404, "Document not found (sandbox data resets on restart)")
    a = b.art
    body = (f"Invoice <b>{escape(ref)}</b><br>{escape(a.artist)}, <i>{escape(a.title)}</i>, {a.year or ''}<br>{escape(a.medium)}"
            f"<br>Total {b.price:,.2f} {escape(b.currency or '')}" if doc == "invoice" else
            f"Certificate of authenticity<br>{escape(a.artist)}, <i>{escape(a.title)}</i>, {a.year or ''}<br>{escape(a.medium)}"
            f"{', edition ' + escape(a.edition) if a.edition else ', unique work'}<br>{a.width_cm:g} × {a.height_cm:g} cm (packed)<br>Issued by {escape(a.gallery)}")
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>{escape(doc.title())}</title>{STYLE}
<h1>{escape(doc.title())} <span class=tag>SANDBOX</span></h1><div class=box>{body}</div>
<p class=muted>A real gallery issues a signed PDF here; keep it with the work for customs.</p>"""
