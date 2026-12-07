# PFLAY

Military-precision travel command platform: search and book every leg of a trip, then run it from a live Command Center that tracks cost, delays, incidents and impact.

Product definition: https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4

## Repo map

| Path | What |
| --- | --- |
| `apps/web/` | Next.js web app, the current focus: every screen, including the Business sector |
| `apps/ios/` | Native SwiftUI client (iOS first; Watch, Mac, visionOS, CarPlay later) |
| `apps/host-web/` | Property-side web inbox for the Stay Channel |
| `src/backend/` | Python / FastAPI API, workers and ML (Postgres + Redis) |
| `shared/api-contracts/` | OpenAPI spec shared by all clients |
| `infra/`, `.github/workflows/` | Docker for local Postgres and Redis; CI (`ci.yml`) |
| `agents/`, `.claude/` | AI agent team (engineering and business agents, skills, knowledge); see [agents/README.md](agents/README.md) |
| `PMO/` | Project management: delivery pipeline and a status update per implementation ([PMO/README.md](PMO/README.md)) |
| `docs/` | Whitepaper: developer track, investor track, ADRs ([docs/README.md](docs/README.md)) |

Want to collaborate? See [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

Data licences: the train station directory (`src/backend/app/data/stations.json.gz`) is a derivative of Trainline EU stations, published under the ODbL 1.0 with attribution; Amtrak timetable data follows Amtrak's terms. See [src/backend/app/data/NOTICE.md](src/backend/app/data/NOTICE.md).

Status: web and iOS clients run on sample data; the backend runs search and booking against labelled sandbox partners (Duffel, Ticketmaster, Uber and Lyft adapters ready for keys), used by the web app's Explore, Bookings and Admin screens, and the trip domains (followed segments, live status on a labelled sandbox feed, incident and cost helpers) that no client calls yet. Details: [docs/developers/status-and-roadmap.md](docs/developers/status-and-roadmap.md).
