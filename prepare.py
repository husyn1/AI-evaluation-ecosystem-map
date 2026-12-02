"""Turn stakeholders.csv into the data file the map page reads.

Run this after replacing or editing the CSV:

    python3 prepare.py

The page never reads the spreadsheet itself. It only reads
web/stakeholders.json, which this script writes.
"""

import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CSV_PATH = ROOT / "stakeholders.csv"
JSON_PATH = ROOT / "web" / "stakeholders.json"

# Country name, then the words that count as that country in a headquarters cell.
# The pin is the middle of the country, not the city.
# Longer names come first so "South Korea" is not read as something else.
COUNTRIES = [
    ("United States", ["united states", "usa", "u.s.a", "u.s."], 39.8, -98.6),
    ("United Kingdom", ["united kingdom", "uk"], 54.2, -2.5),
    ("South Korea", ["south korea"], 36.5, 127.8),
    ("Netherlands", ["netherland"], 52.1, 5.3),
    ("Switzerland", ["switzerland"], 46.8, 8.2),
    ("Singapore", ["singapore"], 1.35, 103.8),
    ("Germany", ["germany"], 51.2, 10.4),
    ("Belgium", ["belgium"], 50.5, 4.5),
    ("Denmark", ["denmark"], 56.2, 9.5),
    ("France", ["france"], 46.2, 2.2),
    ("Canada", ["canada"], 56.1, -106.3),
    ("Brazil", ["brazil"], -14.2, -51.9),
    ("Taiwan", ["taiwan"], 23.7, 121.0),
    ("Israel", ["israel"], 31.4, 35.0),
    ("Kenya", ["kenya"], 0.2, 37.9),
    ("Spain", ["spain"], 40.4, -3.7),
    ("India", ["india"], 22.4, 79.0),
    ("China", ["china"], 35.9, 104.2),
    ("Japan", ["japan"], 36.2, 138.3),
]


def blank_to_empty(value):
    return (value or "").strip()


def no_pin(headquarters):
    text = headquarters.lower()
    return text == "" or "remote" in text or "distributed" in text


def country_for(headquarters):
    """Return a country name and pin coordinates, or None when there is no pin."""
    if no_pin(headquarters):
        return None
    lowered = headquarters.lower()
    for name, words, latitude, longitude in COUNTRIES:
        for word in words:
            if re.search(rf"(?<![a-z]){re.escape(word)}(?![a-z])", lowered):
                return {
                    "country": name,
                    "latitude": latitude,
                    "longitude": longitude,
                }
    return None


def load_rows(path):
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        rows = []
        for raw in reader:
            row = {" ".join(key.strip().lower().split()): blank_to_empty(value) for key, value in raw.items() if key}
            if row.get("organisation name"):
                rows.append(row)
        return rows


def build(rows):
    counts = {}
    for row in rows:
        key = row["organisation name"].lower()
        counts[key] = counts.get(key, 0) + 1

    stakeholders = []
    for index, row in enumerate(rows, start=1):
        place = country_for(row["location/ headquarter"])
        stakeholders.append(
            {
                "id": index,
                "name": row["organisation name"],
                "type": row["organisation type"],
                "website": row["website link"],
                "headquarters": row["location/ headquarter"],
                "country": place["country"] if place else None,
                "latitude": place["latitude"] if place else None,
                "longitude": place["longitude"] if place else None,
                "coverage": row["geographic coverage"],
                "role": row["role in ai evaluation"],
                "methods": row["evaluation type (can select multiple)"],
                "focus": row["evaluation focus areas (can select multiple)"],
                "gaps": row["main gaps identified"],
                "possibleDuplicate": counts[row["organisation name"].lower()] > 1,
            }
        )
    return stakeholders


def main():
    if not CSV_PATH.exists():
        raise SystemExit(f"Missing {CSV_PATH.name}. Put the spreadsheet export next to prepare.py.")

    stakeholders = build(load_rows(CSV_PATH))
    JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    JSON_PATH.write_text(json.dumps(stakeholders, indent=2) + "\n", encoding="utf-8")

    pinned = {}
    for item in stakeholders:
        if item["country"]:
            pinned[item["country"]] = pinned.get(item["country"], 0) + 1
    no_pin = [item for item in stakeholders if not item["country"]]
    duplicate_count = sum(1 for item in stakeholders if item["possibleDuplicate"])
    print(f"Wrote {len(stakeholders)} rows to {JSON_PATH.relative_to(ROOT)}")
    print(f"Pins: {pinned or 'none'}")
    print(f"No pin: {len(no_pin)}")
    for item in no_pin:
        print(f"  - {item['name']}: {item['headquarters'] or '(blank)'}")
    print(f"Possible duplicates: {duplicate_count}")


if __name__ == "__main__":
    main()
