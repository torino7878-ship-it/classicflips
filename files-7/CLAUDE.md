# Classic Flips: rules for Claude

www.classicflips.com is a collector car marketplace. Sellers list free, buyers make offers, and Classic Flips earns 4% when a car sells (2.5% for Pro members). The owner is non-technical: keep replies short, use plain words, and do the work rather than explain it.

**This repo is public.** Never put passwords, API keys, dealer names, seller contact details, reserve prices or private deal terms in any file, code comment or commit message. That includes this file.

## Business rules

Follow these on every change. If a request conflicts with one, ask first.

- **Prices:** USD everywhere, shown as `US$`. Other currencies appear only as secondary "approx." amounts.
- **Wording:** say "asking price" and "make an offer". Do not describe our listings as auctions or invite people to bid.
- **Reserve prices:** never show a seller's reserve publicly.
- **Dealer partners:** never show a dealer's name, phone, address, website, logo or stock number. Check photos and filenames too (signs, plate frames, watermarks). Use "Dealer partner" plus the state or province.
- **Honest claims only:** we do not hold funds, provide escrow, verify titles or inspect cars. Recommend a licensed escrow service such as Escrow.com, and tell buyers to check title themselves. Never invent sales, reviews, user numbers or partnerships.
- **Car details:** publish only what the seller gave us. If something is missing, leave it out or ask. Never guess mileage, title status, engine or history.
- **AI Flip Score:** always keep the "Informational only. Not a guarantee of value or profit." note.
- **Newsletter:** add sellers only if they tick the box. It starts unticked, and the date and time of consent are saved.
- **Contact:** use hello@classicflips.com, signed "The Classic Flips Team". Never publish a personal phone number.
- **Company name:** "Classic Flips Media". Never use "Kruse Media".
- **Social links:** no visible Instagram or TikTok links on the site until the owner says the accounts have grown. The ones in the hidden Google data (`sameAs`) are fine; leave them.

## How the site works

- `files-7/index.html` is the live site: page, styles and scripts in one file. Edit this one.
- The `index.html` in the repo's top folder is an old copy. Do not edit it.
- `files-7/build-pages.js` runs at each deploy. From the `CARS` list in `files-7/index.html` it makes the homepage cards, one page per car at `/cars/<name>`, and the sitemap. It stops the deploy if a price or photo is missing.
- `files-7/dist/` is generated. Never edit or commit it.
- `files-7/cars/` holds car photos, normally in three sizes: `name-01.jpg`, `name-01-m.jpg`, `name-01-s.jpg`.
- Vercel publishes automatically when `main` changes, so **a commit to `main` goes live**.

## Adding a car

1. Add photos to `files-7/cars/` in all three sizes.
2. Add an entry to `CARS`, copying the format of a similar car. `bid` is the asking price in USD, as a plain number.
3. Use a neutral `id` such as `mustang66`. Never use a dealer's initials or stock number, because visitors can see it in the page source.
4. Run the checks below.

## Marking a car sold

1. Confirm with the owner that it has sold.
2. Remove it from `CARS` and add a card to the "Recently sold" section with the SOLD tag. Do not show the sale price unless the owner approves.
3. Its `/cars/` page disappears, so add a redirect to `/#listings` in `files-7/vercel.json`.

## Before anything goes live

1. Run `cd files-7 && node build-pages.js`. It must end with "Built the homepage and N car pages", with the right number of cars.
2. Check the homepage and one car page at phone and desktop width, with no errors in the browser console.
3. Test any button or form you touched. Do not submit test leads or make real payments.
4. Search the change for anything the business rules forbid.
5. Tell the owner what changed in one or two sentences, and get a yes before committing to `main`.

## Take care with

- **Quotes in `onclick` and `onerror`:** nested single quotes have broken the site before. Put the logic in a named function instead.
- **Stripe:** live payment links are in `STRIPE_LINKS`. Keep only one `goStripe()` function. Do not change links or prices without approval.
- **IDs and tags:** leave Analytics, AdSense, MailerLite group IDs and the `https://www.classicflips.com` canonical address alone unless asked.
- **Look:** dark luxury style, gold `#C9A84C` on near-black, Playfair Display headings, DM Sans text.
- **Scope:** change only what was asked. Mention other problems instead of fixing them unasked.
