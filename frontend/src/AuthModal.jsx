import React, { useState } from "react";
import { UserCheck, UserPlus, LogIn } from "lucide-react";

const API_BASE = "http://localhost:8000";

export default function AuthModal({ onLoginSuccess, onClose }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [studentId, setStudentId] = useState("");
  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("institutional_id", studentId);
      fd.append("date_of_birth", dob);
      fd.append("password", password);
      if (mode === "register") {
        fd.append("full_name", fullName);
        fd.append("confirm_password", confirmPassword);
      }

      const endpoint =
        mode === "login" ? "/api/v1/auth/login" : "/api/v1/auth/register";
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok) {
        const errMsg = Array.isArray(data.detail)
          ? data.detail.map((e) => e.msg).join(", ")
          : data.detail || "Authentication failed.";
        setError(errMsg);
      } else {
        onLoginSuccess(data);
      }
    } catch {
      setError("Could not reach backend server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full flex items-center justify-center">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            {mode === "login" ? (
              <LogIn className="w-5 h-5 text-[#800000]" />
            ) : (
              <UserPlus className="w-5 h-5 text-[#800000]" />
            )}
            {mode === "login" ? "Student Login" : "Student Registration"}
          </h2>
          {onClose && (
            <button
              onClick={onClose}
              className="text-sm text-slate-400 hover:text-slate-600"
            >
              ✕
            </button>
          )}
        </div>

        {/* Toggle Login / Register */}
        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg text-sm">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`py-1.5 rounded-md font-medium transition ${
              mode === "login"
                ? "bg-white text-[#800000] shadow-sm"
                : "text-slate-600"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            className={`py-1.5 rounded-md font-medium transition ${
              mode === "register"
                ? "bg-white text-[#800000] shadow-sm"
                : "text-slate-600"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-2.5 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Student ID *
            </label>
            <input
              type="text"
              required
              placeholder="e.g., 2023-00412-QC-0"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Juan Dela Cruz"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Date of Birth (Verification Factor) *
            </label>
            <input
              type="date"
              required
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirm Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#800000] hover:bg-[#660000] text-white font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
          >
            <UserCheck className="w-4 h-4" />
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Sign In"
              : "Create Student Account"}
          </button>
        </form>
      </div>
    </div>
  );
}