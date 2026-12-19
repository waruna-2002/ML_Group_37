import React, { useState } from "react";
import { Activity, ArrowLeft, Lock, Mail, Moon, ShieldCheck, Sun, User } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

// Split glassmorphism Sign In and Create Account page communicating with FastAPI JSON auth
export default function AuthPage({ initialTab = "login", onSuccess, onBackToLanding }) {
  const { dark, toggleTheme } = useTheme();
  const [tab, setTab] = useState(initialTab);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
    const body =
      tab === "login"
        ? { email, password }
        : { full_name: fullName, email, password };

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.detail || "Authentication failed.");
      } else {
        onSuccess(data.user);
      }
    } catch (_err) {
      setError("Network error while contacting TomatoVision server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 bg-slate-100 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-28 left-1/4 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-orange-500/10 blur-3xl" />

      {/* Top Return & Theme Bar */}
      <div className="w-full max-w-4xl flex items-center justify-between mb-5 relative z-10">
        <button
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-500 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to TomatoVision Home</span>
        </button>

        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl bg-white dark:bg-obsidian-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
          title="Switch Theme"
        >
          {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Split Glass Card */}
      <div className="w-full max-w-4xl grid md:grid-cols-12 rounded-3xl overflow-hidden glass-panel relative z-10">
        {/* Left Feature Showcase */}
        <div className="md:col-span-5 bg-gradient-to-br from-emerald-900 via-obsidian-900 to-obsidian-950 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-rose-500 flex items-center justify-center shadow-lg">
                <Activity className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-bold text-base">TomatoVision</div>
                <div className="text-[11px] text-emerald-300">ML_Group_37 Studio</div>
              </div>
            </div>

            <h2 className="text-2xl font-extrabold leading-snug mb-3">
              Precision Yield &amp; Quality Analytics
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              Sign in to access live farm camera tracking, frame-synchronized video analysis, CNN Grad-CAM heatmaps, and saved single-page A4 PDF inspection reports.
            </p>

            <div className="space-y-3 text-xs text-emerald-100/90">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>PBKDF2-SHA256 salted password protection</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Private per-inspector SQLite report history</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Mobile phone Wi-Fi HTTPS back-camera ready</span>
              </div>
            </div>
          </div>

          <div className="pt-8 text-[11px] text-slate-400">
            SLTC Faculty of Computing | CCS4340 Machine Learning
          </div>
        </div>

        {/* Right Form Pane */}
        <div className="md:col-span-7 p-8 sm:p-10">
          {/* Segmented Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-obsidian-800 mb-6">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError("");
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                tab === "login"
                  ? "bg-white dark:bg-obsidian-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400"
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
              className={`py-2 rounded-lg text-xs font-bold transition ${
                tab === "register"
                  ? "bg-white dark:bg-obsidian-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Create Account
            </button>
          </div>

          <h1 className="text-xl font-extrabold mb-1">
            {tab === "login" ? "Welcome Back, Inspector" : "Create Inspector Workspace"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
            {tab === "login"
              ? "Enter your registered email and password to open the Vision Studio."
              : "Register a local inspector profile to store batch counts and PDF reports."}
          </p>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === "register" && (
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Waruna Chandima"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-obsidian-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="inspector@sltc.ac.lk"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-obsidian-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Password {tab === "register" && "(min 6 characters)"}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={tab === "register" ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-obsidian-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl text-sm font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 disabled:opacity-50 transition"
            >
              {loading
                ? "Authenticating..."
                : tab === "login"
                ? "Sign In to Vision Studio"
                : "Create Account & Continue"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
