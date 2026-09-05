import { useEffect, useMemo, useState } from "react";
import { api, brand } from "../api";
import { PickerField, PickerModal } from "../components/PickerModal";
import { DiscordContent } from "../components/DiscordMessage";

const EMPTY = {
  name: "",
  title: "",
  body: "",
  footer: "",
  gif: "",
  thumbnail: "",
  color: "5865F2",
  sections: [],
  components: [],
  channelId: "",
  messageId: "",
};

const BUTTON_STYLES = [
  { value: "PRIMARY", label: "Blue" },
  { value: "SECONDARY", label: "Gray" },
  { value: "SUCCESS", label: "Green" },
  { value: "DANGER", label: "Red" },
];

function uid(prefix = "id") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function newSection(text = "") {
  return { id: uid("s"), text, thumbnail: "", components: [] };
}

function emptyReplyEmbed() {
  return {
    title: "",
    body: "",
    footer: "",
    gif: "",
    thumbnail: "",
    color: "5865F2",
    sections: [],
  };
}

function newOption(label = "Option") {
  return {
    id: uid("opt"),
    label,
    description: "",
    emoji: "",
    action: "ephemeral",
    reply: "",
    replyFormat: "text",
    replyEmbed: emptyReplyEmbed(),
    targetEmbed: "",
    includeComponents: false,
  };
}

function newComponent(kind = "button") {
  if (kind === "select") {
    return {
      id: uid("c"),
      kind: "select",
      label: "Choose an option",
      style: "PRIMARY",
      emoji: "",
      action: "ephemeral",
      reply: "",
      replyFormat: "text",
      replyEmbed: emptyReplyEmbed(),
      targetEmbed: "",
      includeComponents: false,
      url: "",
      options: [newOption("Option 1")],
    };
  }
  return {
    id: uid("c"),
    kind: "button",
    label: "Button",
    style: "PRIMARY",
    emoji: "",
    action: "ephemeral",
    reply: "Thanks!",
    replyFormat: "text",
    replyEmbed: emptyReplyEmbed(),
    targetEmbed: "",
    includeComponents: false,
    url: "",
    options: [],
  };
}

function normalizeHex(value) {
  return String(value || "5865F2").replace(/^#/, "").slice(0, 6) || "5865F2";
}

function styleClass(style) {
  const key = String(style || "PRIMARY").toUpperCase();
  if (key === "SUCCESS") return "success";
  if (key === "DANGER") return "danger";
  if (key === "SECONDARY" || key === "LINK") return "secondary";
  return "primary";
}

function ReplyEmbedEditor({ value, onChange }) {
  const embed = { ...emptyReplyEmbed(), ...(value || {}) };
  const sections = Array.isArray(embed.sections) ? embed.sections : [];

  function patch(key, next) {
    onChange({ ...embed, [key]: next });
  }

  function updateSection(idx, patchObj) {
    const next = [...sections];
    next[idx] = { ...next[idx], ...patchObj };
    patch("sections", next);
  }

  return (
    <div className="dh-reply-embed">
      <p className="dh-hint">Same layout as the main embed UI — no buttons or dropdowns.</p>
      <div className="dh-field">
        <label className="dh-label">Title</label>
        <input
          className="dh-input"
          placeholder="Optional title"
          value={embed.title || ""}
          onChange={(e) => patch("title", e.target.value)}
        />
      </div>
      <div className="dh-field">
        <label className="dh-label">Main body</label>
        <textarea
          className="dh-input dh-textarea"
          rows={4}
          placeholder="Primary text…"
          value={embed.body || ""}
          onChange={(e) => patch("body", e.target.value)}
        />
      </div>
      <div className="dh-field">
        <label className="dh-label">Footer</label>
        <input
          className="dh-input"
          placeholder="Optional footer"
          value={embed.footer || ""}
          onChange={(e) => patch("footer", e.target.value)}
        />
      </div>
      <div className="dh-field">
        <label className="dh-label">Color</label>
        <div className="dh-color-row">
          <input
            type="color"
            className="dh-color-swatch"
            value={`#${normalizeHex(embed.color)}`}
            onChange={(e) => patch("color", e.target.value.replace("#", ""))}
          />
          <input
            className="dh-input"
            value={normalizeHex(embed.color)}
            onChange={(e) => patch("color", e.target.value)}
            placeholder="5865F2"
          />
        </div>
      </div>
      <div className="dh-field">
        <label className="dh-label">Top image / GIF URL</label>
        <input
          className="dh-input"
          placeholder="https://"
          value={embed.gif || ""}
          onChange={(e) => patch("gif", e.target.value)}
        />
      </div>
      <div className="dh-field">
        <label className="dh-label">Title thumbnail URL</label>
        <input
          className="dh-input"
          placeholder="https://"
          value={embed.thumbnail || ""}
          onChange={(e) => patch("thumbnail", e.target.value)}
        />
      </div>
      <div className="dh-comps-head">
        <strong>Sections</strong>
        <button
          type="button"
          className="btn ghost"
          onClick={() => patch("sections", [...sections, { id: uid("rs"), text: "", thumbnail: "" }])}
        >
          + Section
        </button>
      </div>
      {sections.map((section, idx) => (
        <div className="dh-option-card" key={section.id || idx}>
          <div className="dh-section-head">
            <strong>Section {idx + 1}</strong>
            <button
              type="button"
              className="btn ghost"
              onClick={() => patch("sections", sections.filter((_, i) => i !== idx))}
            >
              Remove
            </button>
          </div>
          <textarea
            className="dh-input dh-textarea"
            rows={3}
            placeholder="Section text…"
            value={section.text || ""}
            onChange={(e) => updateSection(idx, { text: e.target.value })}
          />
          <input
            className="dh-input"
            placeholder="Optional section thumbnail URL"
            value={section.thumbnail || ""}
            onChange={(e) => updateSection(idx, { thumbnail: e.target.value })}
          />
        </div>
      ))}
      <div className="dh-reply-preview">
        <EmbedPreview
          compact
          form={{
            ...embed,
            components: [],
            sections: sections.map((s) => ({ ...s, components: [] })),
          }}
        />
      </div>
    </div>
  );
}

function ActionEditor({
  value,
  onChange,
  embedNames,
  showUrl = false,
  labelPrefix = "",
}) {
  const action = value.action || "ephemeral";
  const replyFormat = value.replyFormat === "embed" ? "embed" : "text";
  return (
    <>
      <div className="dh-field">
        <label className="dh-label">{labelPrefix}Action</label>
        <select
          className="dh-input"
          value={action}
          onChange={(e) => onChange({ action: e.target.value })}
        >
          <option value="ephemeral">Send ephemeral reply</option>
          <option value="embed">Send another saved embed</option>
          {showUrl ? <option value="url">Open URL</option> : null}
        </select>
      </div>

      {action === "ephemeral" ? (
        <>
          <div className="dh-field">
            <label className="dh-label">{labelPrefix}Reply as</label>
            <select
              className="dh-input"
              value={replyFormat}
              onChange={(e) =>
                onChange({
                  replyFormat: e.target.value,
                  replyEmbed: value.replyEmbed || emptyReplyEmbed(),
                })
              }
            >
              <option value="text">Normal message</option>
              <option value="embed">Embed (no buttons / dropdowns)</option>
            </select>
          </div>
          {replyFormat === "text" ? (
            <div className="dh-field">
              <label className="dh-label">{labelPrefix}Message text</label>
              <textarea
                className="dh-input dh-textarea"
                rows={3}
                placeholder="Only the clicker sees this…"
                value={value.reply || ""}
                onChange={(e) => onChange({ reply: e.target.value })}
              />
            </div>
          ) : (
            <ReplyEmbedEditor
              value={value.replyEmbed || emptyReplyEmbed()}
              onChange={(replyEmbed) => onChange({ replyEmbed, replyFormat: "embed" })}
            />
          )}
        </>
      ) : null}

      {action === "embed" ? (
        <>
          <div className="dh-field">
            <label className="dh-label">{labelPrefix}Target embed</label>
            <select
              className="dh-input"
              value={value.targetEmbed || ""}
              onChange={(e) => onChange({ targetEmbed: e.target.value })}
            >
              <option value="">Select an embed…</option>
              {embedNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <label className="dh-check">
            <input
              type="checkbox"
              checked={Boolean(value.includeComponents)}
              onChange={(e) => onChange({ includeComponents: e.target.checked })}
            />
            Include that embed’s buttons / dropdowns
          </label>
          <p className="dh-hint">Off by default — sends a clean copy of the embed without controls.</p>
        </>
      ) : null}

      {action === "url" && showUrl ? (
        <div className="dh-field">
          <label className="dh-label">{labelPrefix}URL</label>
          <input
            className="dh-input"
            placeholder="https://"
            value={value.url || ""}
            onChange={(e) => onChange({ url: e.target.value, style: "LINK" })}
          />
        </div>
      ) : null}
    </>
  );
}

function ComponentsEditor({
  components,
  onChange,
  embedNames,
  title = "Buttons & dropdowns",
}) {
  function updateAt(idx, patch) {
    const next = [...(components || [])];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  }

  function updateOption(compIdx, optIdx, patch) {
    const next = [...(components || [])];
    const options = [...(next[compIdx].options || [])];
    options[optIdx] = { ...options[optIdx], ...patch };
    next[compIdx] = { ...next[compIdx], options };
    onChange(next);
  }

  return (
    <div className="dh-comps">
      <div className="dh-comps-head">
        <strong>{title}</strong>
        <div className="dh-comps-add">
          <button type="button" className="btn ghost" onClick={() => onChange([...(components || []), newComponent("button")])}>
            + Button
          </button>
          <button type="button" className="btn ghost" onClick={() => onChange([...(components || []), newComponent("select")])}>
            + Dropdown
          </button>
        </div>
      </div>

      {!(components || []).length ? (
        <p className="dh-hint">Add buttons or a dropdown. Actions can send an ephemeral message or another embed.</p>
      ) : null}

      {(components || []).map((comp, idx) => (
        <div className="dh-comp-card" key={comp.id || idx}>
          <div className="dh-section-head">
            <strong>{comp.kind === "select" ? `Dropdown ${idx + 1}` : `Button ${idx + 1}`}</strong>
            <button
              type="button"
              className="btn ghost"
              onClick={() => onChange((components || []).filter((_, i) => i !== idx))}
            >
              Remove
            </button>
          </div>

          <div className="dh-field">
            <label className="dh-label">{comp.kind === "select" ? "Placeholder" : "Label"}</label>
            <input
              className="dh-input"
              value={comp.label || ""}
              onChange={(e) => updateAt(idx, { label: e.target.value })}
            />
          </div>

          {comp.kind === "button" ? (
            <>
              <div className="dh-field">
                <label className="dh-label">Emoji</label>
                <input
                  className="dh-input"
                  placeholder="😀 or <:name:id>"
                  value={comp.emoji || ""}
                  onChange={(e) => updateAt(idx, { emoji: e.target.value })}
                />
              </div>
              <div className="dh-field">
                <label className="dh-label">Color</label>
                <select
                  className="dh-input"
                  value={comp.action === "url" ? "LINK" : comp.style || "PRIMARY"}
                  disabled={comp.action === "url"}
                  onChange={(e) => updateAt(idx, { style: e.target.value })}
                >
                  {BUTTON_STYLES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <ActionEditor
                value={comp}
                showUrl
                embedNames={embedNames}
                onChange={(patch) => updateAt(idx, patch)}
              />
            </>
          ) : (
            <>
              {(comp.options || []).map((opt, optIdx) => (
                <div className="dh-option-card" key={opt.id || optIdx}>
                  <div className="dh-section-head">
                    <strong>Option {optIdx + 1}</strong>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() =>
                        updateAt(idx, {
                          options: (comp.options || []).filter((_, i) => i !== optIdx),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <div className="dh-field">
                    <label className="dh-label">Label</label>
                    <input
                      className="dh-input"
                      value={opt.label || ""}
                      onChange={(e) => updateOption(idx, optIdx, { label: e.target.value })}
                    />
                  </div>
                  <div className="dh-field">
                    <label className="dh-label">Description</label>
                    <input
                      className="dh-input"
                      value={opt.description || ""}
                      onChange={(e) => updateOption(idx, optIdx, { description: e.target.value })}
                    />
                  </div>
                  <ActionEditor
                    value={opt}
                    embedNames={embedNames}
                    labelPrefix=""
                    onChange={(patch) => updateOption(idx, optIdx, patch)}
                  />
                </div>
              ))}
              <button
                type="button"
                className="btn ghost"
                onClick={() =>
                  updateAt(idx, {
                    options: [...(comp.options || []), newOption(`Option ${(comp.options || []).length + 1}`)],
                  })
                }
              >
                + Add option
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function previewTime() {
  const now = new Date();
  const h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, "0");
  const hour12 = ((h + 11) % 12) + 1;
  const ampm = h >= 12 ? "PM" : "AM";
  return `Today at ${hour12}:${m} ${ampm}`;
}

function EmojiText({ text }) {
  const raw = String(text || "");
  if (!raw) return null;
  const parts = raw.split(/(<a?:\w+:\d+>)/g);
  return parts.map((part, i) => {
    const emoji = part.match(/^<(a)?:(\w+):(\d+)>$/);
    if (emoji) {
      return (
        <img
          key={`${i}-${emoji[3]}`}
          className="dh-btn-emoji"
          src={`https://cdn.discordapp.com/emojis/${emoji[3]}.${emoji[1] ? "gif" : "png"}?size=32&quality=lossless`}
          alt={`:${emoji[2]}:`}
        />
      );
    }
    return <span key={`${i}-${part.slice(0, 12)}`}>{part}</span>;
  });
}

function PreviewControls({ components }) {
  const list = Array.isArray(components) ? components : [];
  if (!list.length) return null;
  const rows = [];
  let buttonBuf = [];

  function flushButtons() {
    if (!buttonBuf.length) return;
    rows.push({ type: "buttons", items: buttonBuf });
    buttonBuf = [];
  }

  for (const comp of list) {
    if (comp.kind === "select") {
      flushButtons();
      rows.push({ type: "select", item: comp });
      continue;
    }
    buttonBuf.push(comp);
    if (buttonBuf.length === 5) flushButtons();
  }
  flushButtons();

  return (
    <div className="dh-preview-controls">
      {rows.map((row, ri) =>
        row.type === "select" ? (
          <div key={`sel-${ri}`} className="dh-fake-select" title="Dropdown preview">
            <span>{row.item.label || "Choose an option"}</span>
            <span aria-hidden="true">▾</span>
          </div>
        ) : (
          <div key={`btn-${ri}`} className="dh-preview-btns">
            {row.items.map((btn, i) => (
              <span
                key={btn.id || i}
                className={`dh-fake-btn ${styleClass(btn.action === "url" ? "LINK" : btn.style)}`}
              >
                {btn.emoji ? <EmojiText text={btn.emoji} /> : null}
                <EmojiText text={btn.label || "Button"} />
              </span>
            ))}
          </div>
        )
      )}
    </div>
  );
}

function EmbedPreview({ form, botName = brand.name, compact = false }) {
  const color = `#${normalizeHex(form.color)}`;
  const sections = Array.isArray(form.sections) ? form.sections.filter((s) => String(s.text || "").trim()) : [];
  const body = String(form.body || "").trim();
  const empty = !form.title && !body && !sections.length && !form.gif;
  const time = previewTime();

  return (
    <div className={`dh-live ${compact ? "compact" : ""}`}>
      {!compact ? (
        <div className="dh-live-channel">
          <span className="dh-live-hash">#</span>
          <strong>preview</strong>
          <span className="dh-live-channel-sub">Live Discord view</span>
        </div>
      ) : null}
      <div className="dh-live-scroller">
        <div className="dh-preview-shell">
          <div className="dh-preview-msg">
            <img className="dh-preview-avatar" src={brand.icon || "/icon.jpg"} alt="" />
            <div className="dh-preview-body">
              <div className="dh-preview-meta">
                <strong className="dh-preview-name">{botName}</strong>
                <span className="dh-preview-bot">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 15.2">
                    <path
                      fill="currentColor"
                      fillRule="evenodd"
                      d="M7.4,11.17 L4.35,8.12 L5.52,6.94 L7.4,8.81 L10.48,5.72 L11.65,6.89 L7.4,11.17 Z M12.2,0 L3.8,0 C1.7,0 0,1.7 0,3.8 L0,11.4 C0,13.5 1.7,15.2 3.8,15.2 L12.2,15.2 C14.3,15.2 16,13.5 16,11.4 L16,3.8 C16,1.7 14.3,0 12.2,0 Z"
                    />
                  </svg>
                  APP
                </span>
                <span className="dh-preview-time">{time}</span>
              </div>

              <div className="dh-v2-card" style={{ "--dh-accent": color }}>
                {form.gif ? (
                  <div className="dh-v2-media">
                    <img src={form.gif} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                  </div>
                ) : null}

                {form.title ? (
                  <div className={`dh-v2-block ${form.thumbnail ? "with-thumb" : ""}`}>
                    <div className="dh-v2-text">
                      <DiscordContent content={`# ${form.title}`} />
                    </div>
                    {form.thumbnail ? (
                      <img
                        className="dh-v2-thumb"
                        src={form.thumbnail}
                        alt=""
                        onError={(e) => { e.currentTarget.style.display = "none"; }}
                      />
                    ) : null}
                  </div>
                ) : null}

                {body ? (
                  <>
                    {(form.title || form.gif) ? <div className="dh-v2-sep" /> : null}
                    <div className="dh-v2-block">
                      <div className="dh-v2-text">
                        <DiscordContent content={body} />
                      </div>
                    </div>
                  </>
                ) : null}

                {sections.map((section, idx) => (
                  <div key={section.id || idx}>
                    {(form.title || body || form.gif || idx > 0) ? <div className="dh-v2-sep" /> : null}
                    <div className={`dh-v2-block ${section.thumbnail ? "with-thumb" : ""}`}>
                      <div className="dh-v2-text">
                        <DiscordContent content={section.text} />
                      </div>
                      {section.thumbnail ? (
                        <img
                          className="dh-v2-thumb"
                          src={section.thumbnail}
                          alt=""
                          onError={(e) => { e.currentTarget.style.display = "none"; }}
                        />
                      ) : null}
                    </div>
                    <PreviewControls components={section.components} />
                  </div>
                ))}

                {empty ? (
                  <p className="dh-v2-empty">Nothing to preview yet — add a title, body, image, or section.</p>
                ) : null}

                {form.footer ? (
                  <>
                    <div className="dh-v2-sep" />
                    <div className="dh-v2-block">
                      <div className="dh-v2-text">
                        <DiscordContent content={`-# ${form.footer}`} />
                      </div>
                    </div>
                  </>
                ) : null}

                <PreviewControls components={form.components} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function hydrateForm(embed) {
  return {
    ...EMPTY,
    ...embed,
    color: normalizeHex(embed.color),
    body: embed.body || "",
    sections: Array.isArray(embed.sections) && embed.sections.length
      ? embed.sections.map((s) => ({
          id: s.id || uid("s"),
          text: s.text || "",
          thumbnail: s.thumbnail || "",
          components: Array.isArray(s.components) ? s.components : [],
        }))
      : [],
    components: Array.isArray(embed.components) ? embed.components : [],
  };
}

export default function EmbedsTab({ guildId, channels, onError, onNotice }) {
  const [embeds, setEmbeds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingName, setEditingName] = useState(null);
  const [form, setForm] = useState({ ...EMPTY, sections: [] });
  const [sendChannelId, setSendChannelId] = useState("");
  const [picker, setPicker] = useState(null);
  const [search, setSearch] = useState("");
  const [openBlocks, setOpenBlocks] = useState({
    identity: true,
    content: true,
    media: true,
    sections: true,
    components: true,
    send: true,
  });

  const embedNames = useMemo(() => embeds.map((e) => e.name).filter(Boolean), [embeds]);

  async function loadEmbeds() {
    setLoading(true);
    try {
      const data = await api.staff.embeds(guildId);
      setEmbeds(data.embeds || []);
      onError("");
    } catch (err) {
      setEmbeds([]);
      onError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!guildId) return;
    loadEmbeds();
    setEditingName(null);
    setForm({ ...EMPTY, sections: [] });
    setSendChannelId("");
    setSearch("");
  }, [guildId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return embeds;
    return embeds.filter((e) => `${e.name} ${e.title || ""}`.toLowerCase().includes(q));
  }, [embeds, search]);

  function startNew() {
    setEditingName(null);
    setForm({ ...EMPTY, sections: [], components: [] });
    setSendChannelId("");
  }

  function selectEmbed(embed) {
    setEditingName(embed.name);
    setForm(hydrateForm(embed));
    setSendChannelId(embed.channelId || "");
  }

  function patch(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateSection(idx, patchObj) {
    setForm((prev) => {
      const sections = [...(prev.sections || [])];
      sections[idx] = { ...sections[idx], ...patchObj };
      return { ...prev, sections };
    });
  }

  function moveSection(idx, dir) {
    setForm((prev) => {
      const sections = [...(prev.sections || [])];
      const next = idx + dir;
      if (next < 0 || next >= sections.length) return prev;
      const tmp = sections[idx];
      sections[idx] = sections[next];
      sections[next] = tmp;
      return { ...prev, sections };
    });
  }

  async function saveEmbed() {
    setSaving(true);
    try {
      const payload = {
        ...form,
        color: normalizeHex(form.color),
        body: String(form.body || "").trim(),
        sections: (form.sections || [])
          .map((s) => ({
            id: s.id,
            text: String(s.text || "").trim(),
            thumbnail: String(s.thumbnail || "").trim(),
            components: s.components || [],
          }))
          .filter((s) => s.text),
        components: form.components || [],
      };
      const data = editingName
        ? await api.staff.updateEmbed(guildId, editingName, payload)
        : await api.staff.createEmbed(guildId, payload);
      const saved = data.embed;
      setEditingName(saved.name);
      setForm(hydrateForm(saved));
      await loadEmbeds();
      onNotice(editingName ? `Saved \`${saved.name}\`.` : `Created \`${saved.name}\`.`);
      onError("");
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteEmbed() {
    if (!editingName) return;
    if (!window.confirm(`Delete embed \`${editingName}\`?`)) return;
    try {
      await api.staff.deleteEmbed(guildId, editingName);
      onNotice(`Deleted \`${editingName}\`.`);
      startNew();
      await loadEmbeds();
    } catch (err) {
      onError(err.message);
    }
  }

  async function sendEmbed() {
    if (!editingName) {
      onError("Save the embed first, then send it.");
      return;
    }
    if (!sendChannelId) {
      onError("Pick a channel to send to.");
      return;
    }
    setSending(true);
    try {
      const result = await api.staff.sendEmbed(guildId, editingName, sendChannelId);
      setForm((prev) => ({ ...prev, ...(result.embed || {}) }));
      onNotice(`Posted \`${editingName}\` to the channel.`);
      onError("");
      await loadEmbeds();
    } catch (err) {
      onError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function refreshEmbed() {
    if (!editingName) return;
    try {
      await api.staff.refreshEmbed(guildId, editingName);
      onNotice(`Refreshed live message for \`${editingName}\`.`);
      onError("");
    } catch (err) {
      onError(err.message);
    }
  }

  function toggleBlock(key) {
    setOpenBlocks((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="dh-layout">
      <aside className="dh-sidebar">
        <div className="dh-sidebar-head">
          <strong>Embeds</strong>
          <button className="btn ghost" type="button" onClick={startNew}>
            New
          </button>
        </div>
        <input
          className="dh-input"
          placeholder="Search embeds…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="dh-list">
          {loading ? <p className="sub">Loading…</p> : null}
          {!loading && !filtered.length ? <p className="sub">No embeds yet.</p> : null}
          {filtered.map((embed) => (
            <button
              key={embed.name}
              type="button"
              className={`dh-list-item ${editingName === embed.name ? "on" : ""}`}
              onClick={() => selectEmbed(embed)}
            >
              <span>{embed.title || embed.name}</span>
              <small>`{embed.name}`</small>
            </button>
          ))}
        </div>
      </aside>

      <div className="dh-editor">
        <div className="dh-editor-top">
          <div>
            <h3>{editingName ? `Edit \`${editingName}\`` : "New embed"}</h3>
            <p className="sub">Main body, sections, buttons, and dropdowns with live preview</p>
          </div>
          <div className="dh-editor-actions">
            {editingName ? (
              <button className="btn ghost" type="button" onClick={deleteEmbed}>
                Delete
              </button>
            ) : null}
            <button className="btn" type="button" disabled={saving} onClick={saveEmbed}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("identity")}>
            {openBlocks.identity ? "▼" : "▶"} Identity
          </button>
          {openBlocks.identity ? (
            <div className="dh-block-body">
              <div className="dh-field">
                <label className="dh-label">Name (id)</label>
                <input
                  className="dh-input"
                  placeholder="welcome"
                  value={form.name}
                  disabled={Boolean(editingName)}
                  onChange={(e) => patch("name", e.target.value)}
                />
              </div>
              <div className="dh-field">
                <label className="dh-label">Color</label>
                <div className="dh-color-row">
                  <input
                    type="color"
                    className="dh-color-swatch"
                    value={`#${normalizeHex(form.color)}`}
                    onChange={(e) => patch("color", e.target.value.replace("#", ""))}
                  />
                  <input
                    className="dh-input"
                    value={normalizeHex(form.color)}
                    onChange={(e) => patch("color", e.target.value)}
                    placeholder="5865F2"
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("content")}>
            {openBlocks.content ? "▼" : "▶"} Content
          </button>
          {openBlocks.content ? (
            <div className="dh-block-body">
              <div className="dh-field">
                <label className="dh-label">Title</label>
                <input
                  className="dh-input"
                  placeholder="Welcome to {server}"
                  value={form.title}
                  onChange={(e) => patch("title", e.target.value)}
                />
              </div>
              <div className="dh-field">
                <label className="dh-label">Main body</label>
                <textarea
                  className="dh-input dh-textarea"
                  rows={5}
                  placeholder="Primary embed text — shown under the title, before sections…"
                  value={form.body}
                  onChange={(e) => patch("body", e.target.value)}
                />
              </div>
              <div className="dh-field">
                <label className="dh-label">Footer</label>
                <input
                  className="dh-input"
                  placeholder="Optional footer"
                  value={form.footer}
                  onChange={(e) => patch("footer", e.target.value)}
                />
              </div>
              <p className="dh-hint">Variables: {"{server}"} · {"{members}"} · {"{owner}"} · {"{created}"}</p>
            </div>
          ) : null}
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("media")}>
            {openBlocks.media ? "▼" : "▶"} Media
          </button>
          {openBlocks.media ? (
            <div className="dh-block-body">
              <div className="dh-field">
                <label className="dh-label">Top image / GIF URL</label>
                <input
                  className="dh-input"
                  placeholder="https://"
                  value={form.gif}
                  onChange={(e) => patch("gif", e.target.value)}
                />
              </div>
              <div className="dh-field">
                <label className="dh-label">Title thumbnail URL</label>
                <input
                  className="dh-input"
                  placeholder="https://"
                  value={form.thumbnail}
                  onChange={(e) => patch("thumbnail", e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("sections")}>
            {openBlocks.sections ? "▼" : "▶"} Sections ({(form.sections || []).length})
          </button>
          {openBlocks.sections ? (
            <div className="dh-block-body">
              {(form.sections || []).map((section, idx) => (
                <div className="dh-section-card" key={section.id || idx}>
                  <div className="dh-section-head">
                    <strong>Section {idx + 1}</strong>
                    <div className="dh-section-tools">
                      <button type="button" className="btn ghost" onClick={() => moveSection(idx, -1)}>
                        ↑
                      </button>
                      <button type="button" className="btn ghost" onClick={() => moveSection(idx, 1)}>
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            sections: prev.sections.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="dh-input dh-textarea"
                    rows={4}
                    placeholder="Section text…"
                    value={section.text}
                    onChange={(e) => updateSection(idx, { text: e.target.value })}
                  />
                  <input
                    className="dh-input"
                    placeholder="Optional section thumbnail URL"
                    value={section.thumbnail || ""}
                    onChange={(e) => updateSection(idx, { thumbnail: e.target.value })}
                  />
                  <ComponentsEditor
                    title="Section controls"
                    components={section.components || []}
                    embedNames={embedNames}
                    onChange={(next) => updateSection(idx, { components: next })}
                  />
                </div>
              ))}
              <button
                type="button"
                className="btn ghost"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    sections: [...(prev.sections || []), newSection()],
                  }))
                }
              >
                + Add section
              </button>
            </div>
          ) : null}
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("components")}>
            {openBlocks.components ? "▼" : "▶"} Buttons & dropdowns ({(form.components || []).length})
          </button>
          {openBlocks.components ? (
            <div className="dh-block-body">
              <ComponentsEditor
                components={form.components || []}
                embedNames={embedNames}
                onChange={(next) => patch("components", next)}
              />
            </div>
          ) : null}
        </div>

        <div className="dh-block">
          <button type="button" className="dh-block-toggle" onClick={() => toggleBlock("send")}>
            {openBlocks.send ? "▼" : "▶"} Send
          </button>
          {openBlocks.send ? (
            <div className="dh-block-body">
              <PickerField
                label="Channel"
                placeholder="Pick a channel"
                value={sendChannelId ? `#${channels.find((c) => c.id === sendChannelId)?.name || sendChannelId}` : ""}
                onClick={() => setPicker({ kind: "channel" })}
              />
              <div className="dh-send-row">
                <button className="btn" type="button" disabled={sending || !editingName} onClick={sendEmbed}>
                  {sending ? "Sending…" : "Send to channel"}
                </button>
                <button className="btn ghost" type="button" disabled={!editingName || !form.messageId} onClick={refreshEmbed}>
                  Refresh live message
                </button>
              </div>
              {form.channelId ? (
                <p className="sub">Live in `#{channels.find((c) => c.id === form.channelId)?.name || form.channelId}`</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <aside className="dh-preview-pane" aria-label="Live Discord preview">
        <EmbedPreview form={form} />
      </aside>

      <PickerModal
        open={picker?.kind === "channel"}
        title="Channel"
        subtitle="Where should this embed post?"
        searchPlaceholder="Search channels"
        items={(channels || []).map((c) => ({ id: c.id, name: c.name, prefix: "#" }))}
        selectedIds={sendChannelId ? [sendChannelId] : []}
        multiple={false}
        onClose={() => setPicker(null)}
        onDone={(id) => setSendChannelId(id || "")}
      />
    </div>
  );
}
