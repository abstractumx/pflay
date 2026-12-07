# incidents

Stateless incident helpers ([ADR 0018](../../../../docs/adr/0018-trip-domains-under-icloud-residency.md)). The server never stores an incident: the client decides and writes the incident node to iCloud (spec §5.7).

- `POST /v1/incidents/classify` (`classify.py`): status events → candidates. `incident` for a cancellation, a diversion, a flight delay of 3 h or more or a train delay of 60 min or more; `client_decides` for gate and platform changes and shorter delays, naming the web rule that settles them (`gateChangeQualifies`, `railChangeQualifies`, `flightGapAlert`: they need the traveller's buffer, a missed bag or money spent); `status` otherwise.
- `POST /v1/incidents/eu261` (`eu261.py`): entitlement estimate under Regulation (EC) No 261/2004 from facts sent for one request: scope by country and carrier, distance band (great circle from positions, or the distance given), arrival delay, cancellation notice, rerouting, extraordinary circumstances; compensation, the 50 % reduction and the care, refund and rerouting rights. Always labelled an estimate, not legal advice; UK flights (UK261) are not estimated.
