"""Sample currency rates: fixed figures for development, labelled as such, never market rates.

No paid FX provider is connected (ADR 0018). A real provider implements `RatesProvider` (`integrations/fx.py`) and
replaces this one in `registry.rates_provider()`; tests never reach the network.
"""

from app.integrations.fx import RatesProvider, RateTable

# Units per euro. Rounded sample figures, not quotes.
SAMPLE_PER_EUR: dict[str, float] = {
    "EUR": 1.0, "USD": 1.08, "GBP": 0.85, "CHF": 0.95, "JPY": 162.0, "CAD": 1.47, "AUD": 1.65, "NZD": 1.8,
    "SEK": 11.4, "NOK": 11.6, "DKK": 7.46, "PLN": 4.3, "CZK": 25.2, "HUF": 395.0, "RON": 4.97, "ISK": 150.0,
    "TRY": 37.0, "AED": 3.97, "CNY": 7.8, "HKD": 8.4, "SGD": 1.45, "THB": 38.5, "KRW": 1480.0, "INR": 90.0,
    "MXN": 19.5, "BRL": 5.9, "ZAR": 20.0,
}
AS_OF = "2026-11-01"


class SampleRates(RatesProvider):
    id = "sample_rates"
    name = "Sample rates"
    mock = True

    async def euro_table(self) -> RateTable:
        return RateTable(base="EUR", as_of=AS_OF, rates=dict(SAMPLE_PER_EUR), provider=self.info,
                         note="Sample rates for development, not market rates")


SAMPLE_RATES = SampleRates()
