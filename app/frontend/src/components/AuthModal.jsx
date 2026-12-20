import React, { useState } from "react";
import { ArrowRight, Lock, Mail, Scan, User, X } from "lucide-react";

// Optional modal allowing guests to sign in or register only when they want saved history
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
        setError(data.detail || "Authentication failed.");
      } else {
        onSuccess(data.user);
      }
    } catch (_err) {
      setError("Unable to reach TomatoVision server.");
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
        className="w-full max-w-[400px] surface-card p-7 shadow-2xl relative animate-fade-up"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg surface-subtle text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-6">
          <div className="w-10 h-10 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center mx-auto mb-3.5 shadow-md">
            <Scan className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold tracking-tight">
            {tab === "login" ? "Sign in for Scan History" : "Create History Account"}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Save future inspections and re-download past A4 PDF reports
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-carbon-850 border border-zinc-200/70 dark:border-white/[0.05] mb-5">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError("");
            }}
            className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
              tab === "login"
                ? "bg-white dark:bg-carbon-800 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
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
            className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
              tab === "register"
                ? "bg-white dark:bg-carbon-800 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "register" && (
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Waruna Chandima"
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@sltc.ac.lk"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-2.5" />
              <input
                type="password"
                required
                minLength={tab === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500"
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
                ? "Verifying..."
                : tab === "login"
                ? "Sign In & Load History"
                : "Create Account"}
            </span>
            {!loading && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </form>
      </div>
    </div>
  );
}
