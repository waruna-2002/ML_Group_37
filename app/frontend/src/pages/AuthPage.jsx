import React, { useState } from "react";
import { ArrowRight, Lock, Mail, Moon, Scan, Sun, User } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

// Minimalist centered premium Login and Registration screen (zero color clutter)
export default function AuthPage({ initialTab = "login", onSuccess }) {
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
    <div className="min-h-screen flex flex-col justify-between p-5 bg-zinc-50 dark:bg-carbon-950 text-zinc-900 dark:text-zinc-100 relative overflow-hidden">
      {/* Subtle monochrome top radial illumination */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: dark
            ? "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.06) 0%, transparent 52%)"
            : "radial-gradient(circle at 50% 0%, rgba(24,24,27,0.04) 0%, transparent 52%)",
        }}
      />

      {/* Minimal Top Bar */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center">
            <Scan className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm tracking-tight">TomatoVision</span>
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500 border-l border-zinc-300 dark:border-zinc-800 pl-2.5">
            ML_Group_37
          </span>
        </div>

        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl surface-card text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          title="Toggle appearance"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Centered Minimalist Auth Card */}
      <div className="w-full max-w-[400px] mx-auto my-8 relative z-10 animate-fade-up">
        <div className="surface-card p-7 sm:p-8 shadow-2xl shadow-zinc-900/5 dark:shadow-black/50">
          <div className="text-center mb-6">
            <div className="w-11 h-11 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center mx-auto mb-4 shadow-md">
              <Scan className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              {tab === "login" ? "Sign in to Console" : "Create Inspector Profile"}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Precision tomato counting &amp; 4-stage quality grading
            </p>
          </div>

          {/* Clean Segmented Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-carbon-850 border border-zinc-200/70 dark:border-white/[0.05] mb-6">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError("");
              }}
              className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
                tab === "login"
                  ? "bg-white dark:bg-carbon-800 text-zinc-900 dark:text-white shadow-sm"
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
                  ? "bg-white dark:bg-carbon-800 text-zinc-900 dark:text-white shadow-sm"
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
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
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
                    className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500 dark:focus:border-zinc-400 transition"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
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
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500 dark:focus:border-zinc-400 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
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
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-carbon-850 border border-zinc-200 dark:border-white/[0.08] focus:outline-none focus:border-zinc-500 dark:focus:border-zinc-400 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 mt-2 btn-primary-clean text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <span>
                {loading
                  ? "Verifying..."
                  : tab === "login"
                  ? "Continue to Dashboard"
                  : "Create Account"}
              </span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>

      {/* Quiet Academic Footer */}
      <div className="text-center text-[11px] text-zinc-400 dark:text-zinc-600 relative z-10">
        SLTC Faculty of Computing | CCS4340 Machine Learning | YOLOv8 + ByteTrack + CNN
      </div>
    </div>
  );
}
