"""
Builds Penny's demo data from the real Kaggle dataset.

Source:
  "UPI Transactions 2024 Dataset" on Kaggle
  https://www.kaggle.com/datasets/skullagos5246/upi-transactions-2024-dataset
  File: upi_transactions_2024.csv  (250,000 rows; synthetic UPI transactions across India)

What this script does:
  1. Keeps only rows where sender_age_group == "18-25" and transaction_status == "SUCCESS"
     (59,299 rows -> our Gen Z user).
  2. Drops P2P rows (money sent to people, not spending).
  3. Samples rows month by month from Sep 1 - Dec 7 2024, re-weighting categories toward
     a college student (more food + transport, fewer big shopping / education payments),
     until each month reaches a realistic student spend.
  4. Keeps each row's REAL amount (INR), timestamp, hour, category and transaction id.
     The date is moved to 2026 (same month, day and time) so the demo feels current.
  5. Gives each row a believable merchant name for its category (Swiggy, Blinkit, Rapido...)
     and a Need / Want / Vibes tag. The dataset has no merchant names, so these are invented.
  6. Adds 3 fixed subscriptions (Spotify, Netflix, Jio) that the dataset can't express.

Usage:
  python3 scripts/build_demo_data.py data/raw/upi_transactions_2024.csv
Output:
  data/demo-transactions.json
"""
import csv
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "data/raw/upi_transactions_2024.csv")
OUT = Path(__file__).resolve().parent.parent / "data" / "demo-transactions.json"
rng = random.Random(20261208)

# months to build: (month, last_day_to_include, target spend in INR)
MONTHS = [(9, 30, 23500), (10, 31, 27000), (11, 30, 28500), (12, 7, 6400)]

# how often a student's spend falls in each dataset category
WEIGHTS = {
    "Food": 34, "Transport": 18, "Grocery": 14, "Entertainment": 10, "Shopping": 8,
    "Fuel": 4, "Healthcare": 4, "Utilities": 3, "Education": 2, "Other": 3,
}
# drop the top end of big-ticket categories (a student doesn't pay ₹20k fees via UPI weekly)
CAPS = {"Shopping": 4500, "Education": 3000, "Utilities": 2500, "Grocery": 1800, "Other": 2000, "Fuel": 1500}

FRIENDS = ["Riya", "Kabir", "Aanya", "Vihaan"]

def merchant_for(cat, amount, hour):
    """Invent a believable merchant for the dataset category (dataset has none)."""
    if cat == "Food":
        if amount < 120:
            return rng.choice(["College Canteen", "Chai Point", "Maggi Point"]), "food", "need" if hour < 15 else "want"
        if 150 <= amount <= 450 and 15 <= hour <= 20:
            return rng.choice(["Boba Bhai", "Third Wave Coffee", "Starbucks"]), "food", "vibes"
        return rng.choice(["Swiggy", "Zomato", "Swiggy", "Zomato", "Dominos"]), "food", "want"
    if cat == "Grocery":
        return rng.choice(["Blinkit", "Zepto", "Blinkit", "Instamart"]), "groceries", "need"
    if cat == "Transport":
        if amount < 120:
            return rng.choice(["Rapido", "Metro Card"]), "rides", "need"
        return rng.choice(["Uber", "Ola", "Uber"]), "rides", "need" if hour < 22 else "want"
    if cat == "Fuel":
        return "Petrol (scooty)", "rides", "need"
    if cat == "Shopping":
        m = rng.choice(["Myntra", "Amazon", "Nykaa", "Ajio", "H&M"])
        return m, "shopping", "vibes" if amount > 1200 or m in ("Nykaa", "H&M") else "want"
    if cat == "Entertainment":
        return rng.choice(["BookMyShow", "PVR", "Smaaash", "Club Entry"]), "going-out", "vibes"
    if cat == "Healthcare":
        return rng.choice(["Apollo Pharmacy", "Tata 1mg"]), "health", "need"
    if cat == "Education":
        return ("Stationery & Prints" if amount < 400 else rng.choice(["Semester Books", "Coursera", "Udemy"])), "study", "need"
    if cat == "Utilities":
        return rng.choice(["Hostel Wifi Share", "Electricity Share", "Laundry"]), "bills", "need"
    return rng.choice(["Gift for Aanya", "Random UPI", "Flea Market"]), "other", "want"

NOTES = {
    "Boba Bhai": ["brown sugar boba", "taro boba", "boba run"],
    "Swiggy": ["late night biryani", "momos", "burger craving", "pizza"],
    "Zomato": ["rolls", "pasta night", "shawarma", "dinner"],
    "Third Wave Coffee": ["iced latte", "study date coffee"],
    "Uber": ["late cab home", "rain = uber"],
    "Myntra": ["new fit", "co-ord set"],
    "Nykaa": ["skincare haul", "lip tint"],
}

# --- load + filter ---
pool = defaultdict(lambda: defaultdict(list))  # month -> category -> rows
with SRC.open(newline="") as f:
    for r in csv.DictReader(f):
        if r["sender_age_group"] != "18-25" or r["transaction_status"] != "SUCCESS":
            continue
        if r["transaction type"] == "P2P":
            continue
        ts = r["timestamp"]  # "2024-10-08 15:17:28"
        month, day = int(ts[5:7]), int(ts[8:10])
        cat = r["merchant_category"]
        amt = int(float(r["amount (INR)"]))
        if amt > CAPS.get(cat, 10**9):
            continue
        pool[month][cat].append(r)

cats = list(WEIGHTS)
w = [WEIGHTS[c] for c in cats]
out = []
for month, last_day, target in MONTHS:
    total = 0
    used = set()
    tries = 0
    while total < target and tries < 5000:
        tries += 1
        cat = rng.choices(cats, w)[0]
        rows = [r for r in pool[month][cat] if int(r["timestamp"][8:10]) <= last_day]
        r = rng.choice(rows)
        if r["transaction id"] in used:
            continue
        used.add(r["transaction id"])
        amt = int(float(r["amount (INR)"]))
        hour = int(r["hour_of_day"])
        merchant, category, tag = merchant_for(cat, amt, hour)
        social = category in ("food", "going-out") and rng.random() < 0.3
        out.append({
            "id": r["transaction id"],
            "date": "2026" + r["timestamp"][4:].replace(" ", "T"),
            "amount": amt,
            "merchant": merchant,
            "category": category,
            "tag": tag,
            "note": rng.choice(NOTES[merchant]) if merchant in NOTES else "",
            "people": [rng.choice(FRIENDS)] if social else [],
            "upiType": r["transaction type"],
            "source": "kaggle:upi_transactions_2024",
        })
        total += amt

# fixed monthly subscriptions (not expressible from the dataset)
for month, last_day, _ in MONTHS:
    for day, name, cat, tag, amt, hour in [(3, "Jio Recharge", "bills", "need", 349, 10),
                                            (5, "Spotify", "subscriptions", "want", 139, 9),
                                            (7, "Netflix", "subscriptions", "want", 199, 22)]:
        if day <= last_day:
            out.append({"id": f"SUB-{month}-{name.split()[0]}", "date": f"2026-{month:02d}-{day:02d}T{hour:02d}:05:00",
                        "amount": amt, "merchant": name, "category": cat, "tag": tag, "note": "",
                        "people": [], "upiType": "Bill Payment", "source": "fixed-subscription"})

out.sort(key=lambda t: t["date"])
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(out, ensure_ascii=False))

by = defaultdict(int)
for t in out:
    by[t["date"][:7]] += t["amount"]
print(f"wrote {len(out)} spends -> {OUT}")
print(dict(by))
