from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "dev"
    database_url: str = "sqlite+aiosqlite:///./pflay.db"
    redis_url: str | None = None
    api_base_url: str = "http://localhost:8000"
    web_origin: str = "http://localhost:3000"
    admin_token: str = "dev-admin"

    # Partners: an empty key means the category falls back to its sandbox partner.
    duffel_token: str | None = None
    duffel_webhook_secret: str | None = None
    ticketmaster_key: str | None = None
    mock_webhook_secret: str = "dev-mock-secret"

    # Ride-hailing. Price APIs need partner access; deep links and affiliate postbacks do not.
    uber_server_token: str | None = None  # Uber price/time estimates API
    uber_client_id: str | None = None  # attribution on Uber deep links
    uber_postback_token: str | None = None  # shared token on Uber's affiliate postbacks
    lyft_client_id: str | None = None
    lyft_client_secret: str | None = None
    lyft_postback_token: str | None = None

    # Geocoding for ride pickups and drop-offs (OpenStreetMap Nominatim; respect its 1 request/s policy).
    geocoder_enabled: bool = True
    geocoder_url: str = "https://nominatim.openstreetmap.org/search"

    # Hosted copies of partner photos that may not be hotlinked (served at /v1/hotels/photos/{id}).
    media_dir: str = "./media"

    partner_timeout_s: float = 8.0
    search_cache_s: int = 120  # identical searches within this window reuse partner results
    offer_ttl_s: int = 1800  # how long an offer stays bookable after search
    reconcile_enabled: bool = True
    reconcile_interval_s: int = 60
    reconcile_after_s: int = 120  # a checkout this old with no booking is checked against the partner
    refresh_interval_s: int = 1800  # status refresh for partners without webhooks

    # Live status (ADR 0018): segments the user follows hold identifiers only and end after the segment.
    live_status_enabled: bool = True  # polling in the live status loop; ended segments are deleted either way
    live_status_interval_s: int = 60
    live_status_min_refresh_s: int = 15  # a feed is not asked again within this window (reads and refreshes)
    live_delay_step_min: int = 5  # a delay that moves by less than this is not a new event
    live_events_keep: int = 50  # recent events kept per feed
    live_cache_ttl_s: int = 172800  # status and events of a feed stay in the cache this long after the last poll
    segment_grace_h: int = 12  # a followed segment is deleted this long after its scheduled arrival
    max_segments_per_user: int = 200

    # Costs (ADR 0018): receipts are parsed in memory and dropped; never stored or logged.
    receipt_max_bytes: int = 5_000_000


@lru_cache
def get_settings() -> Settings:
    return Settings()
