"""Reviewed, versioned asset manifest. Never retrieve remote previews or client URLs."""

import json
import re
from pathlib import Path

from fastapi import HTTPException

CATALOGUE = json.loads(
    (Path(__file__).parents[1] / "knowledge_base/design.v1.json").read_text("utf8")
)
# Reviewed BriefReady original desktop & mobile previews (Team BELIEVERS).
VERIFIED_ASSETS: frozenset[str] = frozenset(
    {
        "quiet-form-desktop",
        "quiet-form-mobile",
        "city-pulse-desktop",
        "city-pulse-mobile",
        "neighbourhood-desktop",
        "neighbourhood-mobile",
        "maison-desktop",
        "maison-mobile",
        "care-desk-desktop",
        "care-desk-mobile",
        "studio-index-desktop",
        "studio-index-mobile",
        "workroom-desktop",
        "workroom-mobile",
    }
)
PROFILES = {
    "bakery_website": "business",
    "portfolio_website": "portfolio",
    "healthcare_booking": "healthcare",
    "booking_website": "healthcare",
    "hr_enterprise": "application",
    "application": "application",
    "ecommerce_website": "ecommerce",
    "food_delivery_marketplace": "ecommerce",
    "website": "business",
}


def catalogue():
    result = []
    for row in CATALOGUE:
        ready = bool(
            row["available"]
            and row["desktop"] in VERIFIED_ASSETS
            and row["source"]
            and row["license"]
        )
        result.append(
            {
                **row,
                "available": ready,
                "desktop": row["desktop"] if ready else None,
                "mobile": row["mobile"]
                if ready and row["mobile"] in VERIFIED_ASSETS
                else None,
            }
        )
    return result


def freeze(refs):
    valid = {(r["id"], r["version"]): r for r in catalogue() if r["available"]}
    try:
        return [valid[(r.id, r.version)] for r in refs]
    except KeyError:
        raise HTTPException(422, "Unknown or unavailable design reference.") from None


def recommend(analysis):
    category = PROFILES.get(analysis.get("domain_profile"), "general")
    source = analysis.get("source", "").casefold()
    positive, negative = set(), set()
    for clause in re.split(r"[.,;!?\n]|\bbut\b", source):
        words = set(re.findall(r"[a-z]+", clause))
        if words & {"maybe", "possibly", "suggested"}:
            continue
        target = (
            negative if words & {"not", "avoid", "no", "without", "never"} else positive
        )
        target.update(words - {"and", "a", "the"})
    pool = [r for r in catalogue() if r["available"]]

    def score(row):
        terms = set(
            re.findall("[a-z]+", " ".join(row["tags"] + row["characteristics"]).lower())
        )
        return (
            bool(terms & negative),
            category not in row["categories"],
            -len(terms & positive),
            row["id"],
            -row["version"],
        )

    ranked = sorted(pool, key=score)
    preferred, extra, seen = [], [], set()
    for row in ranked:
        if score(row)[0]:
            continue
        style = row["tags"][0]
        (extra if style in seen else preferred).append(row)
        seen.add(style)
    refs = (preferred + extra)[:6]
    return {
        "category": category,
        "fallback": not any(category in r["categories"] for r in refs),
        "references": refs,
    }
