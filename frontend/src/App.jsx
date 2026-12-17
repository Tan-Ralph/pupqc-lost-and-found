import React, { useState, useEffect } from "react";
import AuthModal from "./AuthModal.jsx";
import { QRCodeSVG } from "qrcode.react";
import {
  Search,
  Sparkles,
  ShieldCheck,
  PackagePlus,
  CheckCircle2,
  XCircle,
  QrCode,
  FileText,
  Lock,
  Clock,
  Eye,
} from "lucide-react";

const API_BASE = "http://localhost:8000";
const CATEGORIES = [
  "Electronics",
  "Wallet / Cards",
  "Bag",
  "Clothing",
  "Documents / IDs",
  "Keys",
  "Others",
];

const STATUS_BADGES = {
  LOGGED: "bg-slate-100 text-slate-700",
  LISTED: "bg-emerald-100 text-emerald-800",
  CLAIM_PENDING: "bg-amber-100 text-amber-800",
  VERIFIED: "bg-blue-100 text-blue-800",
  PASS_ISSUED: "bg-purple-100 text-purple-800",
  RETURNED: "bg-gray-200 text-gray-700",
};

export default function App() {
  const [role, setRole] = useState("PUBLIC"); // PUBLIC | STAFF
  const [activeTab, setActiveTab] = useState("catalog");
  const [aiStatus, setAiStatus] = useState("");

  const [currentUser, setCurrentUser] = useState(null);

  // Shared Data
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [claims, setClaims] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Catalog Filters
  const [filterCat, setFilterCat] = useState("ALL");
  const [filterText, setFilterText] = useState("");

  // AI Matcher State
  const [aiDesc, setAiDesc] = useState("");
  const [aiCat, setAiCat] = useState("");
  const [aiPhoto, setAiPhoto] = useState(null);
  const [aiResults, setAiResults] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Claim Modal State
  const [claimingItem, setClaimingItem] = useState(null);
  const [claimantName, setClaimantName] = useState("Juan Dela Cruz");
  const [institutionalId, setInstitutionalId] = useState("2023-00412-QC-0");
  const [proofType, setProofType] = useState("Distinct Identifying Details");
  const [proofDetail, setProofDetail] = useState("");
  const [proofFile, setProofFile] = useState(null);

  // Staff Intake Form State
  const [intakeCat, setIntakeCat] = useState("Electronics");
  const [intakeDesc, setIntakeDesc] = useState("");
  const [intakeArea, setIntakeArea] = useState("");
  const [intakeDate, setIntakeDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [intakeLoc, setIntakeLoc] = useState("");
  const [intakeSecret, setIntakeSecret] = useState("");
  const [intakePhoto, setIntakePhoto] = useState(null);

  // QR Scanner / Handover State
  const [qrInput, setQrInput] = useState("");
  const [handoverMsg, setHandoverMsg] = useState(null);

  const fetchAll = async () => {
    try {
      const [healthRes, itemsRes, locRes, claimsRes, auditRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/health`).then((r) => r.json()),
        fetch(
          `${API_BASE}/api/v1/items?role=${role}&category=${encodeURIComponent(
            filterCat
          )}&search=${encodeURIComponent(filterText)}`
        ).then((r) => r.json()),
        fetch(`${API_BASE}/api/v1/locations`).then((r) => r.json()),
        fetch(`${API_BASE}/api/v1/claims`).then((r) => r.json()),
        fetch(`${API_BASE}/api/v1/audit-logs`).then((r) => r.json()),
      ]);
      setAiStatus(healthRes.ai_vision_backend || "Active");
      setItems(itemsRes);
      setLocations(locRes);
      if (locRes.length > 0 && !intakeLoc) setIntakeLoc(locRes[0].location_id);
      setClaims(claimsRes);
      setAuditLogs(auditRes);
    } catch (err) {
      console.error("API connection failed:", err);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [role, filterCat, filterText]);

  const handleRoleSwitch = (newRole) => {
    setRole(newRole);
    setActiveTab(newRole === "PUBLIC" ? "catalog" : "intake");
  };

  // Run AI Visual & Metadata Matching
  const handleRunAiMatch = async (e) => {
    e.preventDefault();
    setAiLoading(true);
    const fd = new FormData();
    fd.append("description", aiDesc);
    fd.append("category", aiCat);
    if (aiPhoto) fd.append("photo", aiPhoto);

    const res = await fetch(`${API_BASE}/api/v1/ai/match`, {
      method: "POST",
      body: fd,
    }).then((r) => r.json());
    setAiResults(res);
    setAiLoading(false);
  };

  // Submit Ownership Claim
  const handleSubmitClaim = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("claimant_name", claimantName);
    fd.append("institutional_id", institutionalId);
    fd.append("proof_type", proofType);
    fd.append("proof_detail", proofDetail);
    fd.append("confidence_score", claimingItem.confidence_score || 0);
    if (proofFile) fd.append("proof_file", proofFile);

    await fetch(`${API_BASE}/api/v1/items/${claimingItem.item_id}/claims`, {
      method: "POST",
      body: fd,
    });
    setClaimingItem(null);
    setProofDetail("");
    setProofFile(null);
    setActiveTab("my-claims");
    fetchAll();
  };

  // Staff Intake Submission
  const handleStaffIntake = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("category", intakeCat);
    fd.append("description", intakeDesc);
    fd.append("date_found", new Date(intakeDate).toISOString());
    fd.append("area_found", intakeArea);
    fd.append("location_id", intakeLoc);
    fd.append("sensitive_details", intakeSecret);
    if (intakePhoto) fd.append("photo", intakePhoto);

    await fetch(`${API_BASE}/api/v1/items`, {
      method: "POST",
      body: fd,
    });
    setIntakeDesc("");
    setIntakeArea("");
    setIntakeSecret("");
    setIntakePhoto(null);
    alert("Item logged, EXIF stripped, AI embedding indexed, and published to catalog!");
    fetchAll();
  };

  // Staff Approve/Reject Claim
  const handleDecision = async (claimId, decision) => {
    const remarks =
      decision === "APPROVED"
        ? "Ownership proof verified against confidential item notes."
        : "Insufficient proof of ownership.";
    const fd = new FormData();
    fd.append("decision", decision);
    fd.append("remarks", remarks);

    await fetch(`${API_BASE}/api/v1/claims/${claimId}/decision`, {
      method: "POST",
      body: fd,
    });
    fetchAll();
  };

  // Staff QR Release Handover
  const handleReleasePass = async (e) => {
    e.preventDefault();
    setHandoverMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/passes/${encodeURIComponent(qrInput)}/release`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setHandoverMsg({ ok: false, text: data.detail });
    } else {
      setHandoverMsg({ ok: true, text: `Pass ${data.qr_token} validated! Item marked RETURNED.` });
      setQrInput("");
      fetchAll();
    }
  };

  // Show full-page Login / Register screen BEFORE entering the portal
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#800000] via-[#5c0000] to-slate-900 flex flex-col items-center justify-center p-4">
        <div className="text-center text-white mb-6 space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">
            PUPQC Smart Lost & Found Portal
          </h1>
          <p className="text-sm text-amber-200">
            AI Visual Verification • Canonical Data Model • Zero-Trust Privacy Guardrails
          </p>
        </div>

        <AuthModal
          onLoginSuccess={(user) => {
            setCurrentUser(user);
            setClaimantName(user.full_name);
            setInstitutionalId(user.institutional_id);
          }}
        />
        <button
          onClick={() => {
            const demoUser = {
              user_id: "user-student-001",
              institutional_id: "2023-00412-QC-0",
              full_name: "Juan Dela Cruz",
              role: "PUBLIC",
            };
            setCurrentUser(demoUser);
            setClaimantName(demoUser.full_name);
            setInstitutionalId(demoUser.institutional_id);
          }}
          className="mt-4 text-xs text-amber-200 hover:text-white underline transition"
        >
          Enter Demo Mode (Skip Login)
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="bg-[#800000] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              PUPQC Smart Lost & Found Portal
            </h1>
            <p className="text-xs text-amber-200">
              AI Visual Verification • Canonical Data Model • Zero-Trust Privacy Guardrails
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Role Switcher for Demo */}
            <div className="flex items-center gap-2 bg-black/25 p-1 rounded-lg">
              <button
                onClick={() => handleRoleSwitch("PUBLIC")}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                  role === "PUBLIC"
                    ? "bg-amber-400 text-slate-900 shadow"
                    : "text-white hover:bg-white/10"
                }`}
              >
                Student / Claimant View
              </button>
              <button
                onClick={() => handleRoleSwitch("STAFF")}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                  role === "STAFF"
                    ? "bg-amber-400 text-slate-900 shadow"
                    : "text-white hover:bg-white/10"
                }`}
              >
                Security Staff / Admin
              </button>
            </div>

            {/* Logged-in User & Logout */}
            <div className="flex items-center gap-2 text-xs bg-white/10 px-3 py-1.5 rounded-lg">
              <span>
                {currentUser.full_name} ({currentUser.institutional_id})
              </span>
              <button
                onClick={() => setCurrentUser(null)}
                className="text-amber-300 hover:underline font-semibold"
              >
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Sub-Navigation */}
        <nav className="bg-[#660000] border-t border-white/10">
          <div className="max-w-6xl mx-auto px-4 flex gap-2 overflow-x-auto py-2 text-sm">
            {role === "PUBLIC" ? (
              <>
                <TabBtn
                  active={activeTab === "catalog"}
                  onClick={() => setActiveTab("catalog")}
                  icon={<Search className="w-4 h-4" />}
                  label="Public Catalog"
                />
                <TabBtn
                  active={activeTab === "ai-match"}
                  onClick={() => setActiveTab("ai-match")}
                  icon={<Sparkles className="w-4 h-4" />}
                  label="AI Visual Match Finder"
                />
                <TabBtn
                  active={activeTab === "my-claims"}
                  onClick={() => setActiveTab("my-claims")}
                  icon={<QrCode className="w-4 h-4" />}
                  label={`My Claims & QR Passes (${claims.length})`}
                />
              </>
            ) : (
              <>
                <TabBtn
                  active={activeTab === "intake"}
                  onClick={() => setActiveTab("intake")}
                  icon={<PackagePlus className="w-4 h-4" />}
                  label="1. Intake & AI Indexing"
                />
                <TabBtn
                  active={activeTab === "verify"}
                  onClick={() => setActiveTab("verify")}
                  icon={<ShieldCheck className="w-4 h-4" />}
                  label={`2. Claim Verification (${
                    claims.filter((c) => c.claim_status === "CLAIM_PENDING").length
                  })`}
                />
                <TabBtn
                  active={activeTab === "release"}
                  onClick={() => setActiveTab("release")}
                  icon={<QrCode className="w-4 h-4" />}
                  label="3. QR Handover Scanner"
                />
                <TabBtn
                  active={activeTab === "audit"}
                  onClick={() => setActiveTab("audit")}
                  icon={<FileText className="w-4 h-4" />}
                  label="Audit Log"
                />
              </>
            )}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        {/* ================= PUBLIC: CATALOG ================= */}
        {role === "PUBLIC" && activeTab === "catalog" && (
          <div className="space-y-6">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-3 flex-1">
                <input
                  type="text"
                  placeholder="Search description or campus area..."
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-64"
                />
                <select
                  value={filterCat}
                  onChange={(e) => setFilterCat(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="ALL">All Categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-3 py-1.5 rounded-full">
                <Lock className="w-3.5 h-3.5 text-emerald-700" />
                Sensitive details masked per RA 10173 & Business Rule 3.6
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              {items.map((item) => (
                <div
                  key={item.item_id}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
                >
                  <div className="h-44 bg-slate-100 flex items-center justify-center overflow-hidden">
                    {item.image_url ? (
                      <img
                        src={`${API_BASE}${item.image_url}`}
                        alt={item.category}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">No photo attached</span>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#800000]">
                          {item.category}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            STATUS_BADGES[item.status] || "bg-slate-100"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-800">{item.description}</p>
                      <p className="text-xs text-slate-500 mt-2">
                        Found at: <span className="font-medium">{item.area_found}</span>
                      </p>
                      <p className="text-xs text-slate-400">
                        Date: {new Date(item.date_found).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={() => setClaimingItem(item)}
                      className="w-full bg-[#800000] hover:bg-[#660000] text-white text-sm font-medium py-2 rounded-lg transition"
                    >
                      Claim This Item
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= PUBLIC: AI VISUAL MATCHER ================= */}
        {role === "PUBLIC" && activeTab === "ai-match" && (
          <div className="grid md:grid-cols-12 gap-6">
            <form
              onSubmit={handleRunAiMatch}
              className="md:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 h-fit"
            >
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  AI Lost-Item Matcher
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Engine: <span className="font-mono text-slate-700">{aiStatus}</span> + TF-IDF Cosine Similarity
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={aiCat}
                  onChange={(e) => setAiCat(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Any Category</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Describe Your Lost Item
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g., Black Samsung phone with cracked screen and clear case..."
                  value={aiDesc}
                  onChange={(e) => setAiDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Upload Reference Photo (Optional — enables 70% Deep Visual Matching)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAiPhoto(e.target.files[0])}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2"
                />
              </div>

              <button
                type="submit"
                disabled={aiLoading}
                className="w-full bg-[#800000] hover:bg-[#660000] text-white font-medium py-2.5 rounded-lg text-sm transition"
              >
                {aiLoading ? "Extracting Embeddings & Scoring..." : "Find AI Matches"}
              </button>
            </form>

            <div className="md:col-span-7 space-y-4">
              <h3 className="font-bold text-slate-800">Ranked Candidate Matches</h3>
              {!aiResults ? (
                <div className="bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-500">
                  Enter a description or upload a photo of your lost item to compute cosine similarity scores against logged inventory.
                </div>
              ) : aiResults.matches.length === 0 ? (
                <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-500">
                  No candidate matches exceeded the 15% confidence threshold.
                </div>
              ) : (
                aiResults.matches.map((m) => (
                  <div
                    key={m.item_id}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex gap-4 items-center"
                  >
                    <div className="w-24 h-24 rounded-lg bg-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                      {m.image_url ? (
                        <img
                          src={`${API_BASE}${m.image_url}`}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">No Photo</span>
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#800000] uppercase">
                          {m.category}
                        </span>
                        <span className="bg-emerald-100 text-emerald-900 text-xs font-bold px-2.5 py-1 rounded-full">
                          {m.confidence_score}% Match
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-800 mt-1">{m.description}</p>
                      <p className="text-xs text-slate-500 mt-0.5">Area: {m.area_found}</p>
                      <div className="flex gap-3 text-[11px] text-slate-400 mt-1.5">
                        <span>Visual Cosine: {m.visual_score}%</span>
                        <span>•</span>
                        <span>Semantic Text: {m.text_score}%</span>
                      </div>
                    </div>
                    <button
                      onClick={() => setClaimingItem(m)}
                      className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-2 rounded-lg shrink-0"
                    >
                      Claim
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================= PUBLIC: MY CLAIMS & QR PASSES ================= */}
        {role === "PUBLIC" && activeTab === "my-claims" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800">Submitted Claims & Digital Release Passes</h2>
            {claims.length === 0 ? (
              <p className="text-sm text-slate-500">No claims submitted yet.</p>
            ) : (
              claims.map((c) => (
                <div
                  key={c.claim_id}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap justify-between items-center gap-6"
                >
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800">{c.item_description}</span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                          STATUS_BADGES[c.claim_status] || "bg-slate-100"
                        }`}
                      >
                        {c.claim_status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Claimant: {c.claimant_name} ({c.institutional_id}) • AI Confidence:{" "}
                      {c.confidence_score}%
                    </p>
                    <p className="text-xs text-slate-600">
                      Submitted Proof ({c.proof_type}): <span className="italic">{c.proof_detail}</span>
                    </p>
                    {c.decision_remarks && (
                      <p className="text-xs text-blue-700 font-medium">
                        Staff Remarks: {c.decision_remarks}
                      </p>
                    )}
                  </div>

                  {c.qr_token && (
                    <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex items-center gap-4">
                      <QRCodeSVG value={c.qr_token} size={84} />
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-purple-900">QR RELEASE PASS</div>
                        <div className="font-mono font-bold text-sm">{c.qr_token}</div>
                        <div className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Expires: {new Date(c.expires_at).toLocaleDateString()} (5 Business Days)
                        </div>
                        <div className="font-semibold text-emerald-700">Status: {c.pass_status}</div>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ================= STAFF: 1. INTAKE & AI INDEXING ================= */}
        {role === "STAFF" && activeTab === "intake" && (
          <div className="max-w-2xl mx-auto bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800 mb-1">
              Surrendered Item Intake & AI Feature Indexing
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Photos automatically undergo EXIF GPS stripping (RA 10173) and MobileNetV3 vector extraction.
            </p>
            <form onSubmit={handleStaffIntake} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category *</label>
                  <select
                    value={intakeCat}
                    onChange={(e) => setIntakeCat(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Date & Time Found *</label>
                  <input
                    type="datetime-local"
                    required
                    value={intakeDate}
                    onChange={(e) => setIntakeDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Public Catalog Description (Visible to Students) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Blue Aquaflask 32oz tumbler with dents at the bottom"
                  value={intakeDesc}
                  onChange={(e) => setIntakeDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Campus Area Found *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Rothlener Building Room 304"
                    value={intakeArea}
                    onChange={(e) => setIntakeArea(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Assigned Storage Vault *</label>
                  <select
                    value={intakeLoc}
                    onChange={(e) => setIntakeLoc(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.location_id} value={l.location_id}>
                        {l.location_name} ({l.shelf_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-800 mb-1">
                  Confidential Verification Notes (Masked from Public Catalog) *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g., Has a 'PUP ComSoc' sticker underneath and serial #AF-9921"
                  value={intakeSecret}
                  onChange={(e) => setIntakeSecret(e.target.value)}
                  className="w-full border border-amber-300 bg-amber-50/40 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Item Photograph</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setIntakePhoto(e.target.files[0])}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#800000] hover:bg-[#660000] text-white font-medium py-2.5 rounded-lg text-sm"
              >
                Log Item & Generate AI Vector Embedding
              </button>
            </form>
          </div>
        )}

        {/* ================= STAFF: 2. CLAIM VERIFICATION ================= */}
        {role === "STAFF" && activeTab === "verify" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800">
              Ownership Verification Queue (Human-in-the-Loop)
            </h2>
            {claims.map((c) => (
              <div
                key={c.claim_id}
                className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                        STATUS_BADGES[c.claim_status] || "bg-slate-100"
                      }`}
                    >
                      {c.claim_status}
                    </span>
                    <h3 className="font-bold text-slate-900 mt-1">{c.item_description}</h3>
                    <p className="text-xs text-slate-500">
                      Claimant: <strong>{c.claimant_name}</strong> ({c.institutional_id}) • AI
                      Confidence Score: <strong>{c.confidence_score}%</strong>
                    </p>
                  </div>

                  {c.claim_status === "CLAIM_PENDING" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleDecision(c.claim_id, "APPROVED")}
                        className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Approve & Issue QR Pass
                      </button>
                      <button
                        onClick={() => handleDecision(c.claim_id, "REJECTED")}
                        className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                {/* Side-by-Side Confidential Notes vs Claimant Proof */}
                <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1 mb-1">
                      <Eye className="w-3.5 h-3.5" /> Staff Confidential Item Notes (Ground Truth)
                    </div>
                    <p className="text-sm text-slate-800">
                      {c.staff_secret_notes || "No confidential notes recorded."}
                    </p>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
                    <div className="text-xs font-bold text-blue-900 mb-1">
                      Claimant Submitted Proof ({c.proof_type})
                    </div>
                    <p className="text-sm text-slate-800">{c.proof_detail}</p>
                    {c.proof_file_url && (
                      <a
                        href={`${API_BASE}${c.proof_file_url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-2 text-xs text-blue-700 underline font-medium"
                      >
                        View Uploaded Receipt / Proof Image →
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ================= STAFF: 3. QR HANDOVER SCANNER ================= */}
        {role === "STAFF" && activeTab === "release" && (
          <div className="max-w-lg mx-auto bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#800000]" />
              Physical Handover & QR Pass Validator
            </h2>
            <p className="text-xs text-slate-500">
              Enter or scan the student&apos;s QR Release Pass token after verifying their physical PUP ID.
            </p>
            <form onSubmit={handleReleasePass} className="space-y-3">
              <input
                type="text"
                required
                placeholder="e.g., PUPQC-PASS-A1B2C3D4E5"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 font-mono text-sm uppercase"
              />
              <button
                type="submit"
                className="w-full bg-[#800000] hover:bg-[#660000] text-white font-medium py-2.5 rounded-lg text-sm"
              >
                Validate Pass & Mark Item RETURNED
              </button>
            </form>
            {handoverMsg && (
              <div
                className={`p-3 rounded-lg text-sm font-medium ${
                  handoverMsg.ok
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-800 border border-rose-200"
                }`}
              >
                {handoverMsg.text}
              </div>
            )}
          </div>
        )}

        {/* ================= STAFF: 4. AUDIT LOG ================= */}
        {role === "STAFF" && activeTab === "audit" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-800">Immutable System Audit Trail</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b">
                <tr>
                  <th className="p-3">Timestamp (UTC)</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Entity</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.log_id}>
                    <td className="p-3 font-mono text-slate-500">
                      {new Date(log.logged_at).toLocaleString()}
                    </td>
                    <td className="p-3 font-medium">{log.actor_id}</td>
                    <td className="p-3 font-bold text-[#800000]">{log.action}</td>
                    <td className="p-3">{log.entity_type}</td>
                    <td className="p-3 text-slate-600">{log.change_detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Claim Submission Modal */}
      {claimingItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Submit Ownership Claim</h3>
            <p className="text-xs text-slate-600 bg-slate-100 p-2.5 rounded-lg">
              Item: <strong>{claimingItem.description}</strong>
            </p>
            <form onSubmit={handleSubmitClaim} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    className="w-full border rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Student / Employee ID</label>
                  <input
                    type="text"
                    required
                    value={institutionalId}
                    onChange={(e) => setInstitutionalId(e.target.value)}
                    className="w-full border rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Proof Type</label>
                <select
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value)}
                  className="w-full border rounded-lg px-2.5 py-1.5 text-sm"
                >
                  <option>Distinct Identifying Details</option>
                  <option>Lock Screen Wallpaper / Serial Number</option>
                  <option>Purchase Receipt / Photo Holding Item</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Non-Public Proof Details (Verified by Security Staff) *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe hidden details (e.g., wallpaper, exact wallet contents, stickers)..."
                  value={proofDetail}
                  onChange={(e) => setProofDetail(e.target.value)}
                  className="w-full border rounded-lg px-2.5 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Attach Proof File / Receipt (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProofFile(e.target.files[0])}
                  className="w-full text-xs border rounded-lg p-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClaimingItem(null)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-[#800000] text-white font-medium rounded-lg"
                >
                  Submit Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition ${
        active ? "bg-white text-[#800000]" : "text-white/90 hover:bg-white/10"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}