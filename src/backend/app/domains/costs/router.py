from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.core.auth import current_user
from app.core.config import get_settings
from app.domains.costs import rates
from app.domains.costs.receipts import ACCEPTED, ReceiptError, ReceiptFields, parse
from app.integrations.fx import RateTable

router = APIRouter(tags=["costs"])

RECEIPT_BODY = {"requestBody": {"required": True, "description": "The receipt itself as the request body (not multipart)",
                                "content": {"text/plain": {"schema": {"type": "string"}},
                                            "text/html": {"schema": {"type": "string"}},
                                            "application/pdf": {"schema": {"type": "string", "format": "binary"}}}}}


async def _body(request: Request, limit: int) -> bytes:
    """The whole body in memory, capped. Read as a stream, never spooled to a temporary file."""
    if int(request.headers.get("content-length") or 0) > limit:
        raise HTTPException(413, f"Receipts up to {limit // 1_000_000} MB")
    buf = bytearray()
    async for chunk in request.stream():
        buf += chunk
        if len(buf) > limit:
            raise HTTPException(413, f"Receipts up to {limit // 1_000_000} MB")
    return bytes(buf)


@router.post("/costs/receipts/parse", response_model=ReceiptFields, openapi_extra=RECEIPT_BODY)
async def parse_receipt(request: Request, _: str = Depends(current_user)):
    """Merchant, date, total, currency and a category guess from one receipt. Read in memory and dropped: nothing is
    written to disk, the database or the logs. Photos are recognised on the device and sent as text/plain."""
    ctype, _sep, params = request.headers.get("content-type", "").partition(";")
    ctype = ctype.strip().lower()
    if ctype.startswith("image/"):
        raise HTTPException(415, "Photos are read on the device (Live Text / Vision): send the recognised text as text/plain")
    if ctype not in ACCEPTED:
        raise HTTPException(415, "Send the receipt as text/plain, text/html or application/pdf")
    charset = next((p.split("=", 1)[1].strip().strip('"') for p in params.split(";") if p.strip().lower().startswith("charset=")), None)
    data = await _body(request, get_settings().receipt_max_bytes)
    try:
        return parse(data, ctype, charset)
    except ReceiptError as e:
        raise HTTPException(422, str(e)) from None
    except Exception:
        raise HTTPException(422, "This receipt could not be read") from None  # no traceback: it could quote the receipt


@router.get("/costs/rates", response_model=RateTable)
async def currency_rates(base: str = Query("EUR", pattern=r"^[A-Za-z]{3}$"), _: str = Depends(current_user)):
    """Rates per unit of `base`, to convert on the device (amounts never leave it). Sample rates are labelled mock."""
    return await rates.table(base)


@router.post("/costs/convert", response_model=rates.ConvertOut)
async def convert(body: rates.ConvertIn, _: str = Depends(current_user)):
    """Convert amounts for one request; nothing is kept. Prefer /v1/costs/rates and converting on the device."""
    return await rates.convert(body)
