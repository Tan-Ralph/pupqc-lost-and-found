import io
import os
import json
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from PIL import Image
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from database import db
from ai_engine import extract_image_embedding, rank_candidate_matches, USE_DEEP_VISION

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI(title="PUPQC Lost & Found System API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


def save_sanitized_image(upload: UploadFile) -> tuple[str, bytes]:
    """Strips EXIF metadata (GPS/camera serials per RA 10173) and saves to local storage."""
    raw_bytes = upload.file.read()
    img = Image.open(io.BytesIO(raw_bytes))
    clean_img = Image.new(img.mode, img.size)
    clean_img.putdata(list(img.getdata()))

    ext = os.path.splitext(upload.filename or "photo.jpg")[1] or ".jpg"
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    clean_img.save(filepath)

    buf = io.BytesIO()
    clean_img.save(buf, format="JPEG")
    return f"/uploads/{filename}", buf.getvalue()


def add_business_days(start_dt: datetime, days: int = 5) -> datetime:
    current = start_dt
    added = 0
    while added < days:
        current += timedelta(days=1)
        if current.weekday() < 5:
            added += 1
    return current


@app.get("/api/v1/health")
def health():
    return {
        "status": "ok",
        "database_mode": "In-Memory Placeholder (MSSQL SP-Ready)",
        "ai_vision_backend": "MobileNetV3-Small (PyTorch)" if USE_DEEP_VISION else "RGB Histogram Fallback",
    }


@app.get("/api/v1/locations")
def get_locations():
    return db.sp_get_storage_locations()


@app.get("/api/v1/items")
def list_items(category: Optional[str] = None, search: Optional[str] = None, role: str = "PUBLIC"):
    return db.sp_get_catalog_items(role=role, category=category, search=search)


@app.post("/api/v1/items")
def create_found_item(
    category: str = Form(...),
    description: str = Form(...),
    date_found: str = Form(...),
    area_found: str = Form(...),
    location_id: str = Form(...),
    sensitive_details: str = Form(""),
    photo: Optional[UploadFile] = File(None),
):
    image_url = None
    embedding_json = None

    if photo and photo.filename:
        image_url, clean_bytes = save_sanitized_image(photo)
        embedding_json = json.dumps(extract_image_embedding(clean_bytes))

    result = db.sp_insert_found_item(
        logged_by="user-staff-001",
        location_id=location_id,
        category=category,
        description=description,
        date_found=date_found,
        area_found=area_found,
        sensitive_details=sensitive_details,
        image_url=image_url,
        image_embedding=embedding_json,
    )
    return {**result, "ai_indexed": embedding_json is not None}


@app.post("/api/v1/ai/match")
def ai_visual_match(
    description: str = Form(""),
    category: str = Form(""),
    photo: Optional[UploadFile] = File(None),
):
    query_embedding = None
    if photo and photo.filename:
        _, clean_bytes = save_sanitized_image(photo)
        query_embedding = extract_image_embedding(clean_bytes)

    candidates = db.sp_get_items_for_ai_matching()
    matches = rank_candidate_matches(description, category, query_embedding, candidates)
    return {"matches": matches, "used_visual_ai": query_embedding is not None}


@app.post("/api/v1/items/{item_id}/claims")
def submit_claim(
    item_id: str,
    claimant_name: str = Form(...),
    institutional_id: str = Form(...),
    proof_type: str = Form(...),
    proof_detail: str = Form(...),
    confidence_score: float = Form(0.0),
    proof_file: Optional[UploadFile] = File(None),
):
    file_url = None
    if proof_file and proof_file.filename:
        file_url, _ = save_sanitized_image(proof_file)

    result = db.sp_submit_claim_with_proof(
        item_id=item_id,
        claimant_name=claimant_name,
        institutional_id=institutional_id,
        proof_type=proof_type,
        proof_detail=proof_detail,
        confidence_score=confidence_score,
        proof_file_url=file_url,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Item not found")
    return result


@app.get("/api/v1/claims")
def get_all_claims():
    return db.sp_get_all_claims()


@app.post("/api/v1/claims/{claim_id}/decision")
def decide_claim(claim_id: str, decision: str = Form(...), remarks: str = Form("")):
    if decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")

    expires_at_iso = add_business_days(datetime.now(timezone.utc), 5).isoformat()
    result = db.sp_decide_claim(
        claim_id=claim_id,
        decision=decision,
        remarks=remarks,
        staff_id="user-staff-001",
        expires_at_iso=expires_at_iso,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Claim not found")
    return result


@app.post("/api/v1/passes/{qr_token}/release")
def validate_and_release(qr_token: str):
    ok, msg_or_token, released_at = db.sp_validate_and_release_pass(
        qr_token=qr_token, staff_id="user-staff-001"
    )
    if not ok:
        status_code = 404 if "Invalid" in msg_or_token else 400
        raise HTTPException(status_code=status_code, detail=msg_or_token)
    return {"status": "RETURNED", "qr_token": msg_or_token, "released_at": released_at}


@app.get("/api/v1/audit-logs")
def get_audit_logs():
    return db.sp_get_audit_logs()