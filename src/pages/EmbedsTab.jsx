import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, brand } from "../api";
import { PickerField, PickerModal } from "../components/PickerModal";
import { DiscordContent } from "../components/DiscordMessage";

const EMPTY = {
  name: "",
  mode: "components",
  content: "",
  mediaUrl: "",
  color: "5865F2",
  blocks: [],
  title: "",
  body: "",
  footer: "",
  gif: "",
  thumbnail: "",
  sections: [],
  components: [],
  channelId: "",
  messageId: "",
  hasMessage: false,
};

const BUTTON_STYLES = [
  { value: "PRIMARY", label: "Blue" },
  { value: "SECONDARY", label: "Gray" },
  { value: "SUCCESS", label: "Green" },
  { value: "DANGER", label: "Red" },
];

const CONTAINER_BLOCK_TYPES = [
  { type: "text", label: "Content" },
  { type: "media", label: "Media Gallery" },
  { type: "separator", label: "Separator" },
  { type: "row", label: "Row" },
];

function uid(prefix = "id") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

function newBlock(type) {
  if (type === "media") return { id: uid("b"), type: "media", url: "" };
  if (type === "separator") return { id: uid("b"), type: "separator", divider: true, spacing: "small" };
  if (type === "row") return { id: uid("b"), type: "row", components: [] };
  return { id: uid("b"), type: "text", content: "", thumbnail: "" };
}

function blocksFromLegacy(embed) {
  if (Array.isArray(embed.blocks) && embed.blocks.length) {
    return embed.blocks.map((block, index) => ({
      id: block.id || uid(`b${index}`),
      type: block.type || "text",
      content: block.content ?? block.text ?? "",
      thumbnail: block.thumbnail || "",
      url: block.url || "",
      divider: block.divider !== false,
      spacing: block.spacing === "large" ? "large" : "small",
      components: Array.isArray(block.components) ? block.components : [],
    }));
  }
  const blocks = [];
  if (embed.gif) blocks.push({ id: uid("b"), type: "media", url: embed.gif });
  if (embed.title) {
    blocks.push({
      id: uid("b"),
      type: "text",
      content: `# ${embed.title}`,
      thumbnail: embed.thumbnail || "",
    });
  }
  if (embed.body) blocks.push({ id: uid("b"), type: "text", content: embed.body });
  const sections = Array.isArray(embed.sections) ? embed.sections : [];
  sections.forEach((section) => {
    if (!String(section.text || "").trim()) return;
    if (blocks.length) blocks.push({ id: uid("b"), type: "separator", divider: true, spacing: "small" });
    blocks.push({
      id: section.id || uid("b"),
      type: "text",
      content: section.text || "",
      thumbnail: section.thumbnail || "",
    });
    if (Array.isArray(section.components) && section.components.length) {
      blocks.push({ id: uid("b"), type: "row", components: section.components });
    }
  });
  if (embed.footer) {
    blocks.push({ id: uid("b"), type: "separator", divider: true, spacing: "small" });
    blocks.push({ id: uid("b"), type: "text", content: `-# ${embed.footer}` });
  }
  if (Array.isArray(embed.components) && embed.components.length) {
    blocks.push({ id: uid("b"), type: "row", components: embed.components });
  }
  return blocks;
}

function syncLegacyFromBlocks(blocks) {
  let gif = "";
  let thumbnail = "";
  let title = "";
  let body = "";
  let footer = "";
  const sections = [];
  const components = [];
  let sawTitle = false;

  for (const block of blocks || []) {
    if (block.type === "media" && !gif) {
      gif = String(block.url || "").trim();
      continue;
    }
    if (block.type === "text") {
      const text = String(block.content || "").trim();
      if (!text) continue;
      if (!title && text.startsWith("# ")) {
        title = text.slice(2).trim();
        thumbnail = String(block.thumbnail || "").trim();
        sawTitle = true;
        continue;
      }
      if (text.startsWith("-# ")) {
        footer = text.slice(3).trim();
        continue;
      }
      if (!body && !sawTitle && sections.length === 0) {
        body = text;
        if (block.thumbnail) thumbnail = String(block.thumbnail).trim();
        continue;
      }
      sections.push({
        id: block.id || uid("s"),
        text,
        thumbnail: String(block.thumbnail || "").trim(),
        components: [],
      });
      continue;
    }
    if (block.type === "row" && Array.isArray(block.components)) {
      components.push(...block.components);
    }
  }

  return { gif, thumbnail, title, body, footer, sections, components };
}

function hydrateForm(embed) {
  const mode = embed.mode === "standard" ? "standard" : "components";
  const hasContent =
    Boolean(embed.name) ||
    Boolean(embed.content) ||
    Boolean(embed.title) ||
    Boolean(embed.body) ||
    Boolean(embed.gif) ||
    (Array.isArray(embed.blocks) && embed.blocks.length > 0) ||
    (Array.isArray(embed.sections) && embed.sections.length > 0);

  return {
    ...EMPTY,
    ...embed,
    mode,
    color: normalizeHex(embed.color),
    mediaUrl: mode === "standard" ? embed.gif || "" : "",
    blocks: mode === "components"
      ? (() => {
          const blocks = blocksFromLegacy(embed);
          return blocks.length ? blocks : [newBlock("text")];
        })()
      : [],
    content: embed.content || "",
    sections: Array.isArray(embed.sections) ? embed.sections : [],
    components: Array.isArray(embed.components) ? embed.components : [],
    hasMessage: Boolean(hasContent || embed.name),
  };
}

function buildSavePayload(form) {
  const color = normalizeHex(form.color);
  if (form.mode === "standard") {
    return {
      name: form.name,
      mode: "standard",
      content: String(form.content || "").slice(0, 2000),
      color,
      gif: String(form.mediaUrl || "").trim(),
      blocks: [],
      title: "",
      body: "",
      footer: "",
      thumbnail: "",
      sections: [],
      components: [],
    };
  }

  const blocks = (form.blocks || []).map((block) => {
    if (block.type === "media") return { id: block.id, type: "media", url: String(block.url || "").trim() };
    if (block.type === "separator") {
      return {
        id: block.id,
        type: "separator",
        divider: block.divider !== false,
        spacing: block.spacing === "large" ? "large" : "small",
      };
    }
    if (block.type === "row") {
      return { id: block.id, type: "row", components: block.components || [] };
    }
    return {
      id: block.id,
      type: "text",
      content: String(block.content || ""),
      thumbnail: String(block.thumbnail || "").trim(),
    };
  });

  const legacy = syncLegacyFromBlocks(blocks);
  return {
    name: form.name,
    mode: "components",
    content: "",
    color,
    blocks,
    ...legacy,
  };
}

function previewTime() {
  const now = new Date();
  const h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, "0");
  const hour12 = ((h + 11) % 12) + 1;
  const ampm = h >= 12 ? "PM" : "AM";
  return `Today at ${hour12}:${m} ${ampm}`;
}

function CharCount({ value, max }) {
  const len = String(value || "").length;
  return (
    <span className={`dk-char-count ${len > max ? "over" : ""}`}>
      {len}/{max}
    </span>
  );
}

function IconBtn({ title, onClick, disabled, children }) {
  return (
    <button type="button" className="dk-icon-btn" title={title} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function CollapsibleStub({ label, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="dk-stub">
      <button type="button" className="dk-stub-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? "▼" : "▶"} {label}
      </button>
      {open && children ? <div className="dk-stub-body">{children}</div> : null}
    </div>
  );
}

const DK_MENU_CLOSE = "dk-add-menu-close";

function AddMenu({ label = "Add", items, onPick, variant = "blurple", className = "", menuUp = false }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const idRef = useRef(`dk-menu-${Math.random().toString(36).slice(2)}`);

  function close() {
    setOpen(false);
    setCoords(null);
  }

  function toggleOpen(e) {
    e.preventDefault();
    e.stopPropagation();
    if (open) {
      close();
      return;
    }
    // Close sibling menus without closing this one.
    window.dispatchEvent(new CustomEvent(DK_MENU_CLOSE, { detail: idRef.current }));
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const menuW = 220;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - menuW - 8);
    const preferUp = menuUp || r.bottom + 240 > window.innerHeight;
    setCoords(
      preferUp
        ? { left, bottom: window.innerHeight - r.top + 6, top: "auto" }
        : { left, top: r.bottom + 6, bottom: "auto" }
    );
    setOpen(true);
  }

  useEffect(() => {
    function onPeerClose(e) {
      if (e.detail === idRef.current) return;
      close();
    }
    window.addEventListener(DK_MENU_CLOSE, onPeerClose);
    return () => window.removeEventListener(DK_MENU_CLOSE, onPeerClose);
  }, []);

  useEffect(() => {
    if (!open) return;

    function onDoc(e) {
      const t = e.target;
      if (btnRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      if (wrapRef.current?.contains(t)) return;
      close();
    }

    function onScrollOrResize() {
      close();
    }

    // Bubble phase so the trigger button click can open first.
    const timer = window.setTimeout(() => {
      document.addEventListener("click", onDoc);
    }, 0);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", onDoc);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open]);

  return (
    <div className={`dk-add-menu-wrap ${className}`} ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={`dk-btn ${variant === "gray" ? "dk-btn-gray" : "dk-btn-blurple"}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={toggleOpen}
      >
        {label} <span className="dk-caret" aria-hidden="true">▾</span>
      </button>
      {open && coords
        ? createPortal(
            <div
              ref={menuRef}
              className="dk-add-menu dk-add-menu-fixed"
              role="menu"
              style={{
                position: "fixed",
                left: coords.left,
                top: coords.top === "auto" ? undefined : coords.top,
                bottom: coords.bottom === "auto" ? undefined : coords.bottom,
                zIndex: 5000,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {items.map((item) => (
                <button
                  key={item.type || item.key}
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => {
                    // Pick on mousedown so outside-click handlers can't unmount before click.
                    e.preventDefault();
                    e.stopPropagation();
                    onPick(item.type || item.key);
                    close();
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

function textBlockLabel(blocks, index) {
  let n = 0;
  for (let i = 0; i <= index; i += 1) {
    if (blocks[i]?.type === "text") n += 1;
  }
  return `Text ${n}`;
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
      <p className="dh-hint">Same layout as the main embed — no buttons or dropdowns.</p>
      <div className="dh-field">
        <label className="dh-label">Title</label>
        <input className="dh-input" value={embed.title || ""} onChange={(e) => patch("title", e.target.value)} />
      </div>
      <div className="dh-field">
        <label className="dh-label">Main body</label>
        <textarea
          className="dh-input dh-textarea"
          rows={4}
          value={embed.body || ""}
          onChange={(e) => patch("body", e.target.value)}
        />
      </div>
      <div className="dh-field">
        <label className="dh-label">Footer</label>
        <input className="dh-input" value={embed.footer || ""} onChange={(e) => patch("footer", e.target.value)} />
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
          />
        </div>
      </div>
      <div className="dh-field">
        <label className="dh-label">Top image / GIF URL</label>
        <input className="dh-input" value={embed.gif || ""} onChange={(e) => patch("gif", e.target.value)} />
      </div>
      <div className="dh-field">
        <label className="dh-label">Title thumbnail URL</label>
        <input className="dh-input" value={embed.thumbnail || ""} onChange={(e) => patch("thumbnail", e.target.value)} />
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
            <button type="button" className="btn ghost" onClick={() => patch("sections", sections.filter((_, i) => i !== idx))}>
              Remove
            </button>
          </div>
          <textarea
            className="dh-input dh-textarea"
            rows={3}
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
    </div>
  );
}

function ActionEditor({ value, onChange, embedNames, showUrl = false, labelPrefix = "" }) {
  const action = value.action || "ephemeral";
  const replyFormat = value.replyFormat === "embed" ? "embed" : "text";
  return (
    <>
      <div className="dh-field">
        <label className="dh-label">{labelPrefix}Action</label>
        <select className="dh-input" value={action} onChange={(e) => onChange({ action: e.target.value })}>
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
              onChange={(e) => onChange({ replyFormat: e.target.value, replyEmbed: value.replyEmbed || emptyReplyEmbed() })}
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
            <select className="dh-input" value={value.targetEmbed || ""} onChange={(e) => onChange({ targetEmbed: e.target.value })}>
              <option value="">Select an embed…</option>
              {embedNames.map((name) => (
                <option key={name} value={name}>{name}</option>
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
        </>
      ) : null}
      {action === "url" && showUrl ? (
        <div className="dh-field">
          <label className="dh-label">{labelPrefix}URL</label>
          <input className="dh-input" value={value.url || ""} onChange={(e) => onChange({ url: e.target.value, style: "LINK" })} />
        </div>
      ) : null}
    </>
  );
}

function RowComponentsEditor({ components, onChange, embedNames }) {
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
        <strong>Buttons & dropdowns</strong>
        <div className="dh-comps-add">
          <button type="button" className="btn ghost" onClick={() => onChange([...(components || []), newComponent("button")])}>
            + Button
          </button>
          <button type="button" className="btn ghost" onClick={() => onChange([...(components || []), newComponent("select")])}>
            + Dropdown
          </button>
        </div>
      </div>
      {(components || []).map((comp, idx) => (
        <div className="dh-comp-card" key={comp.id || idx}>
          <div className="dh-section-head">
            <strong>{comp.kind === "select" ? `Dropdown ${idx + 1}` : `Button ${idx + 1}`}</strong>
            <button type="button" className="btn ghost" onClick={() => onChange((components || []).filter((_, i) => i !== idx))}>
              Remove
            </button>
          </div>
          <div className="dh-field">
            <label className="dh-label">{comp.kind === "select" ? "Placeholder" : "Label"}</label>
            <input className="dh-input" value={comp.label || ""} onChange={(e) => updateAt(idx, { label: e.target.value })} />
          </div>
          {comp.kind === "button" ? (
            <>
              <div className="dh-field">
                <label className="dh-label">Emoji</label>
                <input className="dh-input" placeholder="😀 or <:name:id>" value={comp.emoji || ""} onChange={(e) => updateAt(idx, { emoji: e.target.value })} />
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
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
              <ActionEditor value={comp} showUrl embedNames={embedNames} onChange={(patch) => updateAt(idx, patch)} />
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
                      onClick={() => updateAt(idx, { options: (comp.options || []).filter((_, i) => i !== optIdx) })}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="dh-field">
                    <label className="dh-label">Label</label>
                    <input className="dh-input" value={opt.label || ""} onChange={(e) => updateOption(idx, optIdx, { label: e.target.value })} />
                  </div>
                  <div className="dh-field">
                    <label className="dh-label">Description</label>
                    <input className="dh-input" value={opt.description || ""} onChange={(e) => updateOption(idx, optIdx, { description: e.target.value })} />
                  </div>
                  <ActionEditor value={opt} embedNames={embedNames} onChange={(patch) => updateOption(idx, optIdx, patch)} />
                </div>
              ))}
              <button
                type="button"
                className="btn ghost"
                onClick={() => updateAt(idx, { options: [...(comp.options || []), newOption(`Option ${(comp.options || []).length + 1}`)] })}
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
          <div key={`sel-${ri}`} className="dh-fake-select">
            <span>{row.item.label || "Choose an option"}</span>
            <span aria-hidden="true">▾</span>
          </div>
        ) : (
          <div key={`btn-${ri}`} className="dh-preview-btns">
            {row.items.map((btn, i) => (
              <span key={btn.id || i} className={`dh-fake-btn ${styleClass(btn.action === "url" ? "LINK" : btn.style)}`}>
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

function EmbedPreview({ form, botName = brand.name }) {
  const color = `#${normalizeHex(form.color)}`;
  const time = previewTime();
  const isStandard = form.mode === "standard";

  return (
    <div className="dh-live">
      <div className="dh-live-channel">
        <span className="dh-live-hash">#</span>
        <strong>preview</strong>
        <span className="dh-live-channel-sub">Live Discord view</span>
      </div>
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

              {isStandard ? (
                <>
                  {form.content ? (
                    <div className="dh-preview-content">
                      <DiscordContent content={form.content} />
                    </div>
                  ) : null}
                  {form.mediaUrl ? (
                    <a className="dh-preview-attach" href={form.mediaUrl} target="_blank" rel="noreferrer">
                      <img src={form.mediaUrl} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    </a>
                  ) : null}
                  {!form.content && !form.mediaUrl ? (
                    <p className="dh-v2-empty">Nothing to preview yet — add message content or media.</p>
                  ) : null}
                </>
              ) : (
                <div className="dh-v2-card" style={{ "--dh-accent": color }}>
                  {(() => {
                    const blocks = form.blocks || [];
                    let wrote = false;
                    if (!blocks.length) {
                      return <p className="dh-v2-empty">Nothing to preview yet — add blocks to your message.</p>;
                    }
                    return blocks.map((block, index) => {
                      if (block.type === "media" && block.url) {
                        wrote = true;
                        return (
                          <div className="dh-v2-media" key={block.id || index}>
                            <img src={block.url} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                          </div>
                        );
                      }
                      if (block.type === "separator") {
                        if (!wrote && index === 0) return null;
                        return <div className={`dh-v2-sep ${block.spacing === "large" ? "large" : ""}`} key={block.id || index} />;
                      }
                      if (block.type === "row") {
                        return <PreviewControls key={block.id || index} components={block.components} />;
                      }
                      const text = String(block.content || "").trim();
                      if (!text) return null;
                      wrote = true;
                      return (
                        <div className={`dh-v2-block ${block.thumbnail ? "with-thumb" : ""}`} key={block.id || index}>
                          <div className="dh-v2-text">
                            <DiscordContent content={text} />
                          </div>
                          {block.thumbnail ? (
                            <img
                              className="dh-v2-thumb"
                              src={block.thumbnail}
                              alt=""
                              onError={(e) => { e.currentTarget.style.display = "none"; }}
                            />
                          ) : null}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageChooser({ open, onClose, onPick }) {
  if (!open) return null;
  return (
    <div className="dk-chooser-overlay" onClick={onClose} role="presentation">
      <div className="dk-chooser" role="dialog" aria-modal="true" aria-label="Choose message type" onClick={(e) => e.stopPropagation()}>
        <header className="dk-chooser-head">
          <h3>Add a message</h3>
          <button type="button" className="dk-chooser-close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <button type="button" className="dk-chooser-item" onClick={() => onPick("standard")}>
          <div className="dk-chooser-item-top">
            <strong>Standard Message</strong>
          </div>
          <p>Can display text, then attachments, then embeds. If you aren&apos;t sure, choose this.</p>
        </button>
        <button type="button" className="dk-chooser-item" onClick={() => onPick("components")}>
          <div className="dk-chooser-item-top">
            <strong>Component-Based Message</strong>
            <span className="dk-badge">NEW</span>
          </div>
          <p>Can display text, media, files, and containers in any order. More customizable.</p>
        </button>
      </div>
    </div>
  );
}

function BlockEditor({ block, index, blocks, total, embedNames, onChange, onMove, onDuplicate, onRemove }) {
  const [open, setOpen] = useState(true);
  const [accessoryOpen, setAccessoryOpen] = useState(Boolean(block.thumbnail));

  const label =
    block.type === "media" ? "Media Gallery" :
    block.type === "separator" ? "Separator" :
    block.type === "row" ? "Row" :
    textBlockLabel(blocks, index);

  return (
    <div className="dk-block dk-block-nested">
      <div className="dk-block-head">
        <button type="button" className="dk-block-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? "▼" : "▶"} {label}
        </button>
        <div className="dk-block-tools">
          <IconBtn title="Move up" disabled={index === 0} onClick={() => onMove(-1)}>↑</IconBtn>
          <IconBtn title="Move down" disabled={index >= total - 1} onClick={() => onMove(1)}>↓</IconBtn>
          <IconBtn title="Duplicate" onClick={onDuplicate}>❐</IconBtn>
          <IconBtn title="Delete" onClick={onRemove}>×</IconBtn>
        </div>
      </div>
      {open ? (
        <div className="dk-block-body">
          {block.type === "text" ? (
            <>
              <div className="dh-field">
                <div className="dk-field-head">
                  <label className="dh-label">Content *</label>
                  <CharCount value={block.content} max={4000} />
                </div>
                <textarea
                  className="dh-input dh-textarea"
                  rows={5}
                  placeholder="Message text…"
                  value={block.content || ""}
                  onChange={(e) => onChange({ content: e.target.value })}
                />
              </div>
              <div className="dh-field dk-accessory-field">
                <label className="dh-label">Accessory</label>
                {block.thumbnail || accessoryOpen ? (
                  <input
                    className="dh-input"
                    placeholder="Thumbnail URL"
                    value={block.thumbnail || ""}
                    onChange={(e) => onChange({ thumbnail: e.target.value })}
                  />
                ) : (
                  <AddMenu
                    label="Add Accessory"
                    variant="gray"
                    items={[{ key: "thumbnail", label: "Thumbnail" }]}
                    onPick={() => setAccessoryOpen(true)}
                  />
                )}
              </div>
            </>
          ) : null}
          {block.type === "media" ? (
            <div className="dh-field">
              <label className="dh-label">Image / GIF URL</label>
              <input
                className="dh-input"
                placeholder="https://"
                value={block.url || ""}
                onChange={(e) => onChange({ url: e.target.value })}
              />
            </div>
          ) : null}
          {block.type === "separator" ? (
            <>
              <label className="dh-check">
                <input
                  type="checkbox"
                  checked={block.divider !== false}
                  onChange={(e) => onChange({ divider: e.target.checked })}
                />
                Divider
              </label>
              <div className="dh-field">
                <label className="dh-label">Spacing</label>
                <select
                  className="dh-input"
                  value={block.spacing === "large" ? "large" : "small"}
                  onChange={(e) => onChange({ spacing: e.target.value })}
                >
                  <option value="small">Small</option>
                  <option value="large">Large</option>
                </select>
              </div>
            </>
          ) : null}
          {block.type === "row" ? (
            <RowComponentsEditor
              components={block.components || []}
              embedNames={embedNames}
              onChange={(components) => onChange({ components })}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ContainerEditor({ form, embedNames, onPatch }) {
  const [open, setOpen] = useState(true);
  const [spoiler, setSpoiler] = useState(false);
  const blocks = form.blocks || [];

  function patchBlocks(next) {
    onPatch({ blocks: next });
  }

  function updateBlock(idx, patch) {
    const next = [...blocks];
    next[idx] = { ...next[idx], ...patch };
    patchBlocks(next);
  }

  function moveBlock(idx, dir) {
    const next = [...blocks];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    patchBlocks(next);
  }

  function duplicateBlock(idx) {
    const src = blocks[idx];
    const copy = { ...src, id: uid("b"), components: src.type === "row" ? [...(src.components || [])] : src.components };
    const next = [...blocks];
    next.splice(idx + 1, 0, copy);
    patchBlocks(next);
  }

  function removeBlock(idx) {
    patchBlocks(blocks.filter((_, i) => i !== idx));
  }

  function addBlock(type) {
    patchBlocks([...blocks, newBlock(type)]);
  }

  return (
    <div className="dk-container">
      <div className="dk-container-head">
        <button type="button" className="dk-block-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? "▼" : "▶"} Container 1
        </button>
        <div className="dk-block-tools">
          <IconBtn title="Move up" disabled>↑</IconBtn>
          <IconBtn title="Move down" disabled>↓</IconBtn>
          <IconBtn title="Duplicate" disabled>❐</IconBtn>
          <IconBtn title="Delete" disabled>×</IconBtn>
        </div>
      </div>
      {open ? (
        <div className="dk-container-body">
          <label className="dh-check dk-spoiler-check">
            <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />
            Mark as spoiler
          </label>
          <div className="dh-field">
            <label className="dh-label">Sidebar Color</label>
            <div className="dk-color-field">
              <input
                type="color"
                className="dh-color-swatch"
                value={`#${normalizeHex(form.color)}`}
                onChange={(e) => onPatch({ color: e.target.value.replace("#", "") })}
              />
              <input
                className="dh-input"
                placeholder="Click to Set"
                value={normalizeHex(form.color)}
                onChange={(e) => onPatch({ color: e.target.value })}
              />
            </div>
          </div>
          <div className="dk-container-blocks">
            {blocks.map((block, idx) => (
              <BlockEditor
                key={block.id || idx}
                block={block}
                index={idx}
                blocks={blocks}
                total={blocks.length}
                embedNames={embedNames}
                onChange={(patch) => updateBlock(idx, patch)}
                onMove={(dir) => moveBlock(idx, dir)}
                onDuplicate={() => duplicateBlock(idx)}
                onRemove={() => removeBlock(idx)}
              />
            ))}
          </div>
          <AddMenu
            label="Add"
            menuUp
            items={CONTAINER_BLOCK_TYPES}
            onPick={addBlock}
          />
        </div>
      ) : null}
    </div>
  );
}

function MessageEditor({ form, embedNames, onPatch, onDelete }) {
  const [open, setOpen] = useState(true);
  const [linkOpen, setLinkOpen] = useState(false);
  const [threadName, setThreadName] = useState("");
  const [threadId, setThreadId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const attachmentCount = form.mode === "standard" && form.mediaUrl ? 1 : 0;

  return (
    <div className="dk-msg">
      <div className="dk-msg-head">
        <button type="button" className="dk-msg-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? "▼" : "▶"} Message 1
        </button>
        <div className="dk-msg-tools">
          <IconBtn title="Move up" disabled>↑</IconBtn>
          <IconBtn title="Move down" disabled>↓</IconBtn>
          <IconBtn title="Duplicate" disabled>❐</IconBtn>
          <IconBtn title="Rename" disabled>Aa</IconBtn>
          <IconBtn title="Delete message" onClick={onDelete}>×</IconBtn>
        </div>
      </div>
      {open ? (
        <div className="dk-msg-body">
          {form.mode === "standard" ? (
            <div className="dh-field">
              <div className="dk-field-head">
                <label className="dh-label">Content</label>
                <CharCount value={form.content} max={2000} />
              </div>
              <textarea
                className="dh-input dh-textarea"
                rows={6}
                placeholder="Message content…"
                value={form.content || ""}
                onChange={(e) => onPatch({ content: e.target.value })}
              />
            </div>
          ) : null}

          <CollapsibleStub label="Thread">
            <p className="dk-stub-hint">Optional thread name or ID for posting into a thread.</p>
            <div className="dh-field">
              <div className="dk-field-head">
                <label className="dh-label">Forum Thread Name</label>
                <CharCount value={threadName} max={100} />
              </div>
              <input
                className="dh-input"
                value={threadName}
                maxLength={100}
                onChange={(e) => setThreadName(e.target.value)}
              />
            </div>
            <div className="dh-field">
              <div className="dk-field-head">
                <label className="dh-label">Thread ID</label>
                <CharCount value={threadId} max={30} />
              </div>
              <input
                className="dh-input"
                value={threadId}
                maxLength={30}
                onChange={(e) => setThreadId(e.target.value)}
              />
            </div>
          </CollapsibleStub>

          <CollapsibleStub label="Profile">
            <div className="dh-field">
              <div className="dk-field-head">
                <label className="dh-label">Name</label>
                <CharCount value={profileName} max={80} />
              </div>
              <input
                className="dh-input"
                value={profileName}
                maxLength={80}
                onChange={(e) => setProfileName(e.target.value)}
              />
            </div>
            <div className="dh-field">
              <label className="dh-label">Avatar URL</label>
              <input
                className="dh-input"
                placeholder="https://"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
              />
            </div>
          </CollapsibleStub>

          <CollapsibleStub label={`Attachments (${attachmentCount}/10)`} defaultOpen={attachmentCount > 0}>
            <div className="dk-attach-actions">
              <button type="button" className="dk-btn dk-btn-blurple" disabled>Add File</button>
              <button type="button" className="dk-btn dk-btn-gray" disabled>Paste File</button>
            </div>
            {form.mode === "standard" ? (
              <div className="dh-field" style={{ marginTop: 10 }}>
                <label className="dh-label">Media URL</label>
                <input
                  className="dh-input"
                  placeholder="https:// (optional image or GIF)"
                  value={form.mediaUrl || ""}
                  onChange={(e) => onPatch({ mediaUrl: e.target.value })}
                />
              </div>
            ) : (
              <p className="dk-stub-hint">File uploads are not wired yet — use Media Gallery blocks for images.</p>
            )}
          </CollapsibleStub>

          {form.mode === "components" ? (
            <ContainerEditor form={form} embedNames={embedNames} onPatch={onPatch} />
          ) : null}

          <div className="dk-msg-footer">
            {form.mode === "components" ? (
              <AddMenu
                label="Add"
                menuUp
                items={[
                  { type: "text", label: "Content" },
                  { type: "media", label: "Media Gallery" },
                  { type: "separator", label: "Separator" },
                  { type: "row", label: "Row" },
                ]}
                onPick={(type) => onPatch({ blocks: [...(form.blocks || []), newBlock(type)] })}
              />
            ) : (
              <AddMenu
                label="Add"
                variant="gray"
                menuUp
                items={[
                  { key: "embed", label: "Add Embed" },
                  { key: "components", label: "Add Components" },
                ]}
                onPick={(key) => {
                  if (key === "components") onPatch({ mode: "components", blocks: form.blocks?.length ? form.blocks : [newBlock("text")] });
                }}
              />
            )}
            <button type="button" className="dk-btn dk-btn-gray" onClick={() => setLinkOpen(true)}>Set Link</button>
            <AddMenu
              label="Options"
              variant="gray"
              menuUp
              items={[
                { key: "flags", label: "Flags" },
                { key: "mentions", label: "Allowed Mentions" },
                { key: "json", label: "JSON Editor" },
                { key: "code", label: "Code Generator" },
                { key: "copy", label: "Copy Query Data" },
              ]}
              onPick={() => {}}
            />
          </div>
        </div>
      ) : null}

      {linkOpen ? (
        <div className="dk-chooser-overlay" onClick={() => setLinkOpen(false)} role="presentation">
          <div className="dk-link-modal" role="dialog" aria-modal="true" aria-label="Set Message Link" onClick={(e) => e.stopPropagation()}>
            <header className="dk-chooser-head">
              <h3>Set Message Link</h3>
              <button type="button" className="dk-chooser-close" onClick={() => setLinkOpen(false)} aria-label="Close">×</button>
            </header>
            <div className="dk-link-body">
              <div className="dk-link-info">
                <strong>What is this?</strong>
                <p>Paste a Discord message link to edit an existing posted message. Right-click a message in Discord and choose Copy Message Link.</p>
              </div>
              <div className="dh-field">
                <label className="dh-label">Message Link</label>
                <input className="dh-input" placeholder="https://discord.com/channels/.../.../..." />
              </div>
              <div className="dk-link-actions">
                <button type="button" className="dk-btn dk-btn-blurple" onClick={() => setLinkOpen(false)}>Set Message Link</button>
                <button type="button" className="dk-btn dk-btn-gray" onClick={() => setLinkOpen(false)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function EmbedsTab({ guildId, channels, onError, onNotice }) {
  const [embeds, setEmbeds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingName, setEditingName] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [sendChannelId, setSendChannelId] = useState("");
  const [picker, setPicker] = useState(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [listQuery, setListQuery] = useState("");
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");

  const embedNames = useMemo(() => embeds.map((e) => e.name).filter(Boolean), [embeds]);
  const filteredEmbeds = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return embeds;
    return embeds.filter((embed) => {
      const hay = `${embed.name || ""} ${embed.title || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [embeds, listQuery]);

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
    setForm({ ...EMPTY });
    setSendChannelId("");
  }, [guildId]);

  function patch(updates) {
    setForm((prev) => ({ ...prev, ...updates }));
  }

  function startNew() {
    setEditingName(null);
    setForm({ ...EMPTY });
    setSendChannelId("");
  }

  function selectEmbed(embed) {
    setEditingName(embed.name);
    setForm(hydrateForm(embed));
    setSendChannelId(embed.channelId || "");
  }

  function pickMessageType(mode) {
    setChooserOpen(false);
    patch({
      hasMessage: true,
      mode,
      content: "",
      mediaUrl: "",
      // Match Discohook: new component messages start with Container → empty Text
      blocks: mode === "components" ? [newBlock("text")] : [],
    });
  }

  function removeMessage() {
    patch({ hasMessage: false, mode: "components", content: "", mediaUrl: "", blocks: [] });
  }

  async function saveEmbed() {
    if (!form.name.trim()) {
      onError("Enter an embed name before saving.");
      return;
    }
    setSaving(true);
    try {
      const payload = buildSavePayload(form);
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

  const channelLabel = sendChannelId
    ? `#${channels.find((c) => c.id === sendChannelId)?.name || sendChannelId}`
    : "";

  return (
    <div className="dk-shell">
      <aside className="dk-sidebar">
        <div className="dk-sidebar-top">
          <div className="dk-sidebar-head">
            <strong>Embeds</strong>
            <button className="dk-toolbar-btn" type="button" onClick={startNew}>New</button>
          </div>
          <input
            className="dh-input dk-sidebar-search"
            placeholder="Search embeds…"
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
          />
        </div>
        <div className="dk-list">
          {loading ? <p className="dk-list-empty">Loading…</p> : null}
          {!loading && filteredEmbeds.length === 0 ? (
            <p className="dk-list-empty">No embeds yet.</p>
          ) : null}
          {filteredEmbeds.map((embed) => (
            <button
              key={embed.name}
              type="button"
              className={`dk-list-item ${editingName === embed.name ? "on" : ""}`}
              onClick={() => selectEmbed(embed)}
            >
              <span>{embed.title || embed.name}</span>
              <small>{embed.name}</small>
            </button>
          ))}
        </div>
      </aside>

      <div className="dk-workspace">
        <div className="dk-toolbar">
          <div className="dk-toolbar-left">
            <button
              className="dk-toolbar-btn dk-toolbar-btn-primary"
              type="button"
              onClick={() => setWebhookOpen(true)}
            >
              {webhookUrl ? "Webhook set" : "Webhook"}
            </button>
            <div className="dh-field dk-name-field">
              <input
                className="dh-input"
                placeholder="embed-name"
                value={form.name}
                disabled={Boolean(editingName)}
                onChange={(e) => patch({ name: e.target.value })}
                aria-label="Embed name"
              />
            </div>
            <PickerField
              label=""
              placeholder="Channel"
              value={channelLabel}
              onClick={() => setPicker({ kind: "channel" })}
            />
          </div>
          <div className="dk-toolbar-actions">
            {editingName ? (
              <button className="dk-toolbar-btn" type="button" onClick={deleteEmbed}>Delete</button>
            ) : null}
            <button className="dk-toolbar-btn" type="button" disabled={!editingName || !form.messageId} onClick={refreshEmbed}>
              Refresh
            </button>
            <button className="dk-toolbar-btn" type="button" disabled={sending || !editingName} onClick={sendEmbed}>
              {sending ? "Sending…" : "Send"}
            </button>
            <button className="dk-toolbar-btn dk-toolbar-btn-primary" type="button" disabled={saving} onClick={saveEmbed}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        {form.channelId ? (
          <p className="dk-live-hint sub">
            Live in #{channels.find((c) => c.id === form.channelId)?.name || form.channelId}
          </p>
        ) : null}

        <div className="dk-editor-scroll">
          {!form.hasMessage ? (
            <button type="button" className="dk-add-msg dk-add-msg-full" onClick={() => setChooserOpen(true)}>
              Add Message
            </button>
          ) : (
            <div className="dk-editor-stack">
              <MessageEditor form={form} embedNames={embedNames} onPatch={patch} onDelete={removeMessage} />
              <button type="button" className="dk-add-msg dk-add-msg-full" onClick={() => setChooserOpen(true)}>
                Add Message
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="dk-preview" aria-label="Live Discord preview">
        <EmbedPreview form={form} />
      </div>

      <MessageChooser open={chooserOpen} onClose={() => setChooserOpen(false)} onPick={pickMessageType} />

      {webhookOpen ? (
        <div className="dk-chooser-overlay" onClick={() => setWebhookOpen(false)} role="presentation">
          <div className="dk-link-modal" role="dialog" aria-modal="true" aria-label="Webhook" onClick={(e) => e.stopPropagation()}>
            <header className="dk-chooser-head">
              <h3>Webhook</h3>
              <button type="button" className="dk-chooser-close" onClick={() => setWebhookOpen(false)} aria-label="Close">×</button>
            </header>
            <div className="dk-link-body">
              <div className="dk-link-info">
                <strong>Add a Discord webhook</strong>
                <p>Paste a channel webhook URL to use when sending. You can still send through the bot channel picker.</p>
              </div>
              <div className="dh-field">
                <label className="dh-label">Webhook URL</label>
                <input
                  className="dh-input"
                  placeholder="https://discord.com/api/webhooks/…"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
              </div>
              <div className="dk-link-actions">
                <button
                  type="button"
                  className="dk-btn dk-btn-gray"
                  onClick={() => {
                    setWebhookUrl("");
                    setWebhookOpen(false);
                  }}
                >
                  Clear
                </button>
                <button type="button" className="dk-btn dk-btn-blurple" onClick={() => setWebhookOpen(false)}>
                  Save Webhook
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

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
