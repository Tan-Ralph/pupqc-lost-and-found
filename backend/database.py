import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional


class DatabasePlaceholder:
    """
    IN-MEMORY DATABASE PLACEHOLDER (MSSQL Stored Procedure Ready)
    ------------------------------------------------------------------
    Each method below mirrors an exact Microsoft SQL Server Stored Procedure.
    When your backend team finishes the MSSQL schema & stored procs, replace
    the method bodies below with `pyodbc` calls (e.g., `EXEC usp_...`).
    """

    def __init__(self):
        now = datetime.now(timezone.utc).isoformat()
        self.student_id = "user-student-001"
        self.staff_id = "user-staff-001"

        # Table: USERS
        self.users = [
            {
                "user_id": self.student_id,
                "institutional_id": "2023-00412-QC-0",
                "full_name": "Juan Dela Cruz",
                "email": "juan.delacruz@iskolarngbayan.pup.edu.ph",
                "role": "PUBLIC",
                "created_at": now,
            },
            {
                "user_id": self.staff_id,
                "institutional_id": "EMP-SEC-019",
                "full_name": "Sgt. Roberto Reyes",
                "email": "r.reyes@pup.edu.ph",
                "role": "STAFF",
                "created_at": now,
            },
        ]

        # Table: STORAGE_LOCATIONS
        self.storage_locations = [
            {
                "location_id": "loc-guard-01",
                "location_name": "Main Gate Security Office",
                "shelf_code": "CABINET-A1",
                "security_level": "HIGH",
            },
            {
                "location_id": "loc-osa-02",
                "location_name": "Student Affairs & Services Vault",
                "shelf_code": "LOCKER-B4",
                "security_level": "RESTRICTED",
            },
        ]

        # Table: ITEMS
        self.items = [
            {
                "item_id": str(uuid.uuid4()),
                "logged_by": self.staff_id,
                "location_id": "loc-guard-01",
                "category": "Electronics",
                "description": "Black Samsung Galaxy smartphone with cracked tempered glass and clear silicone case",
                "date_found": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
                "area_found": "Academic Building 2nd Floor Hallway",
                "status": "LISTED",
                "sensitive_details": "Lock screen wallpaper shows a golden retriever dog; IMEI ends in 8842",
                "image_url": None,
                "image_embedding": None,
                "created_at": now,
            },
            {
                "item_id": str(uuid.uuid4()),
                "logged_by": self.staff_id,
                "location_id": "loc-osa-02",
                "category": "Wallet / Cards",
                "description": "Dark brown bi-fold leather wallet",
                "date_found": (datetime.now(timezone.utc) - timedelta(days=2)).isoformat(),
                "area_found": "PUPQC Canteen / Covered Court",
                "status": "LISTED",
                "sensitive_details": "Contains PHP 340 cash, Beep card, and PUP student ID for Maria Santos",
                "image_url": None,
                "image_embedding": None,
                "created_at": now,
            },
            {
                "item_id": str(uuid.uuid4()),
                "logged_by": self.staff_id,
                "location_id": "loc-guard-01",
                "category": "Keys",
                "description": "Keychain with 3 silver keys and a red lanyard",
                "date_found": now,
                "area_found": "Main Library Entrance",
                "status": "LISTED",
                "sensitive_details": "Lanyard has 'BSIT 3-1' printed inside; includes a small Yamaha motorcycle key",
                "image_url": None,
                "image_embedding": None,
                "created_at": now,
            },
        ]

        # Tables: CLAIMS, PROOF_SUBMISSIONS, RELEASE_PASSES, AUDIT_LOG
        self.claims = []
        self.proof_submissions = []
        self.release_passes = []
        self.audit_log = []

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_GetStorageLocations
    # ------------------------------------------------------------------
    def sp_get_storage_locations(self) -> list[dict]:
        return list(self.storage_locations)

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_GetCatalogItems @Role, @Category, @Search
    # ------------------------------------------------------------------
    def sp_get_catalog_items(
        self, role: str = "PUBLIC", category: Optional[str] = None, search: Optional[str] = None
    ) -> list[dict]:
        loc_map = {loc["location_id"]: loc for loc in self.storage_locations}
        results = []

        for item in reversed(self.items):
            if role == "PUBLIC" and item["status"] not in ("LISTED", "CLAIM_PENDING"):
                continue
            if category and category != "ALL" and item["category"] != category:
                continue
            if search:
                q = search.lower()
                if q not in item["description"].lower() and q not in item["area_found"].lower():
                    continue

            loc = loc_map.get(item["location_id"], {})
            record = dict(item)
            record["location_name"] = loc.get("location_name", "")
            record["shelf_code"] = loc.get("shelf_code", "")
            record.pop("image_embedding", None)

            if role == "PUBLIC":
                # Enforce Business Rule 3.6 masking in the SP / DAL layer
                record.pop("sensitive_details", None)
                record.pop("shelf_code", None)

            results.append(record)
        return results

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_GetItemsForAiMatching
    # ------------------------------------------------------------------
    def sp_get_items_for_ai_matching(self) -> list[dict]:
        loc_map = {loc["location_id"]: loc for loc in self.storage_locations}
        candidates = []
        for item in self.items:
            if item["status"] in ("LISTED", "CLAIM_PENDING"):
                record = dict(item)
                record["location_name"] = loc_map.get(item["location_id"], {}).get("location_name", "")
                candidates.append(record)
        return candidates

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_InsertFoundItem ...
    # ------------------------------------------------------------------
    def sp_insert_found_item(
        self,
        logged_by: str,
        location_id: str,
        category: str,
        description: str,
        date_found: str,
        area_found: str,
        sensitive_details: str,
        image_url: Optional[str],
        image_embedding: Optional[str],
    ) -> dict:
        item_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        new_item = {
            "item_id": item_id,
            "logged_by": logged_by,
            "location_id": location_id,
            "category": category,
            "description": description,
            "date_found": date_found,
            "area_found": area_found,
            "status": "LISTED",
            "sensitive_details": sensitive_details,
            "image_url": image_url,
            "image_embedding": image_embedding,
            "created_at": now,
        }
        self.items.append(new_item)
        self.sp_insert_audit_log(logged_by, "Item", item_id, "ITEM_LOGGED_AND_LISTED", f"Category: {category}")
        return {"item_id": item_id, "status": "LISTED"}

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_SubmitClaimWithProof ...
    # ------------------------------------------------------------------
    def sp_submit_claim_with_proof(
        self,
        item_id: str,
        claimant_name: str,
        institutional_id: str,
        proof_type: str,
        proof_detail: str,
        confidence_score: float,
        proof_file_url: Optional[str],
    ) -> Optional[dict]:
        item = next((i for i in self.items if i["item_id"] == item_id), None)
        if not item:
            return None

        now = datetime.now(timezone.utc).isoformat()

        # Upsert claimant user
        user = next((u for u in self.users if u["institutional_id"] == institutional_id), None)
        if not user:
            user = {
                "user_id": str(uuid.uuid4()),
                "institutional_id": institutional_id,
                "full_name": claimant_name,
                "email": f"{institutional_id}@pup.edu.ph",
                "role": "PUBLIC",
                "created_at": now,
            }
            self.users.append(user)

        claim_id = str(uuid.uuid4())
        self.claims.append(
            {
                "claim_id": claim_id,
                "item_id": item_id,
                "claimant_id": user["user_id"],
                "decided_by": None,
                "claim_status": "CLAIM_PENDING",
                "confidence_score": confidence_score,
                "decision_remarks": None,
                "submitted_at": now,
                "decided_at": None,
            }
        )

        self.proof_submissions.append(
            {
                "proof_id": str(uuid.uuid4()),
                "claim_id": claim_id,
                "proof_type": proof_type,
                "proof_detail": proof_detail,
                "file_url": proof_file_url,
                "submitted_at": now,
            }
        )

        item["status"] = "CLAIM_PENDING"
        self.sp_insert_audit_log(user["user_id"], "Claim", claim_id, "CLAIM_SUBMITTED", f"Item: {item_id}")
        return {"claim_id": claim_id, "claim_status": "CLAIM_PENDING"}

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_GetAllClaimsDetailed
    # ------------------------------------------------------------------
    def sp_get_all_claims(self) -> list[dict]:
        user_map = {u["user_id"]: u for u in self.users}
        item_map = {i["item_id"]: i for i in self.items}
        proof_map = {p["claim_id"]: p for p in self.proof_submissions}
        pass_map = {rp["claim_id"]: rp for rp in self.release_passes}

        results = []
        for c in reversed(self.claims):
            u = user_map.get(c["claimant_id"], {})
            i = item_map.get(c["item_id"], {})
            p = proof_map.get(c["claim_id"], {})
            rp = pass_map.get(c["claim_id"], {})

            results.append(
                {
                    **c,
                    "claimant_name": u.get("full_name", ""),
                    "institutional_id": u.get("institutional_id", ""),
                    "category": i.get("category", ""),
                    "item_description": i.get("description", ""),
                    "staff_secret_notes": i.get("sensitive_details", ""),
                    "item_image_url": i.get("image_url"),
                    "item_status": i.get("status", ""),
                    "proof_type": p.get("proof_type", ""),
                    "proof_detail": p.get("proof_detail", ""),
                    "proof_file_url": p.get("file_url"),
                    "pass_id": rp.get("pass_id"),
                    "qr_token": rp.get("qr_token"),
                    "pass_status": rp.get("pass_status"),
                    "expires_at": rp.get("expires_at"),
                }
            )
        return results

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_DecideClaimAndIssuePass @ClaimID, @Decision, @Remarks, @StaffID
    # ------------------------------------------------------------------
    def sp_decide_claim(
        self, claim_id: str, decision: str, remarks: str, staff_id: str, expires_at_iso: str
    ) -> Optional[dict]:
        claim = next((c for c in self.claims if c["claim_id"] == claim_id), None)
        if not claim:
            return None

        item = next((i for i in self.items if i["item_id"] == claim["item_id"]), None)
        now = datetime.now(timezone.utc).isoformat()

        claim["decided_by"] = staff_id
        claim["decision_remarks"] = remarks
        claim["decided_at"] = now

        if decision == "APPROVED":
            claim["claim_status"] = "VERIFIED"
            pass_id = str(uuid.uuid4())
            qr_token = f"PUPQC-PASS-{uuid.uuid4().hex[:10].upper()}"
            self.release_passes.append(
                {
                    "pass_id": pass_id,
                    "claim_id": claim_id,
                    "released_by": None,
                    "qr_token": qr_token,
                    "pass_status": "PASS_ISSUED",
                    "issued_at": now,
                    "expires_at": expires_at_iso,
                    "released_at": None,
                }
            )
            if item:
                item["status"] = "PASS_ISSUED"
            self.sp_insert_audit_log(staff_id, "ReleasePass", pass_id, "CLAIM_APPROVED_PASS_ISSUED", qr_token)
        else:
            claim["claim_status"] = "REJECTED"
            if item:
                item["status"] = "LISTED"
            self.sp_insert_audit_log(staff_id, "Claim", claim_id, "CLAIM_REJECTED", remarks)

        return {"claim_id": claim_id, "decision": decision}

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_ValidateAndReleasePass @QrToken, @StaffID
    # ------------------------------------------------------------------
    def sp_validate_and_release_pass(self, qr_token: str, staff_id: str) -> tuple[bool, str, Optional[str]]:
        token_clean = qr_token.strip().upper()
        rp = next((r for r in self.release_passes if r["qr_token"] == token_clean), None)
        if not rp:
            return False, "Invalid QR Release Pass token", None
        if rp["pass_status"] == "USED":
            return False, "Release Pass has already been redeemed", None

        claim = next((c for c in self.claims if c["claim_id"] == rp["claim_id"]), None)
        item = next((i for i in self.items if claim and i["item_id"] == claim["item_id"]), None)

        now_dt = datetime.now(timezone.utc)
        if now_dt > datetime.fromisoformat(rp["expires_at"]):
            rp["pass_status"] = "EXPIRED"
            if item:
                item["status"] = "LISTED"
            return False, "Release Pass expired (exceeded 5 business days)", None

        now = now_dt.isoformat()
        rp["pass_status"] = "USED"
        rp["released_by"] = staff_id
        rp["released_at"] = now
        if item:
            item["status"] = "RETURNED"
            self.sp_insert_audit_log(staff_id, "Item", item["item_id"], "ITEM_RETURNED_VIA_QR_PASS", token_clean)

        return True, token_clean, now

    # ------------------------------------------------------------------
    # Maps to MSSQL SP: EXEC usp_InsertAuditLog ... & usp_GetAuditLogs
    # ------------------------------------------------------------------
    def sp_insert_audit_log(
        self, actor_id: str, entity_type: str, entity_id: str, action: str, detail: str = ""
    ):
        self.audit_log.append(
            {
                "log_id": str(uuid.uuid4()),
                "actor_id": actor_id,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "action": action,
                "change_detail": detail,
                "logged_at": datetime.now(timezone.utc).isoformat(),
            }
        )

    def sp_get_audit_logs(self) -> list[dict]:
        return list(reversed(self.audit_log[-50:]))


# Singleton placeholder instance used by main.py
db = DatabasePlaceholder()