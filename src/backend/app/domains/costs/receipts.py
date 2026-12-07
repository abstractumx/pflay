"""Receipt parsing: the receipt is read in memory, its fields come back, and nothing is kept (ADR 0018).

Accepted: text/plain (an e-mail receipt, or the text the device recognised in a photo with Live Text / Vision),
text/html (e-mail receipts) and application/pdf (its text layer, first pages only). Photos are not read here: there
is no OCR on the server, and the photo stays on the device. Nothing from a receipt is written to disk, the database
or the logs; errors carry no receipt text. The fields are guesses for the traveller to confirm before the client
writes the expense node to iCloud.
"""

import io
import logging
import re
import unicodedata
from datetime import date
from html.parser import HTMLParser
from typing import Literal

from pydantic import BaseModel

CostCategory = Literal["Flight", "Hotel", "Food", "Transport", "Unexpected", "Activities", "Services", "Trains", "Art"]
ACCEPTED = {"text/plain": "text", "text/html": "html", "application/pdf": "pdf"}
MAX_PDF_PAGES = 5
MAX_CHARS = 200_000

logging.getLogger("pypdf").setLevel(logging.CRITICAL + 1)  # its warnings never reach the logs alongside a receipt

ISO_CODES = {"EUR", "USD", "GBP", "CHF", "JPY", "CAD", "AUD", "NZD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON",
             "ISK", "TRY", "AED", "CNY", "HKD", "SGD", "THB", "KRW", "INR", "MXN", "BRL", "ZAR"}
SYMBOLS = [("US$", "USD"), ("CA$", "CAD"), ("C$", "CAD"), ("A$", "AUD"), ("NZ$", "NZD"), ("HK$", "HKD"), ("S$", "SGD"),
           ("R$", "BRL"), ("€", "EUR"), ("£", "GBP"), ("¥", "JPY"), ("₹", "INR"), ("₩", "KRW"), ("₺", "TRY"), ("฿", "THB"),
           ("zł", "PLN"), ("Kč", "CZK"), ("Fr.", "CHF"), ("$", "USD")]

STRONG = r"\b(grand total|total due|amount due|balance due|total to pay|totale complessivo|totale da pagare|total ttc|" \
         r"montant ttc|net a payer|gesamtbetrag|endbetrag|zu zahlen|importe total|total a pagar)\b"
PLAIN = r"\b(total|totale|gesamt|summe|montant|importe|totaal)\b"
WEAK = r"\b(amount|to pay|paid|charged|pagato|bezahlt|paye)\b"
INCLUDED = r"\b(incl\.?|including|inclusa|inclusi|included|incluse|inkl\.?|incluido)\s*(vat|tax|taxes|iva|tva|mwst)\b|" \
           r"\b(vat|tax|taxes|iva|tva|mwst)\s*(incl\.?|included|inclusa|inclusi|incluse|incluido)\b"
EXCLUDE = r"\b(sub ?total|subtotale|zwischensumme|sous[- ]total|tax|taxes|vat|iva|tva|mwst|ust|tip|mancia|change|" \
          r"resto|rendu|discount|sconto|rabatt|items?|articoli|pezzi|qty)\b"
MERCHANT_SKIP = r"\b(receipt|ricevuta|scontrino|documento commerciale|invoice|fattura|facture|rechnung|quittung|beleg|" \
                r"factura|recu|welcome|benvenuti|bienvenue|willkommen|thanks|thank you|grazie|merci|danke|gracias|hi|" \
                r"hello|dear|gentile|ciao|tel|phone|telefono|www|http|vat|p ?iva|partita|siret|ust-?id|date|data|datum|" \
                r"fecha|order|ordine|table|tavolo|cashier|cassa|server)\b"
MONTHS = {"juin": 6, "juil": 7, "jan": 1, "gen": 1, "ene": 1, "feb": 2, "fev": 2, "mar": 3, "mrz": 3, "apr": 4,
          "avr": 4, "abr": 4, "may": 5, "mag": 5, "mai": 5, "jun": 6, "giu": 6, "jul": 7, "lug": 7, "aug": 8,
          "ago": 8, "aou": 8, "sep": 9, "set": 9, "oct": 10, "ott": 10, "okt": 10, "nov": 11, "dec": 12, "dic": 12,
          "dez": 12}
CATEGORIES: list[tuple[CostCategory, list[str]]] = [
    ("Trains", ["trenitalia", "italo", "sncf", "ouigo", "deutsche bahn", "sbb", "obb", "renfe", "eurostar", "amtrak",
                "trainline", "railway", "rail", "train", "treno", "biglietto treno"]),
    ("Flight", ["airline", "airlines", "airways", "boarding pass", "baggage fee", "excess baggage", "seat selection",
                "ryanair", "easyjet", "lufthansa", "air france", "klm", "ita airways", "flight"]),
    ("Hotel", ["hotel", "albergo", "hostel", "folio", "check-in", "check in", "check-out", "room", "night", "nights",
               "city tax", "tassa di soggiorno", "taxe de sejour", "b&b"]),
    ("Transport", ["taxi", "uber", "lyft", "bolt", "free now", "cab", "metro", "subway", "bus", "tram", "parking",
                   "parcheggio", "fuel", "petrol", "gasoline", "benzina", "diesel", "toll", "autostrade", "car rental",
                   "rent a car", "ferry", "transfer"]),
    ("Food", ["restaurant", "ristorante", "trattoria", "osteria", "pizzeria", "cafe", "caffe", "coffee", "bar", "bistro",
              "brasserie", "bakery", "panetteria", "coperto", "pizza", "espresso", "cappuccino", "burger", "sushi",
              "breakfast", "lunch", "dinner", "menu", "wine", "vino"]),
    ("Services", ["laundry", "lavanderia", "dry clean", "dry cleaning", "pressing", "sim card", "esim", "wifi", "wi-fi",
                  "barber", "hairdresser", "luggage storage", "deposito bagagli", "porter"]),
    ("Activities", ["museum", "museo", "musee", "tour", "cinema", "theatre", "theater", "concert", "exhibition",
                    "mostra", "admission", "entrance", "ingresso", "tickets"]),
    ("Art", ["gallery", "galleria", "artwork", "lithograph", "certificate of authenticity"]),
]


class ReceiptError(Exception):
    """A receipt that cannot be read; the message never quotes the receipt."""


class ReceiptFields(BaseModel):
    merchant: str | None
    date: str | None  # YYYY-MM-DD
    total: float | None
    currency: str | None  # ISO 4217
    category: CostCategory | None  # a guess from the receipt's words
    category_hint: str | None  # the word that suggested it
    source: Literal["text", "html", "pdf"]
    warnings: list[str]
    stored: Literal[False] = False  # nothing kept: not on disk, in the database or in the logs


class _HtmlText(HTMLParser):
    BLOCK = {"br", "p", "div", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6", "table", "section", "header", "footer"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self._skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")
        elif tag == "td":
            self.parts.append("  ")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head"):
            self._skip = max(0, self._skip - 1)
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def text_of(data: bytes, kind: str, charset: str | None = None) -> str:
    if kind == "pdf":
        from pypdf import PdfReader

        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise ReceiptError("This PDF is password-protected")
            text = "\n".join((page.extract_text() or "") for page in reader.pages[:MAX_PDF_PAGES])
        except ReceiptError:
            raise
        except Exception:
            raise ReceiptError("This PDF could not be read") from None
        if not text.strip():
            raise ReceiptError("This PDF has no text layer (a scan): recognise it on the device and send the text")
        return text[:MAX_CHARS]
    try:
        raw = data.decode(charset or "utf-8", errors="replace")
    except LookupError:
        raw = data.decode("utf-8", errors="replace")
    if kind == "html":
        p = _HtmlText()
        p.feed(raw[:MAX_CHARS * 5])
        raw = "".join(p.parts)
    return raw[:MAX_CHARS]


def _norm(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()


def _amount(tok: str) -> tuple[float, bool] | None:
    """'1.234,56' / '1,234.56' / '12,50' / '1200' → (value, has decimals)."""
    t = tok.replace("'", "")
    if "," in t and "." in t:
        dec = "," if t.rfind(",") > t.rfind(".") else "."
        t = t.replace("." if dec == "," else ",", "").replace(dec, ".")
        return (float(t), True) if re.fullmatch(r"\d+\.\d{1,2}", t) else None
    for sep in (",", "."):
        if sep in t:
            parts = t.split(sep)
            if len(parts) == 2 and len(parts[1]) in (1, 2):
                return float(f"{parts[0]}.{parts[1]}"), True
            if all(len(p) == 3 for p in parts[1:]) and parts[0]:
                return float("".join(parts)), False
            return None
    return float(t), False


DATE_ISO = re.compile(r"\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b")
DATE_NUM = re.compile(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b")
DATE_DMY = re.compile(r"\b(\d{1,2})\.?\s+([a-z]{3,9})\.?,?\s+(\d{4})\b")
DATE_MDY = re.compile(r"\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b")
TIME = re.compile(r"\b\d{1,2}:\d{2}(:\d{2})?\b")
PERCENT = re.compile(r"\d+(?:[.,]\d+)?\s*%")
NUMBER = re.compile(r"(?<![\d.,'])\d+(?:[.,']\d+)*(?![\d])")


def _month(word: str) -> int | None:
    return MONTHS.get(word[:4]) or MONTHS.get(word[:3])


def _date(text: str, currency: str | None, warnings: list[str]) -> str | None:
    found: list[tuple[int, date, str | None]] = []

    def keep(pos: int, y: int, m: int, d: int, note: str | None = None) -> None:
        y = y + 2000 if y < 100 else y
        try:
            day = date(y, m, d)
        except ValueError:
            return
        if 2000 <= y <= 2100:
            found.append((pos, day, note))

    for m in DATE_ISO.finditer(text):
        keep(m.start(), int(m[1]), int(m[2]), int(m[3]))
    for m in DATE_NUM.finditer(text):
        a, b, y = int(m[1]), int(m[2]), int(m[3])
        if a > 12 or a == b:
            keep(m.start(), y, b, a)
        elif b > 12:
            keep(m.start(), y, a, b)
        elif currency == "USD":
            keep(m.start(), y, a, b, "Day and month could be swapped: read as month first (US style)")
        else:
            keep(m.start(), y, b, a, "Day and month could be swapped: read as day first")
    for m in DATE_DMY.finditer(text):
        if month := _month(m[2]):
            keep(m.start(), int(m[3]), month, int(m[1]))
    for m in DATE_MDY.finditer(text):
        if month := _month(m[1]):
            keep(m.start(), int(m[3]), month, int(m[2]))
    if not found:
        return None
    _, day, note = min(found, key=lambda f: f[0])
    if note:
        warnings.append(note)
    return day.isoformat()


def _currency_of(line: str) -> str | None:
    codes = [c for c in re.findall(r"\b[A-Z]{3}\b", line) if c in ISO_CODES]
    if codes:
        return codes[0]
    for sym, code in SYMBOLS:
        if sym in line:
            return code
    return None


def _currency(lines: list[str], total_line: str | None, warnings: list[str]) -> str | None:
    cur = _currency_of(total_line) if total_line else None
    if not cur:
        counts: dict[str, int] = {}
        for line in lines:
            if c := _currency_of(line):
                counts[c] = counts.get(c, 0) + 1
        cur = max(counts, key=lambda c: counts[c]) if counts else None
    text = "\n".join(lines)
    if cur == "USD" and "USD" not in text and "US$" not in text:
        warnings.append("$ read as US dollars")
    if not cur:
        warnings.append("No currency found: use the trip's currency")
    return cur


def _total(lines: list[str], warnings: list[str]) -> tuple[float | None, str | None]:
    best: tuple[int, float, str] | None = None  # (priority, amount, line)
    loose: list[tuple[float, str]] = []
    for i, line in enumerate(lines):
        clean = TIME.sub(" ", PERCENT.sub(" ", DATE_NUM.sub(" ", DATE_ISO.sub(" ", line))))
        clean = re.sub(r"(?<=\d)[  ](?=\d{3})", "", clean)
        amounts = [a for a in (_amount(t) for t in NUMBER.findall(clean)) if a]
        loose += [(v, line) for v, dec in amounts if dec]
        n = re.sub(INCLUDED, " ", _norm(line))
        prio = 3 if re.search(STRONG, n) else 2 if re.search(PLAIN, n) else 1 if re.search(WEAK, n) else 0
        if not prio or re.search(EXCLUDE, n):
            continue
        if not amounts and i + 1 < len(lines):  # "TOTAL" with the amount on the next line
            nxt = TIME.sub(" ", lines[i + 1])
            amounts = [a for a in (_amount(t) for t in NUMBER.findall(nxt)) if a]
        for value, dec in amounts:
            if dec or _currency_of(line):
                cand = (prio, abs(value), line)
                if best is None or cand[:2] > best[:2]:
                    best = cand
    if best:
        return best[1], best[2]
    if loose:
        warnings.append("No total line found: took the largest amount")
        value, line = max(loose, key=lambda v: v[0])
        return abs(value), line
    warnings.append("No total found")
    return None, None


def _merchant(lines: list[str]) -> str | None:
    for line in lines[:8]:
        letters = sum(c.isalpha() for c in line)
        if letters < 3 or letters < len(line) * 0.4 or "@" in line or re.search(r"\d{5,}", line):
            continue
        if re.search(MERCHANT_SKIP, _norm(line)):
            continue
        return line.strip(" *-=#:|")[:80] or None
    return None


def _category(text: str) -> tuple[CostCategory | None, str | None]:
    n = _norm(text)
    best: tuple[int, CostCategory, str] | None = None
    for cat, words in CATEGORIES:
        hits = [w for w in words if re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", n)]
        if hits and (best is None or len(hits) > best[0]):
            best = (len(hits), cat, hits[0])
    return (best[1], best[2]) if best else (None, None)


def parse(data: bytes, content_type: str, charset: str | None = None) -> ReceiptFields:
    kind = ACCEPTED[content_type]
    text = text_of(data, kind, charset)
    lines = [ln for ln in (re.sub(r"[ \t]+", " ", raw).strip() for raw in text.splitlines()) if ln][:2000]
    if not lines:
        raise ReceiptError("The receipt is empty")
    warnings: list[str] = []
    total, total_line = _total(lines, warnings)
    currency = _currency(lines, total_line, warnings)
    day = _date(_norm("\n".join(lines)), currency, warnings)
    if not day:
        warnings.append("No date found")
    category, hint = _category("\n".join(lines))
    return ReceiptFields(merchant=_merchant(lines), date=day, total=total, currency=currency, category=category,
                         category_hint=hint, source=kind, warnings=warnings)
