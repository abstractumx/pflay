from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "dev"
    database_url: str = "sqlite+aiosqlite:///./aether.db"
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


@lru_cache
def get_settings() -> Settings:
    return Settings()
