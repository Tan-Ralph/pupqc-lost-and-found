import pyodbc
from typing import Optional

CONN_STR = (
    "DRIVER={ODBC Driver 18 for SQL Server};"
    "SERVER=localhost,1433;"
    "DATABASE=PUPQC_LostAndFound;"
    "UID=sa;"
    "PWD=PupqcPassword123!;"
    "TrustServerCertificate=yes;"
)


class MSSQLDatabase:
    def __init__(self):
        self.student_id = "user-student-001"
        self.staff_id = "user-staff-001"

    def _connect(self):
        return pyodbc.connect(CONN_STR)

    def _rows_to_dicts(self, cursor) -> list[dict]:
        columns = [col[0] for col in cursor.description]
        results = []
        for row in cursor.fetchall():
            d = dict(zip(columns, row))
            for k, v in d.items():
                if hasattr(v, "isoformat"):
                    d[k] = v.isoformat()
            results.append(d)
        return results

    def sp_register_student(
        self, institutional_id: str, full_name: str, date_of_birth: str, password_hash: str
    ) -> dict:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC usp_RegisterStudent @InstitutionalID=?, @FullName=?, @DateOfBirth=?, @PasswordHash=?",
                (institutional_id, full_name, date_of_birth, password_hash),
            )
            rows = self._rows_to_dicts(cur)
            conn.commit()
            return rows[0]

    def sp_login_student(
        self, institutional_id: str, date_of_birth: str, password_hash: str
    ) -> Optional[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC usp_LoginStudent @InstitutionalID=?, @DateOfBirth=?, @PasswordHash=?",
                (institutional_id, date_of_birth, password_hash),
            )
            rows = self._rows_to_dicts(cur)
            return rows[0] if rows else None

    def sp_get_storage_locations(self) -> list[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute("EXEC usp_GetStorageLocations")
            return self._rows_to_dicts(cur)

    def sp_get_catalog_items(
        self, role: str = "PUBLIC", category: Optional[str] = None, search: Optional[str] = None
    ) -> list[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC usp_GetCatalogItems @Role=?, @Category=?, @Search=?",
                (role, category, search),
            )
            return self._rows_to_dicts(cur)

    def sp_get_items_for_ai_matching(self) -> list[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute("EXEC usp_GetItemsForAiMatching")
            return self._rows_to_dicts(cur)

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
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                EXEC usp_InsertFoundItem
                    @LoggedBy=?, @LocationID=?, @Category=?, @Description=?,
                    @DateFound=?, @AreaFound=?, @SensitiveDetails=?,
                    @ImageURL=?, @ImageEmbedding=?
                """,
                (
                    logged_by, location_id, category, description,
                    date_found, area_found, sensitive_details,
                    image_url, image_embedding,
                ),
            )
            rows = self._rows_to_dicts(cur)
            conn.commit()
            return rows[0]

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
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                EXEC usp_SubmitClaimWithProof
                    @ItemID=?, @ClaimantName=?, @InstitutionalID=?,
                    @ProofType=?, @ProofDetail=?, @ConfidenceScore=?, @ProofFileURL=?
                """,
                (
                    item_id, claimant_name, institutional_id,
                    proof_type, proof_detail, confidence_score, proof_file_url,
                ),
            )
            rows = self._rows_to_dicts(cur)
            conn.commit()
            if not rows or rows[0]["claim_id"] is None:
                return None
            return rows[0]

    def sp_get_all_claims(self) -> list[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute("EXEC usp_GetAllClaimsDetailed")
            return self._rows_to_dicts(cur)

    def sp_decide_claim(
        self, claim_id: str, decision: str, remarks: str, staff_id: str, expires_at_iso: str
    ) -> Optional[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                EXEC usp_DecideClaimAndIssuePass
                    @ClaimID=?, @Decision=?, @Remarks=?, @StaffID=?, @ExpiresAt=?
                """,
                (claim_id, decision, remarks, staff_id, expires_at_iso),
            )
            rows = self._rows_to_dicts(cur)
            conn.commit()
            if not rows or rows[0]["claim_id"] is None:
                return None
            return rows[0]

    def sp_validate_and_release_pass(self, qr_token: str, staff_id: str) -> tuple[bool, str, Optional[str]]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC usp_ValidateAndReleasePass @QrToken=?, @StaffID=?",
                (qr_token, staff_id),
            )
            rows = self._rows_to_dicts(cur)
            conn.commit()
            r = rows[0]
            return bool(r["ok"]), r["message"], r["released_at"]

    def sp_insert_audit_log(
        self, actor_id: str, entity_type: str, entity_id: str, action: str, detail: str = ""
    ):
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC usp_InsertAuditLog @ActorID=?, @EntityType=?, @EntityID=?, @Action=?, @Detail=?",
                (actor_id, entity_type, entity_id, action, detail),
            )
            conn.commit()

    def sp_get_audit_logs(self) -> list[dict]:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute("EXEC usp_GetAuditLogs")
            return self._rows_to_dicts(cur)


# Singleton instance used by main.py
db = MSSQLDatabase()