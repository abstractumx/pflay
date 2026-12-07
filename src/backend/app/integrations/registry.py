"""Which partners answer each category. A real partner replaces the sandbox once its key is set."""

from app.core.config import get_settings
from app.integrations.base import CarMode, Mode, Partner
from app.integrations.duffel.partner import DuffelPartner
from app.integrations.fx import RatesProvider
from app.integrations.hotels import HotelPartner
from app.integrations.mock.fx import SAMPLE_RATES
from app.integrations.mock.status import SANDBOX_STATUS
from app.integrations.status import StatusProvider
from app.integrations.mock.affiliate import RENTALS, RIDES
from app.integrations.mock.hotels import HOTEL_SANDBOXES
from app.integrations.mock.partner import SANDBOX
from app.integrations.mock.rail import RAIL
from app.integrations.mock.art import ART
from app.integrations.rail.amtrak import AmtrakTimetable
from app.integrations.rides.lyft import LyftRides
from app.integrations.rides.uber import UberRides
from app.integrations.ticketmaster.partner import TicketmasterPartner


def _rides() -> list[Partner]:
    s = get_settings()
    real: list[Partner] = []
    if s.uber_server_token:
        real.append(UberRides(s.uber_server_token, s.uber_client_id, s.uber_postback_token))
    if s.lyft_client_id and s.lyft_client_secret:
        real.append(LyftRides(s.lyft_client_id, s.lyft_client_secret, s.lyft_postback_token))
    return real or [RIDES]


def partners_for(mode: Mode, car_mode: CarMode | None = None) -> list[Partner]:
    s = get_settings()
    if mode == "art":
        return [ART]  # galleries at the destination (sandbox until art partners are signed)
    if mode == "trains":
        # Each answers only for its own stations: Amtrak timetable for us-amtrak:*, the rail sandbox for eu:*.
        return [RAIL, AMTRAK]
    if mode == "cars":
        # Rentals: no self-serve rental API yet (CarTrawler, SIXT partner API… need a signed agreement).
        return _rides() if car_mode == "ride" else [RENTALS] if car_mode == "rent" else []
    if mode == "hotels":
        return list(hotel_partners())
    if mode == "flights" and s.duffel_token:
        return [DuffelPartner(s.duffel_token, s.duffel_webhook_secret)]
    if mode == "events" and s.ticketmaster_key:
        return [TicketmasterPartner(s.ticketmaster_key)]
    return [SANDBOX[mode]]


def hotel_partners() -> list[HotelPartner]:
    """Every connected hotel partner (booking sites, chains, bed banks). Real adapters join here once their
    keys are set; with none connected, the three sandboxes answer (labeled Sandbox)."""
    return list(HOTEL_SANDBOXES)


def status_provider() -> StatusProvider:
    """Live flight and rail status. A real feed (AE-013, needs the owner's account and key) replaces the labelled
    sandbox here once its key is set. Trains booked through Explore read the seller's feed instead
    (`domains/live_status/feeds.py`)."""
    return SANDBOX_STATUS


def rates_provider() -> RatesProvider:
    """Currency rates. Labelled sample rates until a rates provider is connected."""
    return SAMPLE_RATES


AMTRAK = AmtrakTimetable()


def partner_by_id(partner_id: str) -> Partner | None:
    """Any partner a booking can come from, sandboxes included (older bookings keep working)."""
    known = [p for mode in SANDBOX for p in partners_for(mode)] + _rides() + list(SANDBOX.values()) + [RIDES, RENTALS, RAIL, AMTRAK, ART] + hotel_partners()  # type: ignore[arg-type]
    return next((p for p in known if p.id == partner_id), None)
