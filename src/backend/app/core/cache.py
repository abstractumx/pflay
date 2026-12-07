"""Short-lived JSON cache: Redis when REDIS_URL is set, process memory otherwise."""

import json
import time
from typing import Any

from app.core.config import get_settings


class Cache:
    def __init__(self) -> None:
        self._mem: dict[str, tuple[float, str]] = {}
        self._redis = None
        url = get_settings().redis_url
        if url:
            from redis.asyncio import Redis

            self._redis = Redis.from_url(url)

    async def get(self, key: str) -> Any | None:
        if self._redis is not None:
            raw = await self._redis.get(key)
            return json.loads(raw) if raw else None
        hit = self._mem.get(key)
        if not hit or hit[0] < time.monotonic():
            self._mem.pop(key, None)
            return None
        return json.loads(hit[1])

    async def set(self, key: str, value: Any, ttl_s: int) -> None:
        raw = json.dumps(value)
        if self._redis is not None:
            await self._redis.set(key, raw, ex=ttl_s)
        else:
            self._mem[key] = (time.monotonic() + ttl_s, raw)


cache = Cache()
