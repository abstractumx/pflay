"""Deep links that open the ride provider with pickup and drop-off filled in.

Universal links: they open the app on a phone and the provider's web flow elsewhere.
Neither Uber nor Lyft deep links accept a scheduled time; the pickup time is shown on our
side and the user confirms "now" or schedules inside the provider's app.
"""

from urllib.parse import urlencode

from app.core.geocode import Place


def uber_link(pickup: Place | str, dropoff: Place | str, client_id: str | None = None, product_id: str | None = None,
              subid: str | None = None) -> str:
    q: dict[str, str] = {"action": "setPickup"}
    if client_id:
        q["client_id"] = client_id
    for key, p in (("pickup", pickup), ("dropoff", dropoff)):
        if isinstance(p, Place):
            q |= {f"{key}[latitude]": f"{p.lat:.6f}", f"{key}[longitude]": f"{p.lon:.6f}", f"{key}[formatted_address]": p.address}
        else:
            q[f"{key}[formatted_address]"] = p
    if product_id:
        q["product_id"] = product_id
    if subid:
        q["partner_ref"] = subid  # our checkout session; echoed back as the affiliate subid
    return "https://m.uber.com/ul/?" + urlencode(q)


def lyft_link(pickup: Place | None, dropoff: Place | None, ride_type: str = "lyft", client_id: str | None = None,
              subid: str | None = None) -> str:
    q: dict[str, str] = {"id": ride_type}
    for key, p in (("pickup", pickup), ("destination", dropoff)):
        if p:
            q |= {f"{key}[latitude]": f"{p.lat:.6f}", f"{key}[longitude]": f"{p.lon:.6f}"}
    if client_id:
        q["partner"] = client_id
    if subid:
        q["partner_ref"] = subid
    return "https://lyft.com/ride?" + urlencode(q)


def service_level(name: str) -> str:
    """Provider product name → the comparison's three levels."""
    n = name.lower()
    if "xl" in n or "xxl" in n or "van" in n:
        return "XL"
    if any(w in n for w in ("black", "lux", "premier", "comfort", "suv", "select", "premium")):
        return "Premium"
    return "Standard"
