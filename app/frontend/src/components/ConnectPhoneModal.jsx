import React, { useState } from "react";
import { Check, Copy, QrCode, Smartphone, X } from "lucide-react";

// Modal with a QR code and copy button for the phone camera link
export default function ConnectPhoneModal({ open, onClose, systemInfo }) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const mobileUrl = systemInfo?.mobile_url || window.location.origin;
  const isHttps = Boolean(systemInfo?.is_https);

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(mobileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm surface-card p-6 relative animate-modal-in"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg surface-subtle text-muted hover:text-ink"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-xl bg-navbg text-navtext flex items-center justify-center">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Connect Phone Camera</h2>
            <p className="text-xs text-muted">
              Use your mobile back lens in the field
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-line flex items-center justify-center mx-auto w-52 h-52 shadow-inner my-4">
          <img
            src="/api/system/qr.svg"
            alt="Mobile Wi-Fi QR Code"
            className="w-44 h-44 object-contain"
          />
        </div>

        <ol className="text-xs text-muted space-y-1.5 mb-4 px-1">
          <li>1. Connect phone and laptop to the same Wi-Fi or Hotspot.</li>
          <li>2. Scan the QR code above with your phone camera.</li>
          {!isHttps && (
            <li className="text-warn">
              Tip: Start server with <code className="font-mono">--https</code> to unlock mobile camera permission.
            </li>
          )}
        </ol>

        <div className="flex items-center gap-2 p-2 surface-subtle">
          <QrCode className="w-4 h-4 text-muted shrink-0 ml-1.5" />
          <span className="text-xs font-mono text-ink truncate flex-1">
            {mobileUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 btn-healthy text-xs inline-flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
