# Penny: Your Money Bestie

**A money app for college kids who go broke every month. I was one of them.**

<p align="center">
  <img src="docs/screenshots/home.webp" width="260" alt="Home: Penny's mood and the vibe meter" />
  <img src="docs/screenshots/split-scan.webp" width="260" alt="Split It: a real restaurant bill, scanned" />
  <img src="docs/screenshots/ask-penny.webp" width="260" alt="Ask Penny chat" />
</p>

## Why I made this

In college, I went broke every single month. My money went in tiny pieces: a ₹15 samosa everyday, a ₹400 Swiggy order there, a cab, a dinner bill split five ways that nobody ever settled. By the third week I'd open my bank app, see a wall of numbers, close it, and hope for the best.

The problem wasn't that I didn't care. Every money app I tried was built like a spreadsheet: pie charts, ledgers, twelve tabs of settings. People my age don't want to stare at numbers. We want something that gets us, talks like us, and makes checking our money feel like opening Spotify, not opening a bank statement.

So I built Penny around a few rules:

- **One glance, not one hundred numbers.** The home screen answers one question: *am I okay this month?* Penny, a little ₹ coin, answers with her face before you read a single number.
- **Talk like a friend, not a bank.** "we're so back. budget is THRIVING", "the vibes were immaculate. the bank statement, less so".
- **Fix the actual money moments of college life:** splitting a restaurant bill with GST and service charge, "should I buy this?", and saving up for that trip everyone's planning.
- **Make it fun enough to open every day.** Bold neo-brutalist design, an animated mascot, a monthly Wrapped and one simple game layer (Side Quests). No feature overload.

## 🏆 Hackathon win

Penny started as **Spendwise**, my project that won **1st place at TechSolstice**. Spendwise had an impulse checker, goal-based spending, a Spotify-style Wrapped, badges, a WhatsApp chatbot, an AI assistant and a real-time budget bar.

After the win I rebuilt it from scratch as Penny. I kept what people loved (the Wrapped, the impulse check, goals, the assistant and the live budget bar), cut what made it feel overloaded, and added the thing my friends and I actually needed: **splitting a bill from a photo**.

## What it does

### Home: the vibe meter
One chunky budget bar, how much is left this month, a safe amount to spend per day, and Penny's mood. She goes **happy → chill → nervous → shook → broke** depending on how fast you're spending, so you know how you're doing before you read anything.
Log a spend by typing it like a text: `₹80 dosa w/ riya`. Penny works out the amount, category and people, and tags it **need / want / pure vibes**.

### Recent spends
Every spend as a clean card: an emoji, a need/want tag and an optional note. No ledger, no table.

### Split It: snap the bill, say who had what

1. **Snap the bill.** Penny reads it on your phone (nothing is uploaded), checks that the lines add up to the printed total, and flags any line it wasn't sure about. It knows when GST is **already included** in the prices, so it doesn't add it twice.
2. **Say who had what, the way you'd text the group chat:** *"i had the rava onion masala dosa and oreo milkshake, riya had the tea, kabir had the butter fruit milkshake, rest split evenly"*.
3. **Get everyone's share.** CGST/SGST, service charge, VAT on alcohol, packing, discounts and round off are all handled. Each person gets a card, a UPI pay link and a cheeky WhatsApp nudge.

### Wrapped
Every month gets a Spotify-Wrapped-style story: how much you spent, where it went, your most committed relationship (hi Blinkit), the plot-twist spend, an after-dark report, what your delivery orders could have bought instead, and your **money personality** on a shareable 9:16 card.

<p>
  <img src="docs/screenshots/wrapped-intro.webp" width="160" alt="Wrapped intro" />
  <img src="docs/screenshots/wrapped-categories.webp" width="160" alt="Where it all went" />
  <img src="docs/screenshots/wrapped-plot-twist.webp" width="160" alt="The plot twist: biggest single spend" />
  <img src="docs/screenshots/wrapped-delivery.webp" width="160" alt="Delivery apps converted into boba teas and concert tickets" />
  <img src="docs/screenshots/wrapped-card.webp" width="160" alt="Shareable money personality card" />
</p>

### Side Quests
The one game layer: up to 5 savings goals with progress rings and a confetti finish. Penny tells you exactly what to cut to get there, e.g. *"skip 2 delivery orders a week and that's ₹6,431/month for your varkala trip"*.

### Ask Penny
A chat that answers from your own data: *"can I afford ₹2,000?"*, *"roast my spending"*, *"who owes me?"*. It also has the 3-question **Need or Vibes?** impulse check from the original Spendwise.

<p>

<img src="docs/screenshots/home.webp" width="250" alt="Home screen" />
<img src="docs/screenshots/recent-spends.png" width="250" alt="Recent spends list" />

<p>
  <img src="docs/screenshots/split-start.webp" width="200" alt="Split it start screen" />
  <img src="docs/screenshots/split-scan.webp" width="200" alt="Scanned bill" />
  <img src="docs/screenshots/split-squad.webp" width="200" alt="Who was there and how to split" />
  <img src="docs/screenshots/split-result.webp" width="200" alt="What everyone owes" />
</p>

<img src="docs/screenshots/side-quests.webp" width="250" alt="Side quests" />
<img src="docs/screenshots/ask-penny.webp" width="250" alt="Ask Penny" />

</p>


## Data sources

**Spend data:** [UPI Transactions 2024 Dataset (Kaggle)](https://www.kaggle.com/datasets/skullagos5246/upi-transactions-2024-dataset), `upi_transactions_2024.csv` (250,000 synthetic UPI transactions across India).

`scripts/build_demo_data.py` turns it into `data/demo-transactions.json`:
- keeps `sender_age_group == 18-25` and `SUCCESS` rows only (59,299 rows), and drops P2P transfers
- samples Sep 1 to Dec 7, re-weighted toward a college student's category mix, about ₹24–30k/month
- keeps each row's **real amount, timestamp, category and transaction ID** (moved to 2026)
- invents merchant names (Swiggy, Blinkit, Rapido…), because the dataset has none
- adds 3 fixed subscriptions (Spotify, Netflix, Jio)

To rebuild it, put the CSV at `data/raw/upi_transactions_2024.csv` and run `npm run gen:data`.

**Receipt test set:** 195 labelled restaurant receipt photos with transcribed text *(source/credit: TODO)*. Put it in `data/raw/receipts/` (`*.jpg` + `Labels/*.txt`). Current scores:

How a photo gets read (`lib/imagePrep.ts`, `lib/ocr.ts`, `lib/mergeReads.ts`):
1. Find the receipt in the photo (the biggest bright blob), crop away the table, wallet and hands, and scale it to a size OCR likes (huge 12MP photos read *worse*).
2. Straighten it: measure the tilt from the text lines and rotate it back.
3. Read it. If the lines don't add up to the printed total, read it again up to 3 more ways (shadow-proof black & white, smaller, larger).
4. Line the reads up line by line and vote on every price. A price counts more when its own line checks out (**qty × rate = amount**). Then pick the combination that adds up to the printed total.
5. If it still can't be sure, it doesn't pretend: unsure lines are highlighted pink, and the bill shows exactly how much is missing. A wrong ✅ is worse than an honest "₹35 missing". The parser cross-checks **qty × rate = amount** on every line (fixing misread digits), skips gibberish lines, fixes one-letter menu typos ("PANL PURI" → "PANI PURI") and spots bills where GST is **already included** in the prices, so it doesn't add it twice.

Real phone photos are still hard for any free on-device OCR. That's why the Split flow is built as "scan → check → tap to fix": it shows whether the lines add up to the printed total, and every line is editable.

The bills in `scripts/fixtures/indian-bills` and `public/samples/` are from **fictional** restaurants.

## How the bill split works in India

- **GST** (CGST + SGST, or IGST) and **service charge** are percentages, so they're shared **by what each person ordered**. Any charge can be switched to an even split.
- **VAT on alcohol** only lands on the people who drank. Lines marked "(Food)" only land on food.
- **Service charge** gets a note that it's voluntary in India (CCPA guidelines, 2022). "remove service charge" in the instructions removes it.
- Paise left over from rounding go to whoever paid, so the shares always add up to the bill.
