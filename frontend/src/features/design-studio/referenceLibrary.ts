import type { DesignReferenceMeta } from "@/services/workflow";

export type RefCategory =
  | "business"
  | "ecommerce"
  | "healthcare"
  | "portfolio"
  | "application";

export type VisualStyle =
  | "Minimal and Elegant"
  | "Bold and Modern"
  | "Warm and Friendly"
  | "Premium and Luxury"
  | "Professional and Clean"
  | "Creative and Expressive";

export interface LocalDesignReference extends DesignReferenceMeta {
  brandName: string;
  navItems: string[];
  heroEyebrow: string;
  heroHeadline: string;
  heroSub: string;
  heroCta: string;
  sectionLabel: string;
  cards: Array<{ title: string; meta: string; accent: string }>;
  palette: {
    bg: string;
    surface: string;
    ink: string;
    muted: string;
    accent: string;
    accentInk: string;
    border: string;
  };
  fontStyle: "serif" | "sans" | "display" | "mono";
  layout: "editorial" | "split" | "centered" | "grid" | "bento" | "dashboard";
  visualScene:
    | "bakery"
    | "clinic"
    | "jewelry"
    | "fashion"
    | "architecture"
    | "analytics"
    | "studio";
}

export const REFERENCE_CATEGORIES: Array<{
  key: RefCategory | "all";
  label: string;
}> = [
  { key: "all", label: "All references" },
  { key: "business", label: "Business & showcase" },
  { key: "ecommerce", label: "E-commerce" },
  { key: "healthcare", label: "Healthcare & booking" },
  { key: "portfolio", label: "Portfolio" },
  { key: "application", label: "Web applications" },
];

/**
 * Canonical 7 design references reconciled 1-to-1 with backend `design.v1.json`.
 * Every entry has both verified desktop & mobile isolated previews and original
 * Team BELIEVERS rights metadata.
 */
export const CURATED_REFERENCES: LocalDesignReference[] = [
  {
    id: "quiet-form",
    version: 1,
    name: "Quiet Form",
    categories: ["business", "portfolio"],
    tags: ["Minimal and Elegant"],
    description:
      "Editorial showcase with calm whitespace, serif headings and a restrained gallery.",
    asset_id: "quiet-form-v1",
    desktop: "quiet-form-desktop",
    mobile: "quiet-form-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Whitespace", "Editorial gallery"],
    available: true,
    brandName: "Quiet Form",
    navItems: ["Work", "Approach", "Contact"],
    heroEyebrow: "Editorial Showcase",
    heroHeadline: "Calm spaces shaped by natural light",
    heroSub:
      "A restrained gallery rhythm putting photography, story and clear contact first.",
    heroCta: "View Selected Work",
    sectionLabel: "Selected Commissions",
    cards: [
      { title: "Linen Courtyard", meta: "Hyderabad · 2026", accent: "#cfc2b2" },
      { title: "Kaya Tea Room", meta: "Bengaluru · 2025", accent: "#9e9081" },
      { title: "Northlight Loft", meta: "Mumbai · 2026", accent: "#dcd3c6" },
    ],
    palette: {
      bg: "#f8f6f2",
      surface: "#ffffff",
      ink: "#1f1d1a",
      muted: "#6c675f",
      accent: "#2c2924",
      accentInk: "#faf8f4",
      border: "#e5dfd5",
    },
    fontStyle: "serif",
    layout: "editorial",
    visualScene: "architecture",
  },
  {
    id: "city-pulse",
    version: 1,
    name: "City Pulse",
    categories: ["ecommerce", "application", "business"],
    tags: ["Bold and Modern"],
    description:
      "Retail storefront with campaign pages, product detail and a shopping journey.",
    asset_id: "city-pulse-v1",
    desktop: "city-pulse-desktop",
    mobile: "city-pulse-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Strong contrast", "Modular cards"],
    available: true,
    brandName: "CITY PULSE",
    navItems: ["Drops", "Shop", "Bag (2)"],
    heroEyebrow: "Campaign 04 · Ready to Ship",
    heroHeadline: "Tailored ease for fast-moving cities",
    heroSub:
      "Bold editorial headlines, modular product tiles and a direct shopping journey.",
    heroCta: "Shop the Collection",
    sectionLabel: "New Releases",
    cards: [
      { title: "Field Jacket", meta: "₹3,499 · New", accent: "#22314a" },
      { title: "Pleated Trouser", meta: "₹2,299", accent: "#5c4d41" },
      { title: "Everyday Tee", meta: "₹999", accent: "#b84f3d" },
    ],
    palette: {
      bg: "#f6f5f3",
      surface: "#ffffff",
      ink: "#111214",
      muted: "#5a5d63",
      accent: "#c23b2a",
      accentInk: "#ffffff",
      border: "#dedcd8",
    },
    fontStyle: "display",
    layout: "grid",
    visualScene: "fashion",
  },
  {
    id: "neighbourhood",
    version: 1,
    name: "Neighbourhood",
    categories: ["business", "ecommerce", "healthcare"],
    tags: ["Warm and Friendly"],
    description:
      "Local service website with team stories, services and a contact journey.",
    asset_id: "neighbourhood-v1",
    desktop: "neighbourhood-desktop",
    mobile: "neighbourhood-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Soft shapes", "Conversational copy"],
    available: true,
    brandName: "Hearth & Crumb",
    navItems: ["Menu", "Custom Orders", "Visit Us"],
    heroEyebrow: "Baked fresh every morning",
    heroHeadline: "Warm sourdough, tarts & celebration cakes",
    heroSub:
      "Soft shapes, welcoming tone and clear pricing built for beloved local businesses.",
    heroCta: "Explore the Menu",
    sectionLabel: "Morning Bakes",
    cards: [
      { title: "Country Sourdough", meta: "₹280 · Daily", accent: "#c98b55" },
      { title: "Salted Caramel Tart", meta: "₹340 · Seasonal", accent: "#a85d32" },
      { title: "Custom Tier Cakes", meta: "Enquire 48h ahead", accent: "#e2b285" },
    ],
    palette: {
      bg: "#fdf7f0",
      surface: "#ffffff",
      ink: "#342016",
      muted: "#755849",
      accent: "#8e4722",
      accentInk: "#fffaf4",
      border: "#eadccf",
    },
    fontStyle: "serif",
    layout: "split",
    visualScene: "bakery",
  },
  {
    id: "maison",
    version: 1,
    name: "Maison",
    categories: ["ecommerce", "portfolio", "business"],
    tags: ["Premium and Luxury"],
    description:
      "Collection-led storefront with a lookbook and detailed product pages.",
    asset_id: "maison-v1",
    desktop: "maison-desktop",
    mobile: "maison-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Large photography", "Serif headings"],
    available: true,
    brandName: "MAISON",
    navItems: ["Collections", "Lookbook", "Boutiques"],
    heroEyebrow: "Autumn · Limited Edition",
    heroHeadline: "Sculpted forms for quiet permanence",
    heroSub:
      "Airy luxury framing, refined serif typography and collection-led storytelling.",
    heroCta: "Explore Collection",
    sectionLabel: "Signature Pieces",
    cards: [
      { title: "Solstice Cuff", meta: "₹42,000", accent: "#bfa065" },
      { title: "Lumen Studs", meta: "₹28,500", accent: "#d4bd8d" },
      { title: "Vermeil Chain", meta: "₹16,800", accent: "#9e814a" },
    ],
    palette: {
      bg: "#fbfaf7",
      surface: "#ffffff",
      ink: "#1b1915",
      muted: "#6f685c",
      accent: "#2b2418",
      accentInk: "#fbf8f0",
      border: "#e8e2d6",
    },
    fontStyle: "serif",
    layout: "centered",
    visualScene: "jewelry",
  },
  {
    id: "care-desk",
    version: 1,
    name: "Care Desk",
    categories: ["healthcare", "application", "business"],
    tags: ["Professional and Clean"],
    description:
      "Clinic directory, practitioner profiles and a booking journey.",
    asset_id: "care-desk-v1",
    desktop: "care-desk-desktop",
    mobile: "care-desk-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Readable type", "Clear steps"],
    available: true,
    brandName: "CareDesk",
    navItems: ["Departments", "Doctors", "Book Visit"],
    heroEyebrow: "Trusted Multi-Specialty Care",
    heroHeadline: "Book a specialist visit in under a minute",
    heroSub:
      "Clear availability, practitioner profiles and calm step-by-step appointment booking.",
    heroCta: "Find a Doctor",
    sectionLabel: "Available Today",
    cards: [
      { title: "Cardiology", meta: "Next slot · 11:30 AM", accent: "#2b7a78" },
      { title: "Pediatrics", meta: "Next slot · 2:00 PM", accent: "#3f9390" },
      { title: "Diagnostics", meta: "Same-day reports", accent: "#1e5c5a" },
    ],
    palette: {
      bg: "#f3f9f9",
      surface: "#ffffff",
      ink: "#123033",
      muted: "#4a6c70",
      accent: "#1c6e6c",
      accentInk: "#ffffff",
      border: "#d2e5e4",
    },
    fontStyle: "sans",
    layout: "split",
    visualScene: "clinic",
  },
  {
    id: "studio-index",
    version: 1,
    name: "Studio Index",
    categories: ["portfolio", "application"],
    tags: ["Creative and Expressive"],
    description:
      "Portfolio with an interactive project index and case studies.",
    asset_id: "studio-index-v1",
    desktop: "studio-index-desktop",
    mobile: "studio-index-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Asymmetric grid", "Expressive headings"],
    available: true,
    brandName: "StudioIndex*",
    navItems: ["Index", "Play", "Inquiries"],
    heroEyebrow: "Product & Brand Collective",
    heroHeadline: "Expressive digital work with personality",
    heroSub:
      "An asymmetric project index pairing bold headlines with rich case studies.",
    heroCta: "Explore Case Studies",
    sectionLabel: "Featured Index",
    cards: [
      { title: "Kitepay Rebrand", meta: "Identity · Web", accent: "#e85d3f" },
      { title: "Milo Reading App", meta: "Product · iOS", accent: "#3961d6" },
      { title: "Verve Sound", meta: "Launch site", accent: "#1c8a5e" },
    ],
    palette: {
      bg: "#fff9f2",
      surface: "#ffffff",
      ink: "#1f1b24",
      muted: "#5f5866",
      accent: "#3952d6",
      accentInk: "#ffffff",
      border: "#e7dfd5",
    },
    fontStyle: "display",
    layout: "bento",
    visualScene: "studio",
  },
  {
    id: "workroom",
    version: 1,
    name: "Workroom",
    categories: ["application", "healthcare"],
    tags: ["Minimal and Elegant"],
    description:
      "Workspace with a dashboard, searchable list and record editor.",
    asset_id: "workroom-v1",
    desktop: "workroom-desktop",
    mobile: "workroom-mobile",
    source: "BriefReady Original Design Reference",
    license: "Original — Team BELIEVERS",
    characteristics: ["Compact navigation", "Quiet surfaces"],
    available: true,
    brandName: "Workroom",
    navItems: ["Overview", "Records", "Team"],
    heroEyebrow: "Operations Workspace",
    heroHeadline: "Track attendance, requests & approvals calmly",
    heroSub:
      "Compact navigation, quiet surfaces and crisp tables for teams of 500+ users.",
    heroCta: "Open Workspace",
    sectionLabel: "Live Snapshot",
    cards: [
      { title: "482 Present", meta: "96.4% on time", accent: "#226f54" },
      { title: "14 Requests", meta: "Pending review", accent: "#c47d1d" },
      { title: "3 Shift Alerts", meta: "Action needed", accent: "#b83b3b" },
    ],
    palette: {
      bg: "#f6f7f9",
      surface: "#ffffff",
      ink: "#18212b",
      muted: "#5b6775",
      accent: "#275dad",
      accentInk: "#ffffff",
      border: "#dde2e8",
    },
    fontStyle: "sans",
    layout: "dashboard",
    visualScene: "analytics",
  },
];

export function findReference(id: string): LocalDesignReference | undefined {
  return CURATED_REFERENCES.find((r) => r.id === id);
}

export function inferCategory(
  source: string,
  domain?: string,
): { category: RefCategory; fallback: boolean } {
  const t = `${source} ${domain ?? ""}`.toLowerCase();
  if (
    /hospital|clinic|doctor|appointment|medical|patient|therapy|dental|wellness|fitness/.test(
      t,
    )
  ) {
    return { category: "healthcare", fallback: false };
  }
  if (
    /e-?commerce|shop|store|cart|checkout|catalog|products?|jewelry|fashion|skincare|delivery/.test(
      t,
    )
  ) {
    return { category: "ecommerce", fallback: false };
  }
  if (
    /portfolio|photograph|designer|architect|artist|resume|personal site|showcase/.test(
      t,
    )
  ) {
    return { category: "portfolio", fallback: false };
  }
  if (
    /attendance|employee|dashboard|saas|portal|admin|hr|leave|tuition|school|college|management/.test(
      t,
    )
  ) {
    return { category: "application", fallback: false };
  }
  if (
    /bakery|cake|cafe|coffee|restaurant|hotel|salon|business|agency|consulting|real estate|website/.test(
      t,
    )
  ) {
    return { category: "business", fallback: false };
  }
  return { category: "business", fallback: true };
}

export function recommendReferences(
  source: string,
  domain?: string,
): {
  category: RefCategory;
  fallback: boolean;
  references: LocalDesignReference[];
} {
  const { category, fallback } = inferCategory(source, domain);
  const exact = CURATED_REFERENCES.filter((r) =>
    r.categories.includes(category),
  );
  const rest = CURATED_REFERENCES.filter(
    (r) => !r.categories.includes(category),
  );
  return {
    category,
    fallback,
    references:
      exact.length >= 4 ? exact : [...exact, ...rest.slice(0, 6 - exact.length)],
  };
}
