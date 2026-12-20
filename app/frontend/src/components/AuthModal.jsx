import React, { useState } from "react";
import { ArrowRight, Lock, Mail, Scan, User, X } from "lucide-react";

// Midnight Fern frosted glass Sign-In / Registration modal
export default function AuthModal({ open, initialTab = "login", onClose, onSuccess }) {
  const [tab, setTab] = useState(initialTab);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload =
      tab === "login"
        ? { email, password }
        : { full_name: fullName, email, password };

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.detail || "Sign-in failed.");
      } else {
        onSuccess(data.user);
      }
    } catch (_err) {
      setError("Could not connect to TomatoVision server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] surface-card p-7 relative animate-fade-up"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg surface-subtle text-fern-600 dark:text-fern-400 hover:text-fern-950 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-6">
          <div className="w-10 h-10 rounded-2xl bg-fern-800/80 border border-fern-400/35 text-fern-100 flex items-center justify-center mx-auto mb-3.5">
            <Scan className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold tracking-tight">
            {tab === "login" ? "Sign In" : "Create Account"}
          </h2>
          <p className="text-xs text-fern-600 dark:text-fern-400 mt-1">
            Keep your inspection reports saved across visits
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl surface-subtle mb-5">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError("");
            }}
            className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
              tab === "login"
                ? "bg-fern-800 text-fern-100 border border-fern-400/35"
                : "text-fern-600 dark:text-fern-400 hover:text-fern-950 dark:hover:text-fern-100"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("register");
              setError("");
            }}
            className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
              tab === "register"
                ? "bg-fern-800 text-fern-100 border border-fern-400/35"
                : "text-fern-600 dark:text-fern-400 hover:text-fern-950 dark:hover:text-fern-100"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#C2646E]/15 border border-[#C2646E]/35 text-[#E5989F] text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "register" && (
            <div>
              <label className="block text-[11px] font-medium text-fern-800 dark:text-fern-400 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-fern-600 dark:text-fern-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Waruna Chandima"
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm surface-subtle focus:outline-none focus:border-fern-400"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-fern-800 dark:text-fern-400 mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-fern-600 dark:text-fern-400 absolute left-3.5 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@sltc.ac.lk"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm surface-subtle focus:outline-none focus:border-fern-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fern-800 dark:text-fern-400 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-fern-600 dark:text-fern-400 absolute left-3.5 top-2.5" />
              <input
                type="password"
                required
                minLength={tab === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm surface-subtle focus:outline-none focus:border-fern-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 mt-1 btn-primary-clean text-xs flex items-center justify-center gap-2"
          >
            <span>
              {loading
                ? "Signing in..."
                : tab === "login"
                ? "Sign In"
                : "Create Account"}
            </span>
            {!loading && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </form>
      </div>
    </div>
  );
}
