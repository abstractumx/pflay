import os
import tempfile

_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False).name
os.environ.update(ENV="dev", DATABASE_URL=f"sqlite+aiosqlite:///{_db}", RECONCILE_ENABLED="false",
                  DUFFEL_TOKEN="", TICKETMASTER_KEY="", ADMIN_TOKEN="test-admin", MOCK_WEBHOOK_SECRET="test-secret",
                  WEB_ORIGIN="http://web.test", API_BASE_URL="http://api.test", GEOCODER_ENABLED="false",
                  UBER_SERVER_TOKEN="", LYFT_CLIENT_ID="", LIVE_STATUS_ENABLED="false",
                  LIVE_STATUS_MIN_REFRESH_S="0")

import httpx  # noqa: E402
import pytest  # noqa: E402

from app.core.cache import cache  # noqa: E402
from app.db.session import Base, create_all, engine  # noqa: E402
from app.integrations.mock import affiliate  # noqa: E402
from app.integrations.mock import partner as mock  # noqa: E402
from app.integrations.mock.status import SANDBOX_STATUS  # noqa: E402
from app.main import app  # noqa: E402

USER = {"X-Dev-User": "alice"}
ADMIN = {"X-Admin-Token": "test-admin"}


@pytest.fixture
async def client(monkeypatch):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await create_all()
    cache._mem.clear()  # live status and search results are process-wide
    SANDBOX_STATUS.clear()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://api.test") as c:
        sent: list[bytes] = []

        async def deliver(partner_id, body, headers):  # sandbox webhooks go straight to the app
            sent.append(body)
            await c.post(f"/v1/webhooks/{partner_id}", content=body, headers=headers)

        async def deliver_postback(partner_id, params):  # affiliate postbacks too
            sent.append(params)
            await c.get(f"/v1/postbacks/{partner_id}", params=params)

        monkeypatch.setattr(mock, "deliver", deliver)
        monkeypatch.setattr(affiliate, "deliver_postback", deliver_postback)
        c.sent = sent  # type: ignore[attr-defined]
        yield c
