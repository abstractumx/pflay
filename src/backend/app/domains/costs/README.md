# costs

Request-scoped cost helpers ([ADR 0018](../../../../docs/adr/0018-trip-domains-under-icloud-residency.md)). Expenses, budgets and variance are timeline nodes in the user's iCloud; nothing here is stored.

- `POST /v1/costs/receipts/parse` (`receipts.py`): the receipt is the request body (`text/plain`, `text/html` or `application/pdf`, up to `RECEIPT_MAX_BYTES`), read as a stream into memory, parsed and dropped. Never written to disk, the database or the logs; errors never quote it. Returns merchant, date, total, currency and a category guess (the web's cost categories) with warnings, for the traveller to confirm. Photos get 415: the device recognises the text (Live Text, Vision) and sends it as text/plain; a PDF without a text layer is refused the same way.
- `GET /v1/costs/rates?base=` and `POST /v1/costs/convert` (`rates.py`): rates behind `RatesProvider` (`app/integrations/fx.py`); labelled sample rates (`integrations/mock/fx.py`, `provider.mock = true`) until a provider is connected. Prefer the rates table and converting on the device, so amounts never leave it.
