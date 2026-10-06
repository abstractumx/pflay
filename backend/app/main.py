import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api
from app.core.config import get_settings
from app.db.session import create_all
from app.domains.sandbox.router import router as sandbox
from app.workers.reconcile import run_forever


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = get_settings()
    if s.env == "dev":
        await create_all()
    task = asyncio.create_task(run_forever()) if s.reconcile_enabled else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="Aether API", version="0.1.0", lifespan=lifespan,
              description="Search and booking across travel partners. Payment always happens at the partner.")
app.add_middleware(CORSMiddleware, allow_origins=[get_settings().web_origin], allow_methods=["*"],
                   allow_headers=["*"])
app.include_router(api)
app.include_router(sandbox)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    return {"ok": True}
