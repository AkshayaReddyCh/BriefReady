import { useMemo, useState } from "react";
import { Check, Maximize2, X, ExternalLink, Sparkles, Columns2 } from "lucide-react";
import {
  CURATED_REFERENCES,
  REFERENCE_CATEGORIES,
  findReference,
  recommendReferences,
  type LocalDesignReference,
  type RefCategory,
} from "./referenceLibrary";
import { ReferencePreview } from "./ReferencePreview";
import type {
  DesignChoice,
  DesignPreferences,
  DesignRefPick,
  DesignState,
} from "@/services/workflow";

const INTENT_OPTIONS = [
  "I want my website to look similar to this.",
  "I like certain parts of this design.",
  "I like this design, but want some changes.",
];

const ELEMENT_PREFERENCES = [
  "Overall appearance",
  "Homepage layout",
  "Colors",
  "Navigation",
  "Images",
  "Typography",
  "Animations",
];

function safeUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function DesignGallery({
  mode,
  source = "",
  domain = "",
  offeredIds,
  selectedPicks,
  onChangePicks,
  preferences,
  onChangePreferences,
  designState,
  backendAvailable,
  onOffer,
  onSkip,
  onPropose,
  onVote,
  onInviteApproval,
  busy = false,
}: {
  mode: "freelancer" | "client" | "review";
  source?: string;
  domain?: string;
  offeredIds?: DesignRefPick[];
  selectedPicks: DesignRefPick[];
  onChangePicks: (next: DesignRefPick[]) => void;
  preferences?: DesignPreferences;
  onChangePreferences?: (next: DesignPreferences) => void;
  designState?: DesignState | null;
  backendAvailable?: boolean;
  onOffer?: (refs: DesignRefPick[]) => Promise<void>;
  onSkip?: () => Promise<void>;
  onPropose?: (direction: string, refs: DesignRefPick[], feasibility: string) => Promise<void>;
  onVote?: (action: "approve" | "reject", reason?: string) => Promise<void>;
  onInviteApproval?: (recipient?: string) => Promise<void>;
  busy?: boolean;
}) {
  const recommended = useMemo(
    () => recommendReferences(source, domain),
    [source, domain],
  );

  const [categoryFilter, setCategoryFilter] = useState<RefCategory | "all" | "recommended">(
    mode === "client" ? "all" : "recommended",
  );
  const [enlarged, setEnlarged] = useState<LocalDesignReference | null>(null);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [compareOpen, setCompareOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const [direction, setDirection] = useState(designState?.proposal?.direction ?? "");
  const [feasibility, setFeasibility] = useState(designState?.proposal?.feasibility ?? "");
  const [rejectReason, setRejectReason] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");

  const pool = useMemo(() => {
    if (mode === "client" && offeredIds && offeredIds.length > 0) {
      const mapped = offeredIds
        .map((p) => findReference(p.id))
        .filter((x): x is LocalDesignReference => !!x);
      return mapped.length > 0 ? mapped : recommended.references;
    }
    if (categoryFilter === "recommended") return recommended.references;
    if (categoryFilter === "all") return CURATED_REFERENCES;
    return CURATED_REFERENCES.filter((r) => r.categories.includes(categoryFilter));
  }, [mode, offeredIds, categoryFilter, recommended]);

  const isSelected = (id: string) => selectedPicks.some((p) => p.id === id);

  function togglePick(ref: LocalDesignReference) {
    const next = isSelected(ref.id)
      ? selectedPicks.filter((p) => p.id !== ref.id)
      : [...selectedPicks, { id: ref.id, version: ref.version }];
    onChangePicks(next);
    if (onChangePreferences && preferences) {
      onChangePreferences({
        ...preferences,
        choice: next.length > 0 ? "selected" : "undecided",
        references: next,
      });
    }
  }

  function chooseSpecial(choice: Exclude<DesignChoice, "selected">) {
    onChangePicks([]);
    if (onChangePreferences) {
      onChangePreferences({
        ...(preferences ?? { choice, references: [] }),
        choice,
        references: [],
      });
    }
  }

  function addReferenceUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!safeUrl(trimmed)) {
      setUrlError("Enter a valid https:// or http:// website link without credentials.");
      return;
    }
    const existing = preferences?.urls ?? [];
    if (existing.length >= 5) {
      setUrlError("You can add up to 5 reference website links.");
      return;
    }
    setUrlError("");
    onChangePreferences?.({
      ...(preferences ?? { choice: selectedPicks.length ? "selected" : "undecided", references: selectedPicks }),
      urls: [...existing, trimmed],
    });
    setUrlInput("");
  }

  const activeChoice = preferences?.choice ?? (selectedPicks.length > 0 ? "selected" : "undecided");
  const compareItems = selectedPicks
    .map((p) => findReference(p.id))
    .filter((x): x is LocalDesignReference => !!x)
    .slice(0, 3);

  return (
    <section aria-label="Design Alignment Studio">
      {backendAvailable === false && (
        <div className="studio-banner" role="status">
          <strong>Design preview mode (unsaved):</strong> The visual alignment backend service
          is awaiting Stage 7A deployment. You can browse, enlarge and compare complete website
          references here, and live saving will activate automatically once deployed.
        </div>
      )}

      {mode !== "review" && (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 12,
            }}
          >
            <div>
              <p className="studio-eyebrow" style={{ marginBottom: 4 }}>
                {mode === "client" ? "Look and feel" : "Design Alignment Studio"}
              </p>
              <h3 style={{ font: '600 clamp(24px,2.5vw,32px)/1.18 var(--serif)', margin: 0 }}>
                {mode === "client"
                  ? "Show us websites that feel right to you"
                  : "Curated website references for this project"}
              </h3>
              <p style={{ margin: "6px 0 0", color: "#5b382f", fontSize: "0.95rem", maxWidth: 680 }}>
                {mode === "client"
                  ? "Pick one or more complete designs you like — no need to worry about color codes or fonts."
                  : recommended.fallback
                    ? "General website references (no exact domain match found). Browse any category to tailor your offer."
                    : `Recommended for your ${recommended.category} project. Never preselected as client choices.`}
              </p>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {selectedPicks.length >= 2 && (
                <button
                  type="button"
                  className="studio-btn"
                  onClick={() => setCompareOpen(true)}
                >
                  <Columns2 size={16} /> Compare ({selectedPicks.length})
                </button>
              )}
              {mode === "freelancer" && onSkip && backendAvailable !== false && (
                <button
                  type="button"
                  className="studio-btn studio-btn-ghost"
                  disabled={busy}
                  onClick={() => void onSkip()}
                >
                  Skip (nonvisual project)
                </button>
              )}
            </div>
          </div>

          {!(mode === "client" && offeredIds && offeredIds.length > 0) && (
            <div className="filter-strip" role="tablist" aria-label="Reference categories">
              <button
                type="button"
                className="filter-chip"
                aria-pressed={categoryFilter === "recommended"}
                onClick={() => setCategoryFilter("recommended")}
              >
                <Sparkles size={14} /> Recommended
              </button>
              {REFERENCE_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className="filter-chip"
                  aria-pressed={categoryFilter === c.key}
                  onClick={() => setCategoryFilter(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          <div className="ds-gallery">
            {pool.map((ref) => {
              const selected = isSelected(ref.id);
              return (
                <article
                  key={ref.id}
                  className={`ds-card ${selected ? "ds-card-selected" : ""}`}
                >
                  <ReferencePreview reference={ref} size="card" />
                  <div className="ds-card-body">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <h4 className="ds-card-title">{ref.name}</h4>
                      <span
                        style={{
                          fontSize: "0.78rem",
                          color: "#6b4136",
                          fontWeight: 600,
                        }}
                      >
                        {ref.tags[0]}
                      </span>
                    </div>
                    <p className="ds-card-desc">{ref.description}</p>
                    <div className="ds-card-actions">
                      <button
                        type="button"
                        className={`studio-btn ${selected ? "studio-btn-primary" : ""}`}
                        style={{ flex: 1 }}
                        aria-pressed={selected}
                        onClick={() => togglePick(ref)}
                      >
                        {selected && <Check size={15} />}
                        {selected ? "Selected" : "Select"}
                      </button>
                      <button
                        type="button"
                        className="studio-btn"
                        aria-label={`Preview ${ref.name} larger`}
                        onClick={() => setEnlarged(ref)}
                      >
                        <Maximize2 size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Client Preference Interaction */}
      {mode === "client" && onChangePreferences && (
        <div
          style={{
            borderTop: "1px solid var(--line)",
            paddingTop: 22,
            display: "grid",
            gap: 18,
            maxWidth: 780,
          }}
        >
          <div>
            <p className="doc-col-label">Or choose another option</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(
                [
                  ["none", "None of these"],
                  ["undecided", "Not decided yet"],
                  ["recommend", "Recommend for me"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`studio-btn ${activeChoice === key ? "studio-btn-primary" : ""}`}
                  aria-pressed={activeChoice === key}
                  onClick={() => chooseSpecial(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {selectedPicks.length > 0 && (
            <>
              <div>
                <p className="doc-col-label">How close should your site feel?</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {INTENT_OPTIONS.map((opt) => (
                    <label
                      key={opt}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        cursor: "pointer",
                        fontSize: "0.96rem",
                      }}
                    >
                      <input
                        type="radio"
                        name="design-intent"
                        checked={preferences?.overall === opt}
                        onChange={() =>
                          onChangePreferences({
                            ...(preferences ?? { choice: "selected", references: selectedPicks }),
                            choice: "selected",
                            references: selectedPicks,
                            overall: opt,
                          })
                        }
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="doc-col-label">Optional: what do you like most?</p>
                <div className="filter-strip" style={{ marginTop: 4 }}>
                  {ELEMENT_PREFERENCES.map((el) => {
                    const liked = preferences?.liked ?? [];
                    const on = liked.includes(el);
                    return (
                      <button
                        key={el}
                        type="button"
                        className="filter-chip"
                        aria-pressed={on}
                        onClick={() =>
                          onChangePreferences({
                            ...(preferences ?? { choice: "selected", references: selectedPicks }),
                            liked: on ? liked.filter((x) => x !== el) : [...liked, el],
                          })
                        }
                      >
                        {el}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
            Changes or elements you want to avoid (optional)
            <textarea
              rows={3}
              maxLength={2000}
              value={preferences?.changes ?? ""}
              placeholder="e.g. Keep the warm feel, make the menu bigger, skip dark backgrounds."
              onChange={(e) =>
                onChangePreferences({
                  ...(preferences ?? { choice: activeChoice, references: selectedPicks }),
                  changes: e.target.value,
                })
              }
            />
          </label>

          <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
            Additional comments (optional)
            <textarea
              rows={2}
              maxLength={2000}
              value={preferences?.comments ?? ""}
              placeholder="Share any inspiration or brand context."
              onChange={(e) =>
                onChangePreferences({
                  ...(preferences ?? { choice: activeChoice, references: selectedPicks }),
                  comments: e.target.value,
                })
              }
            />
          </label>

          <div>
            <p className="doc-col-label">Share your own reference website link (optional)</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                type="url"
                placeholder="https://example.org"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                style={{ flex: "1 1 240px", minHeight: 44 }}
              />
              <button type="button" className="studio-btn" onClick={addReferenceUrl}>
                Add link
              </button>
            </div>
            {urlError && <p role="alert">{urlError}</p>}
            {(preferences?.urls ?? []).length > 0 && (
              <ul style={{ margin: "10px 0 0 18px" }}>
                {(preferences?.urls ?? []).map((u) => (
                  <li key={u} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <a href={u} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} /> {u}
                    </a>
                    <button
                      type="button"
                      className="studio-btn studio-btn-ghost"
                      aria-label={`Remove ${u}`}
                      onClick={() =>
                        onChangePreferences({
                          ...(preferences ?? { choice: activeChoice, references: selectedPicks }),
                          urls: (preferences?.urls ?? []).filter((x) => x !== u),
                        })
                      }
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Freelancer offer action */}
      {mode === "freelancer" && onOffer && backendAvailable !== false && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            paddingTop: 18,
            borderTop: "1px solid var(--line)",
          }}
        >
          <span style={{ color: "#5b382f", fontSize: "0.9375rem" }}>
            {selectedPicks.length === 0
              ? "Select up to 12 website references to include in your client questionnaire."
              : `${selectedPicks.length} reference${selectedPicks.length === 1 ? "" : "s"} selected to offer to the client.`}
          </span>
          <button
            type="button"
            className="studio-btn studio-btn-primary"
            disabled={busy}
            onClick={() => void onOffer(selectedPicks)}
          >
            Include in questionnaire offer
          </button>
        </div>
      )}

      {/* Visual Direction Review & Two-Sided Approval */}
      {mode === "review" && (
        <div style={{ display: "grid", gap: 24 }}>
          {designState?.preferences ? (
            <div style={{ paddingBottom: 20, borderBottom: "1px solid var(--line)" }}>
              <p className="doc-col-label">Client visual preferences</p>
              <p style={{ margin: "0 0 12px" }}>
                <strong>Choice:</strong> {designState.preferences.choice}
                {designState.preferences.overall ? ` · ${designState.preferences.overall}` : ""}
              </p>
              {designState.preferences.references.length > 0 && (
                <div className="ds-gallery" style={{ marginTop: 8 }}>
                  {designState.preferences.references.map((pick) => {
                    const ref = findReference(pick.id);
                    if (!ref) return <div key={pick.id}>{pick.id}</div>;
                    return (
                      <div key={pick.id} className="ds-card">
                        <ReferencePreview reference={ref} size="thumb" />
                        <div className="ds-card-body">
                          <strong>{ref.name}</strong>
                          <span style={{ fontSize: "0.85rem", color: "#5b382f" }}>
                            {ref.tags[0]}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {designState.preferences.liked && designState.preferences.liked.length > 0 && (
                <p><strong>Liked:</strong> {designState.preferences.liked.join(", ")}</p>
              )}
              {designState.preferences.changes && (
                <p dir="auto"><strong>Requested changes:</strong> {designState.preferences.changes}</p>
              )}
              {designState.preferences.comments && (
                <p dir="auto"><strong>Client notes:</strong> {designState.preferences.comments}</p>
              )}
              {designState.preferences.urls && designState.preferences.urls.length > 0 && (
                <p>
                  <strong>Client links:</strong>{" "}
                  {designState.preferences.urls.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer" style={{ marginRight: 10 }}>
                      {u}
                    </a>
                  ))}
                </p>
              )}
            </div>
          ) : (
            <p style={{ color: "#5b382f" }}>
              No saved client visual preferences yet. Share website references through Clarify
              so the client can choose what feels right.
            </p>
          )}

          {designState?.proposal && (
            <div style={{ paddingBottom: 20, borderBottom: "1px solid var(--line)" }}>
              <p className="doc-col-label">
                Proposed visual direction · Revision {designState.proposal.revision}
              </p>
              <p dir="auto" style={{ fontSize: "1.05rem" }}>{designState.proposal.direction}</p>
              {designState.proposal.feasibility && (
                <p style={{ color: "#5b382f", fontSize: "0.9rem" }}>
                  <strong>Private feasibility note:</strong> {designState.proposal.feasibility}
                </p>
              )}
              <p style={{ fontSize: "0.9rem", color: "#5b382f" }}>
                Freelancer: <strong>{designState.proposal.votes.freelancer ?? "Pending"}</strong> ·
                Client: <strong>{designState.proposal.votes.client ?? "Pending"}</strong>
              </p>
              {onVote && backendAvailable !== false && designState.status !== "agreed" && (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                  <button
                    type="button"
                    className="studio-btn studio-btn-primary"
                    disabled={busy}
                    onClick={() => void onVote("approve")}
                  >
                    Approve revision {designState.proposal.revision}
                  </button>
                  <input
                    type="text"
                    placeholder="Reason if requesting changes"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    style={{ minHeight: 44, flex: "1 1 220px" }}
                  />
                  <button
                    type="button"
                    className="studio-btn"
                    disabled={busy || !rejectReason.trim()}
                    onClick={() => void onVote("reject", rejectReason.trim())}
                  >
                    Request changes
                  </button>
                </div>
              )}
              {onInviteApproval && backendAvailable !== false && designState.status !== "agreed" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                  <input
                    type="email"
                    placeholder="Client email (guest projects only)"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    style={{ minHeight: 44, flex: "1 1 220px" }}
                  />
                  <button
                    type="button"
                    className="studio-btn"
                    disabled={busy}
                    onClick={() => void onInviteApproval(inviteEmail.trim() || undefined)}
                  >
                    Email client approval link
                  </button>
                </div>
              )}
            </div>
          )}

          {onPropose && backendAvailable !== false && (
            <div style={{ display: "grid", gap: 12, maxWidth: 720 }}>
              <p className="doc-col-label">
                {designState?.proposal
                  ? "Propose revised visual direction (requires fresh approvals)"
                  : "Propose visual direction"}
              </p>
              <textarea
                rows={3}
                placeholder="Describe the agreed look, layout hierarchy and adaptations based on the client's selections."
                value={direction}
                onChange={(e) => setDirection(e.target.value)}
              />
              <textarea
                rows={2}
                placeholder="Private feasibility note (not shared with client)"
                value={feasibility}
                onChange={(e) => setFeasibility(e.target.value)}
              />
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                disabled={busy || !direction.trim()}
                onClick={() => void onPropose(direction.trim(), selectedPicks, feasibility.trim())}
              >
                Save visual proposal
              </button>
            </div>
          )}
        </div>
      )}

      {/* Enlarged preview modal */}
      {enlarged && (
        <div
          className="ds-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ds-enlarged-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEnlarged(null);
          }}
        >
          <div className="ds-modal">
            <div className="drawer-header">
              <div>
                <p className="studio-eyebrow" style={{ marginBottom: 4 }}>
                  {enlarged.tags.join(" · ")}
                </p>
                <h3 id="ds-enlarged-title">{enlarged.name}</h3>
              </div>
              <button
                type="button"
                className="studio-btn studio-btn-ghost"
                aria-label="Close preview"
                onClick={() => setEnlarged(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="ds-modal-body">
              <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <button
                  type="button"
                  className={`filter-chip`}
                  aria-pressed={previewViewport === "desktop"}
                  onClick={() => setPreviewViewport("desktop")}
                >
                  Desktop preview
                </button>
                <button
                  type="button"
                  className={`filter-chip`}
                  aria-pressed={previewViewport === "mobile"}
                  onClick={() => setPreviewViewport("mobile")}
                >
                  Mobile preview
                </button>
              </div>
              <ReferencePreview reference={enlarged} size="large" viewport={previewViewport} />
              <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                <div>
                  <p style={{ margin: "0 0 6px" }}>{enlarged.description}</p>
                  <p style={{ margin: 0, fontSize: "0.875rem", color: "#5b382f" }}>
                    Key characteristics: {enlarged.characteristics.join(" · ")} · Source:{" "}
                    {enlarged.source}
                  </p>
                  <p style={{ margin: "6px 0 0", fontSize: "0.8125rem", color: "#6b4136" }}>
                    A selected reference guides direction — it is not a promise of pixel-perfect reproduction.
                  </p>
                </div>
                <button
                  type="button"
                  className={`studio-btn ${isSelected(enlarged.id) ? "" : "studio-btn-primary"}`}
                  style={{ flexShrink: 0, whiteSpace: "nowrap", alignSelf: "flex-start" }}
                  onClick={() => togglePick(enlarged)}
                >
                  {isSelected(enlarged.id) ? "Deselect" : "Select this direction"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-side comparison modal */}
      {compareOpen && (
        <div
          className="ds-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ds-compare-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCompareOpen(false);
          }}
        >
          <div className="ds-modal">
            <div className="drawer-header">
              <h3 id="ds-compare-title">Compare selected references</h3>
              <button
                type="button"
                className="studio-btn studio-btn-ghost"
                aria-label="Close comparison"
                onClick={() => setCompareOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="ds-modal-body">
              <div className="ds-compare-grid">
                {compareItems.map((ref) => (
                  <div key={ref.id} className="ds-card">
                    <ReferencePreview reference={ref} size="card" />
                    <div className="ds-card-body">
                      <h4 className="ds-card-title">{ref.name}</h4>
                      <span style={{ fontSize: "0.8125rem", color: "#6b4136", fontWeight: 600 }}>
                        {ref.tags.join(" · ")}
                      </span>
                      <p className="ds-card-desc">{ref.description}</p>
                      <p style={{ fontSize: "0.85rem", margin: 0 }}>
                        {ref.characteristics.join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
