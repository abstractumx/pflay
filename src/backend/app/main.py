import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api
from app.core.config import get_settings
from app.db.session import create_all
from app.domains.sandbox.router import router as sandbox
from app.workers import reconcile
from app.workers import live_status


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = get_settings()
    if s.env == "dev":
        await create_all()
    # The live status loop always runs: it deletes ended segments (ADR 0018); LIVE_STATUS_ENABLED turns off its polling.
    loops = ((reconcile.run_forever, s.reconcile_enabled), (live_status.run_forever, True))
    tasks = [asyncio.create_task(loop()) for loop, on in loops if on]
    yield
    for task in tasks:
        task.cancel()


app = FastAPI(title="PFLAY API", version="0.1.0", lifespan=lifespan,
              description="Search and booking across travel partners, live status of followed segments, incident and "
                          "cost helpers. Payment always happens at the partner; the trip record stays in the user's iCloud.")
app.add_middleware(CORSMiddleware, allow_origins=[get_settings().web_origin], allow_methods=["*"],
                   allow_headers=["*"])
app.include_router(api)
app.include_router(sandbox)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    return {"ok": True}
