from __future__ import annotations

import logging
import tempfile
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import Body, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from src.aircraft_maintenance.engineering_analytics import AircraftEngineeringAnalytics
from src.aircraft_maintenance.gemini_maintenance_analyzer import (
    AircraftMaintenanceAnalyzer,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
MANUAL_PDF_PATH = BASE_DIR / "data" / "AeroTech_ATX200_Maintenance_Manual.pdf"

app = FastAPI(title="AI Aircraft Maintenance API", version="1.0.0")

# Allows the React/Vite frontend (port 3000) to call this backend (port 8000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict[str, str]:
    return {"status": "ok", "message": "Aircraft Maintenance API is running"}


@app.get("/health")
@app.get("/testing/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/analytics")
@app.post("/aircraft/analytics")
async def aircraft_analytics(
    file: UploadFile | None = File(default=None),
    excel_file: UploadFile | None = File(default=None),
    aircraft_id: str | None = Form(default=None),
    history_window: int = Form(default=10),
) -> dict[str, Any]:
    upload = file or excel_file
    if upload is None:
        raise HTTPException(
            status_code=422, detail="Please upload an .xlsx file under 'file' or 'excel_file'."
        )
    if not upload.filename or not upload.filename.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=400, detail="Please upload a valid .xlsx Excel file."
        )

    temp_path: Path | None = None
    try:
        contents = await upload.read()
        with tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx") as tmp:
            tmp.write(contents)
            temp_path = Path(tmp.name)

        analytics = AircraftEngineeringAnalytics(temp_path)
        analytics.load_dataset()

        selected_id = aircraft_id.strip() if aircraft_id and aircraft_id.strip() else None
        if not selected_id:
            aircraft_ids = analytics.list_aircraft()
            if not aircraft_ids:
                raise HTTPException(
                    status_code=400, detail="No aircraft records found in the Excel file."
                )
            selected_id = aircraft_ids[0]

        summary = analytics.generate_summary(
            selected_id, history_window=history_window
        )
        return summary.to_dict() if hasattr(summary, "to_dict") else summary
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Analytics generation failed")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


@app.post("/prediction")
@app.post("/aircraft/prediction")
@app.post("/aircraft/maintenance-prediction")
def maintenance_prediction(
    engineering_analytics: dict[str, Any] = Body(...),
) -> dict[str, Any]:
    try:
        analyzer = AircraftMaintenanceAnalyzer(manual_pdf_path=MANUAL_PDF_PATH)
        return analyzer.analyze(engineering_analytics)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Maintenance prediction failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)