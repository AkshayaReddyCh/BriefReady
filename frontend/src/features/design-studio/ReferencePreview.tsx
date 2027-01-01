import type { LocalDesignReference } from "./referenceLibrary";
import bakeryHero from "@/assets/references/bakery-hero.jpg";
import clinicHero from "@/assets/references/clinic-hero.jpg";
import maisonHero from "@/assets/references/maison-hero.jpg";

function HeroArtwork({
  scene,
  palette,
}: {
  scene: LocalDesignReference["visualScene"];
  palette: LocalDesignReference["palette"];
}) {
  // Original layered editorial compositions for the 7 canonical references
  switch (scene) {
    case "bakery":
      return (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            borderRadius: 10,
            overflow: "hidden",
            boxShadow: "0 12px 24px rgba(24,12,6,0.14)",
          }}
        >
          <img
            src={bakeryHero}
            alt="Artisan sourdough, croissants and celebration cake"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
          <div
            style={{
              position: "absolute",
              left: 10,
              bottom: 10,
              padding: "4px 10px",
              borderRadius: 999,
              background: "rgba(255,250,242,0.92)",
              color: "#2b1910",
              fontSize: 8.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
            }}
          >
            FRESH AT 5 AM
          </div>
        </div>
      );
    case "clinic":
      return (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            borderRadius: 10,
            overflow: "hidden",
            boxShadow: "0 12px 24px rgba(18,48,51,0.14)",
          }}
        >
          <img
            src={clinicHero}
            alt="Calm modern healthcare clinic reception"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
          <div
            style={{
              position: "absolute",
              left: 10,
              bottom: 10,
              padding: "4px 10px",
              borderRadius: 999,
              background: "rgba(255,255,255,0.92)",
              color: "#123033",
              fontSize: 8.5,
              fontWeight: 700,
            }}
          >
            Next slot · 11:30 AM
          </div>
        </div>
      );
    case "jewelry":
      return (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            borderRadius: 10,
            overflow: "hidden",
            boxShadow: "0 12px 24px rgba(27,25,21,0.14)",
          }}
        >
          <img
            src={maisonHero}
            alt="Sculpted 18k gold cuff bracelet on travertine stone"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        </div>
      );
    case "fashion":
      return (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            borderRadius: 10,
            overflow: "hidden",
            background: "linear-gradient(145deg, #e8e2da 0%, #c8bdb0 100%)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            gap: 10,
            padding: 14,
          }}
        >
          <div
            style={{
              width: "32%",
              height: "52%",
              borderRadius: "8px 8px 4px 4px",
              background: "linear-gradient(180deg, #273752, #182235)",
              boxShadow: "0 12px 24px rgba(0,0,0,0.16)",
            }}
          />
          <div
            style={{
              width: "40%",
              height: "66%",
              borderRadius: "10px",
              background: "linear-gradient(180deg, #b84a39, #7d2f23)",
              boxShadow: "0 16px 28px rgba(0,0,0,0.18)",
            }}
          />
        </div>
      );
    case "analytics":
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: 10,
            background: "#ffffff",
            border: `1px solid ${palette.border}`,
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            boxShadow: "0 10px 24px rgba(18,33,51,0.08)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 9, fontWeight: 700, color: palette.ink }}>Weekly Activity</span>
            <span style={{ fontSize: 8, color: palette.accent, fontWeight: 700 }}>+14%</span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, flex: 1 }}>
            {[38, 62, 48, 82, 68, 92, 74].map((h, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: `${h}%`,
                  borderRadius: "4px 4px 0 0",
                  background: i === 5 ? palette.accent : `${palette.accent}38`,
                }}
              />
            ))}
          </div>
        </div>
      );
    default:
      return (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            borderRadius: 10,
            overflow: "hidden",
            background:
              scene === "studio"
                ? "linear-gradient(135deg, #3952d6 0%, #e85d3f 65%, #f7b754 100%)"
                : "linear-gradient(145deg, #e7dfd3 0%, #c1b3a0 100%)",
            display: "flex",
            alignItems: "flex-end",
            padding: 12,
          }}
        >
          <div
            style={{
              width: "52%",
              height: "70%",
              background: "rgba(255,255,255,0.22)",
              backdropFilter: "blur(6px)",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.35)",
              marginRight: -6,
            }}
          />
          <div
            style={{
              position: "relative",
              zIndex: 1,
              width: "60%",
              height: "54%",
              background: "rgba(255,255,255,0.88)",
              borderRadius: 8,
              padding: 10,
              boxShadow: "0 12px 24px rgba(0,0,0,0.16)",
              color: "#1b1a18",
              fontSize: 8.5,
              fontWeight: 700,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <span>Featured</span>
            <span style={{ fontSize: 12 }}>2026</span>
          </div>
        </div>
      );
  }
}

/**
 * Isolated, complete, art-directed miniature website preview.
 * Uses the reference's own visual identity inside an isolated browser frame.
 */
export function ReferencePreview({
  reference,
  size = "card",
  viewport = "desktop",
}: {
  reference: LocalDesignReference;
  size?: "card" | "large" | "thumb";
  viewport?: "desktop" | "mobile";
}) {
  const { palette } = reference;
  const headingFont =
    reference.fontStyle === "serif"
      ? '"Cormorant Garamond Variable", Georgia, serif'
      : reference.fontStyle === "mono"
        ? "ui-monospace, SFMono-Regular, monospace"
        : '"DM Sans Variable", sans-serif';

  const isThumb = size === "thumb";
  const isLarge = size === "large";
  const isMobileFrame = viewport === "mobile" && isLarge;

  return (
    <div
      style={{
        background: palette.bg,
        color: palette.ink,
        fontFamily: '"DM Sans Variable", sans-serif',
        borderBottom: isThumb ? `1px solid ${palette.border}` : undefined,
        border: isThumb || isMobileFrame ? `1px solid ${palette.border}` : undefined,
        borderRadius: isThumb ? 10 : isMobileFrame ? 26 : isLarge ? 14 : 0,
        width: isMobileFrame ? 320 : "100%",
        marginInline: isMobileFrame ? "auto" : undefined,
        boxShadow: isMobileFrame ? "0 18px 42px rgba(24,14,10,0.16)" : undefined,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        height: isThumb ? 108 : isMobileFrame ? 520 : isLarge ? 470 : 272,
        userSelect: "none",
      }}
      aria-label={`${reference.name} ${viewport} website preview`}
    >
      {/* Realistic site navigation bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: isLarge ? "14px 26px" : "8px 14px",
          borderBottom: `1px solid ${palette.border}`,
          background: palette.surface,
          fontSize: isLarge ? 12 : 9,
        }}
      >
        <strong
          style={{
            fontFamily: headingFont,
            fontSize: isLarge ? 18 : 11.5,
            letterSpacing: reference.fontStyle === "display" ? "0.06em" : "-0.02em",
          }}
        >
          {reference.brandName}
        </strong>
        <div style={{ display: "flex", gap: isLarge ? 18 : 8, color: palette.muted }}>
          {reference.navItems.slice(0, isThumb ? 2 : 3).map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>

      {/* Hero section */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            reference.layout === "centered" || isThumb || isMobileFrame
              ? "1fr"
              : "1.12fr 0.88fr",
          gap: isLarge ? 26 : 12,
          alignItems: "center",
          padding: isLarge ? "28px 26px 22px" : isThumb ? "10px 12px" : "14px 14px 10px",
          textAlign: reference.layout === "centered" ? "center" : "left",
          flex: 1,
          minHeight: 0,
        }}
      >
        <div>
          <div
            style={{
              fontSize: isLarge ? 10.5 : 7.5,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: palette.muted,
              fontWeight: 700,
              marginBottom: isLarge ? 8 : 3,
            }}
          >
            {reference.heroEyebrow}
          </div>
          <div
            style={{
              fontFamily: headingFont,
              fontWeight: reference.fontStyle === "serif" ? 600 : 700,
              fontSize: isLarge ? 30 : isThumb ? 13 : 15.5,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              marginBottom: isLarge ? 10 : 5,
            }}
          >
            {reference.heroHeadline}
          </div>
          {!isThumb && (
            <div
              style={{
                fontSize: isLarge ? 13 : 8.5,
                lineHeight: 1.4,
                color: palette.muted,
                marginBottom: isLarge ? 16 : 8,
                maxWidth: reference.layout === "centered" ? 460 : undefined,
                marginInline: reference.layout === "centered" ? "auto" : undefined,
              }}
            >
              {reference.heroSub}
            </div>
          )}
          <span
            style={{
              display: "inline-block",
              padding: isLarge ? "9px 18px" : "4px 10px",
              borderRadius: reference.layout === "editorial" ? 2 : 999,
              background: palette.accent,
              color: palette.accentInk,
              fontSize: isLarge ? 11.5 : 8,
              fontWeight: 700,
            }}
          >
            {reference.heroCta}
          </span>
        </div>

        {!isThumb && (reference.layout !== "centered" || reference.visualScene === "jewelry") && (
          <div style={{ height: isLarge ? 210 : 120, marginTop: reference.layout === "centered" ? 6 : 0 }}>
            <HeroArtwork scene={reference.visualScene} palette={palette} />
          </div>
        )}
      </div>

      {/* Supporting realistic section */}
      {!isThumb && (
        <div
          style={{
            padding: isLarge ? "16px 26px 22px" : "8px 14px 12px",
            borderTop: `1px solid ${palette.border}`,
            background: palette.surface,
          }}
        >
          <div
            style={{
              fontSize: isLarge ? 10 : 7,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: palette.muted,
              fontWeight: 700,
              marginBottom: isLarge ? 10 : 5,
            }}
          >
            {reference.sectionLabel}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobileFrame
                ? "1fr"
                : "repeat(3, minmax(0, 1fr))",
              gap: isLarge ? 14 : 6,
            }}
          >
            {reference.cards.map((c) => (
              <div
                key={c.title}
                style={{
                  border: `1px solid ${palette.border}`,
                  borderRadius: 6,
                  padding: isLarge ? 10 : 5,
                  background: palette.bg,
                }}
              >
                <div
                  style={{
                    height: isLarge ? 42 : 18,
                    borderRadius: 4,
                    background: `linear-gradient(135deg, ${c.accent}dd, ${c.accent}66)`,
                    marginBottom: isLarge ? 7 : 3,
                  }}
                />
                <div style={{ fontSize: isLarge ? 11.5 : 7.5, fontWeight: 700, lineHeight: 1.2 }}>
                  {c.title}
                </div>
                <div style={{ fontSize: isLarge ? 10 : 6.8, color: palette.muted }}>
                  {c.meta}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
