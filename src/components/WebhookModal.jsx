import { useEffect, useState } from "react";

const STORAGE_PREFIX = "ascendant.webhook.";

export function loadWebhookUrl(guildId) {
  if (!guildId) return "";
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${guildId}`) || "";
  } catch {
    return "";
  }
}

export function saveWebhookUrl(guildId, url) {
  if (!guildId) return;
  try {
    const next = String(url || "").trim();
    if (next) localStorage.setItem(`${STORAGE_PREFIX}${guildId}`, next);
    else localStorage.removeItem(`${STORAGE_PREFIX}${guildId}`);
  } catch {
    /* ignore quota / private mode */
  }
}

export function isDiscordWebhookUrl(url) {
  return /^https:\/\/(canary\.|ptb\.)?(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+/i.test(
    String(url || "").trim()
  );
}

export default function WebhookModal({
  open,
  value,
  onChange,
  onClose,
  onSave,
  onClear,
}) {
  const [draft, setDraft] = useState(value || "");

  useEffect(() => {
    if (open) setDraft(value || "");
  }, [open, value]);

  if (!open) return null;

  return (
    <div className="dk-chooser-overlay" onClick={onClose} role="presentation">
      <div
        className="dk-link-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Webhook"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dk-chooser-head">
          <h3>Webhook</h3>
          <button type="button" className="dk-chooser-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="dk-link-body">
          <div className="dk-link-info">
            <strong>Add a Discord webhook</strong>
            <p>
              Paste a channel webhook URL to use when sending. You can still send through the bot
              channel picker.
            </p>
          </div>
          <div className="dh-field">
            <label className="dh-label">Webhook URL</label>
            <input
              className="dh-input"
              placeholder="https://discord.com/api/webhooks/…"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                onChange?.(e.target.value);
              }}
            />
          </div>
          <div className="dk-link-actions">
            <button
              type="button"
              className="dk-btn dk-btn-gray"
              onClick={() => {
                setDraft("");
                onClear?.();
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="dk-btn dk-btn-blurple"
              onClick={() => onSave?.(draft)}
            >
              Save Webhook
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
