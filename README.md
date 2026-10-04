# Aether

Military-precision travel command platform: search and book every leg of a trip, then run it from a live Command Center that tracks cost, delays, incidents and impact.

Product definition: https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4

## Repo map

| Path | What |
| --- | --- |
| `apps/ios/` | Native SwiftUI client (iOS first; Watch, Mac, visionOS, CarPlay later) |
| `apps/host-web/` | Property-side web inbox for the Stay Channel |
| `backend/` | Python / FastAPI API, workers and ML (Postgres + Redis) |
| `shared/api-contracts/` | OpenAPI spec shared by all clients |
| `infra/` | Docker and CI |
| `docs/` | Whitepaper: developer track, investor track, ADRs ([docs/README.md](docs/README.md)) |

Want to collaborate? See [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

Status: web and iOS clients run on sample data; backend not started. Details: [docs/developers/status-and-roadmap.md](docs/developers/status-and-roadmap.md).
