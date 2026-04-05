# Chrome Extension Idea — Google Places Business Lead Extractor

## What Is This?

A Chrome browser extension that works on **Google Search → Places tab** (the page you see when you search something like "dubai saloons" and click on the "Places" tab). This page shows a list of local businesses on the left side and a map on the right side.

The goal of this extension is to **automatically collect contact information** of businesses shown on that page — but **only businesses that do NOT have a website**. These are potential leads for outreach, since they may need digital services.

---

## The Problem It Solves

When you search for local businesses on Google (e.g., "saloons in New York"), Google shows you a list of businesses with details like phone number, address, rating, and whether they have a website or not.

Manually going through each business, checking if they have a website, and writing down their info is **very slow and tedious**. This extension automates that entire process.

---

## How It Should Work (From the User's Point of View)

1. The user opens Google and searches for any type of business (e.g., "dubai saloons").
2. The user clicks on the **"Places" tab** in Google Search.
3. A list of businesses appears on the left side of the screen.
4. The user clicks the extension icon in the browser toolbar.
5. A small popup appears with two buttons: **START** and **END & SAVE**.
6. The user clicks **START** — the extension begins collecting data from the businesses shown on screen.
7. The user can **scroll down** to load more businesses. The extension keeps collecting as new results appear.
8. Even if the **page reloads** or the user navigates slightly, the extension **remembers** all previously collected data and continues — it does not reset.
9. When the user is done, they click **END & SAVE**.
10. A **CSV file downloads automatically** with a filename based on the current date and time (e.g., `2026-04-05_18-30-00.csv`).
11. The extension then resets and is ready for the next search session.

---

## What Data Should Be Collected

For each business that **does NOT have a website**, the extension should collect:

- **Business Name** (e.g., Jason Makki Salon)
- **Category / Type** (e.g., Barber shop, Hair extensions)
- **Phone Number** (e.g., 058 501 6669)
- **Address** (e.g., Al Mankhool Road, Dubai)
- **Rating** (e.g., 4.9 ⭐)
- **Total Number of Reviews** (e.g., 923 reviews)
- **Open / Closed Status** (e.g., Open, Closes 10pm)

> Businesses that already have a website button visible should be **skipped entirely**.

---

## The CSV File

- The file should contain all collected businesses as rows, with the above fields as columns.
- The filename should be the **date and time** when the user clicked END & SAVE (e.g., `2026-04-05_18-30-00.csv`).
- Each new session (START → END) creates a **new separate file**.
- Data from a previous session is **never mixed** into a new session's file.

---

## Important Behaviors

- **Persistent during session:** Once START is clicked, data is saved in the background. Page scrolls, reloads, or small navigations should NOT cause data loss.
- **No website = include. Has website = skip.** This is the core filter.
- **No duplicates:** If the same business appears twice while scrolling, it should only be saved once.
- **Live count:** The popup should show how many businesses have been collected so far, updating in real time.

---

## What This Extension Is NOT

- It does not work on Google Maps (maps.google.com). It only works on **Google Search → Places tab**.
- It does not open each business page to get more details. It only reads what is visible in the list.
- It does not send data anywhere online. Everything stays local on the user's computer.
- It does not collect emails (Google does not show emails on this page).
