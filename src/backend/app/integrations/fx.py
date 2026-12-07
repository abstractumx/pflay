"""The contract every currency rates provider implements.

Rates are reference data: a table of units per euro. The client can convert on the device with `GET /v1/costs/rates`
(the amounts never leave it) or send amounts to `POST /v1/costs/convert`, which converts them and keeps nothing
(ADR 0018). Until a rates provider is connected, labelled sample rates answer (`provider.mock = true`).
"""

from abc import ABC, abstractmethod

from pydantic import BaseModel

from app.integrations.base import PartnerInfo


class RateTable(BaseModel):
    base: str  # ISO 4217
    as_of: str  # YYYY-MM-DD the rates refer to
    rates: dict[str, float]  # units of each currency per 1 `base`
    provider: PartnerInfo  # mock = sample rates, never market rates
    note: str | None = None


class RatesProvider(ABC):
    id: str
    name: str
    mock: bool = False

    @property
    def info(self) -> PartnerInfo:
        return PartnerInfo(id=self.id, name=self.name, mock=self.mock)

    @abstractmethod
    async def euro_table(self) -> RateTable:
        """Units of each currency per euro."""
