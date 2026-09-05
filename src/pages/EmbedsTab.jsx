import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { PickerField, PickerModal } from "../components/PickerModal";
import { DiscordContent } from "../components/DiscordMessage";

const EMPTY = {
  name: "",
  title: "",
  footer: "",
  gif: "",
  thumbnail: "",
  color: "5865F2",
  sections: [],
  channelId: "",
  messageId: "",
};

function newSection(text = "") {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text,
    thumbnail: "",
  };
}

function normalizeHex(value) {
  return String(value || "5865F2").replace(/^#/, "").slice(0, 6) || "5865F2";
}

function EmbedPreview({ form, botName = "Ascendant" }) {
  const color = `#${normalizeHex(form.color)}`;
  const sections = Array.isArray(form.sections) ? form.sections.filter((s) => String(s.text || "").trim()) : [];
  return (
    <div className="dh-preview-shell">
      <div className="dh-preview-msg">
        <img className="dh-preview-avatar" src="/icon.jpg" alt="" />
        <div className="dh-preview-body">
          <div className="dh-preview-meta">
            <strong>{botName}</strong>
            <span className="dh-preview-bot">APP</span>
            <span className="dh-preview-time">Today at 12:00 PM</span>
          </div>
          <div className="dh-v2-card" style={{ borderColor: color }}>
            {form.gif ? (
              <div className="dh-v2-media">
                <img src={form.gif} alt="" />
              </div>
            ) : null}
            {form.title ? (
              <div className="dh-v2-title-row">
                <h3 className="dh-v2-title"># {form.title}</h3>
                {form.thumbnail ? <img className="dh-v2-thumb" src={form.thumbnail} alt="" /> : null}
              </div>
            ) : null}
            {sections.map((section, idx) => (
              <div key={section.id || idx} className="dh-v2-section">
                {idx > 0 ? <hr className="dh-v2-divider" /> : null}
                <div className="dh-v2-section-row">
                  <div className="dh-v2-text">
                    <DiscordContent content={section.text} />
                  </div>
                  {section.thumbnail ? <img className="dh-v2-thumb" src={section.thumbnail} alt="" /> : null}
                </div>
              </div>
            ))}
            {!form.title && !sections.length && !form.gif ? (
              <p className="dh-v2-empty">Empty embed — add a title, image, or section.</p>
            ) : null}
            {form.footer ? (
              <>
                <hr className="dh-v2-divider" />
                <p className="dh-v2-footer">-# {form.footer}</p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EmbedsTab({ guildId, channels, onError, onNotice }) {
  const [embeds, setEmbeds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingName, setEditingName] = useState(null);
  const [form, setForm] = useState({ ...EMPTY, sections: [newSection()] });
  const [sendChannelId, setSendChannelId] = useState("");
  const [picker, setPicker] = useState(null);
  const [search, setSearch] = useState("");
  const [openBlocks, setOpenBlocks] = useState({
    identity: true,
    content: true,
    media: true,
    sections: true,
    send: true,
  });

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
    setForm({ ...EMPTY, sections: [newSection()] });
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
    setForm({ ...EMPTY, sections: [newSection("Welcome to {server}.")] });
    setSendChannelId("");
  }

  function selectEmbed(embed) {
    setEditingName(embed.name);
    setForm({
      ...EMPTY,
      ...embed,
      color: normalizeHex(embed.color),
      sections: Array.isArray(embed.sections) && embed.sections.length
        ? embed.sections.map((s) => ({
            id: s.id || newSection().id,
            text: s.text || "",
            thumbnail: s.thumbnail || "",
          }))
        : [newSection(embed.body || "")],
    });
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
        sections: (form.sections || [])
          .map((s) => ({
            id: s.id,
            text: String(s.text || "").trim(),
            thumbnail: String(s.thumbnail || "").trim(),
          }))
          .filter((s) => s.text),
        body: (form.sections || []).map((s) => s.text).filter(Boolean).join("\n{v2line}\n"),
      };
      const data = editingName
        ? await api.staff.updateEmbed(guildId, editingName, payload)
        : await api.staff.createEmbed(guildId, payload);
      const saved = data.embed;
      setEditingName(saved.name);
      setForm({
        ...EMPTY,
        ...saved,
        color: normalizeHex(saved.color),
        sections: Array.isArray(saved.sections) && saved.sections.length
          ? saved.sections
          : [newSection()],
      });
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
          {!loading && !filtered.length ? (
            <p className="sub">No embeds yet. Create one like Discohook.</p>
          ) : null}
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
            <p className="sub">Live preview on the right · posts as Discord Components V2</p>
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
                      <button type="button" className="btn ghost" onClick={() => moveSection(idx, -1)}>↑</button>
                      <button type="button" className="btn ghost" onClick={() => moveSection(idx, 1)}>↓</button>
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

      <div className="dh-preview-pane">
        <div className="dh-preview-label">Preview</div>
        <EmbedPreview form={form} />
      </div>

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
