# Google Places Lead Extractor & WhatsApp Automator

A powerful Chrome extension designed to extract business leads from Google Search "Places" results. It specifically filters for businesses without websites and allows you to automate personalized WhatsApp outreach using a local Python server.

## Features

- **Smart Filtering**: Automatically identifies businesses that do not have a website.
- **Dynamic Extraction**: Uses MutationObserver to capture new results as you scroll.
- **Data Collected**: Name, Category, Phone, Address, Rating, Reviews, and Status.
- **Deduplication**: Prevents duplicate entries using unique Google `data-cid`.
- **CSV Export**: Download leads instantly with one click.
- **WhatsApp Automation**: Send personalized messages to all leads via your local WhatsApp Web session.

---

## 🛠 Installation

### 1. Chrome Extension
1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked**.
4. Select the path where you downloaded this folder (the main root directory).
5. The extension icon will appear in your toolbar.

### 2. Python Server (for WhatsApp Automation)
1. Ensure you have [Python](https://www.python.org/downloads/) installed.
2. Ensure you have **Google Chrome** installed.
3. Open a terminal/command prompt in the `Python-Server` folder.
4. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
5. Start the server:
   ```bash
   python server.py
   ```
   *The server will use **Selenium** to open a single Chrome window and send messages automatically.*

---

## 🚀 How to Use

### Step 1: Lead Extraction
1. Go to [Google Search](https://www.google.com) and search for a category (e.g., `"Saloons in Dubai"`).
2. Click on the **Places** tab (or "View all" in the map pack).
3. Click the extension icon and hit **START**.
4. Scroll down the list of results. The extension will automatically count leads without websites.

### Step 2: Save or Automate
- **DOWNLOAD CSV**: Click **END & SAVE** to get a timestamped CSV file.
- **WHATSAPP**: 
  1. Ensure your **Python Server** is running (`python server.py`).
  2. Click **WHATSAPP** in the extension popup.
  3. A new Chrome window will open. **Scan the QR code** (only needed once).
  4. The script will then send messages to each lead automatically in the **same tab**.

---

## ⚠️ Important Notes

- **One Window, One Tab**: The Selenium bot uses a single window to avoid clutter. 
- **Automated Sending**: The script waits for the "Send" button to appear and clicks it for you.
- **Human-like Delays**: There are built-in random delays (5-10s) between messages to protect your account from being flagged.

---

## Technical Stack
- **Extension**: Manifest V3, JavaScript, Vanilla CSS.
- **Server**: Python, Flask, PyWhatKit.

Developed for high-efficiency lead generation.
