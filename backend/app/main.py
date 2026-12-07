from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, engine
from app.models import user, patient, image, screening
from app.routes import auth, patients, dashboard, images, screenings, admin

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=settings.app_subtitle,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(patients.router)
app.include_router(dashboard.router)
app.include_router(images.router)
app.include_router(screenings.router)
app.include_router(admin.router)


@app.get("/", tags=["Root"])
def read_root():
    return {
        "brand": settings.app_name,
        "subtitle": settings.app_subtitle,
        "docs_url": "/docs",
    }


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }