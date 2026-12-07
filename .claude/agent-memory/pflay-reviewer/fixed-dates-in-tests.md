---
name: fixed-dates-in-tests
description: Backend tests hard-code calendar dates a few months out; routes that refuse ended segments or past searches will turn CI red on that date
metadata:
  type: project
---

Backend tests that follow segments or search trains use literal dates (for example 2027-03-10). `POST
/v1/trips/segments` returns 422 once arrival plus the grace hours has passed, so these tests have a fixed expiry date.

**Why:** found on AE-009 review (written 2026-11, expires 2027-03-11). The backend memory says "use dates well in the
future", but in practice the dates were about three months out.

**How to apply:** in any new or changed backend test, flag literal dates closer than a couple of years. Suggest
building them from `datetime.now(UTC) + timedelta(days=...)` and moving the clock with monkeypatching.
