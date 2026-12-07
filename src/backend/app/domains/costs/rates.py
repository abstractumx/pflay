"""Currency conversion behind a rates provider (sample rates until one is connected, ADR 0018).

Two ways in: `GET /v1/costs/rates` hands the client the table so it converts on the device and the amounts never
leave it (preferred), and `POST /v1/costs/convert` converts amounts sent for one request and keeps nothing.
"""

from decimal import ROUND_HALF_EVEN, Decimal

from fastapi import HTTPException
from pydantic import BaseModel, Field

from app.integrations.base import PartnerInfo
from app.integrations.fx import RateTable
from app.integrations.registry import rates_provider

ZERO_DECIMALS = {"JPY", "KRW", "ISK"}
CODE = r"^[A-Za-z]{3}$"


class Money(BaseModel):
    amount: float = Field(ge=-1e9, le=1e9)
    currency: str = Field(pattern=CODE)


class ConvertIn(BaseModel):
    to: str = Field(pattern=CODE)
    items: list[Money] = Field(min_length=1, max_length=500)


class Converted(BaseModel):
    amount: float
    currency: str
    rate: float  # units of `to` per unit of `currency`
    converted: float


class ConvertOut(BaseModel):
    to: str
    items: list[Converted]
    total: float
    as_of: str
    provider: PartnerInfo  # mock = sample rates, never market rates
    note: str | None


def _round(value: float, currency: str) -> float:
    q = Decimal(1) if currency in ZERO_DECIMALS else Decimal("0.01")
    return float(Decimal(str(value)).quantize(q, rounding=ROUND_HALF_EVEN))


async def table(base: str) -> RateTable:
    t = await rates_provider().euro_table()
    base = base.upper()
    if base not in t.rates:
        raise HTTPException(422, f"No rate for {base}")
    return t.model_copy(update={"base": base, "rates": {c: round(r / t.rates[base], 6) for c, r in t.rates.items()}})


async def convert(body: ConvertIn) -> ConvertOut:
    t = await rates_provider().euro_table()
    to = body.to.upper()
    missing = sorted({m.currency.upper() for m in body.items} - set(t.rates) | ({to} - set(t.rates)))
    if missing:
        raise HTTPException(422, f"No rate for {', '.join(missing)}")
    items = []
    for m in body.items:
        cur = m.currency.upper()
        rate = t.rates[to] / t.rates[cur]
        items.append(Converted(amount=m.amount, currency=cur, rate=round(rate, 6), converted=_round(m.amount * rate, to)))
    return ConvertOut(to=to, items=items, total=_round(sum(i.converted for i in items), to), as_of=t.as_of,
                      provider=t.provider, note=t.note)
