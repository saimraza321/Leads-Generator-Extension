/**
 * Google Places Lead Extractor — Content Script
 * 
 * Injected into Google Search pages. Scrapes business listings
 * from the Places tab, filtering out businesses that have a website.
 * Uses MutationObserver to detect newly loaded listings on scroll.
 */

(function () {
  'use strict';

  let observer = null;
  let isCollecting = false;
  let seenCids = new Set();
  let scanDebounceTimer = null;

  /**
   * Check if we're on a Google Places/Local tab
   */
  function isPlacesTab() {
    const url = window.location.href;
    return url.includes('tbm=lcl') || url.includes('udm=1');
  }

  /**
   * Extract data from a single business listing element.
   * Returns null if the business has a website or data can't be extracted.
   */
  function extractListing(listingLink) {
    try {
      const cid = listingLink.getAttribute('data-cid');
      if (!cid) {
        console.log('[Lead Extractor] Listing missing data-cid, skipping.');
        return null;
      }
      if (seenCids.has(cid)) return null;

      // Check if this business has a "Website" button
      const parent = listingLink.closest('.VkpGBb') || listingLink.parentElement?.parentElement;
      if (parent) {
        const allLinks = parent.querySelectorAll('a');
        for (const link of allLinks) {
          if (link === listingLink) continue;
          const spans = link.querySelectorAll('span');
          for (const span of spans) {
            if (span.textContent.trim().toLowerCase() === 'website') {
              console.log(`[Lead Extractor] Skipped (has website): ${cid}`);
              return null;
            }
          }
        }
      }

      const details = listingLink.querySelector('.rllt__details') || listingLink.querySelector('[jsname="MZArnb"]');
      if (!details) {
        console.log(`[Lead Extractor] No details found for CID: ${cid}`);
        return null;
      }

      const divs = Array.from(details.querySelectorAll(':scope > div'));
      if (divs.length === 0) return null;

      // 1. Business Name (Child 0)
      const nameEl = details.querySelector('.OSrXXb') || details.querySelector('[role="heading"] span');
      const name = nameEl ? nameEl.textContent.trim() : '';
      if (!name) return null;

      // 2. Rating & Reviews (Child 1)
      let rating = '';
      let reviews = '';
      const ratingEl = details.querySelector('.Y0A0hc[aria-label]') || details.querySelector('[role="img"][aria-label]');
      if (ratingEl) {
        const ariaLabel = ratingEl.getAttribute('aria-label') || '';
        const ratingMatch = ariaLabel.match(/Rated\s+([\d.]+)\s+out\s+of\s+5/i);
        if (ratingMatch) rating = ratingMatch[1];
        const reviewMatch = ariaLabel.match(/([\d,]+)\s+(?:user\s+)?reviews?/i);
        if (reviewMatch) reviews = reviewMatch[1].replace(/,/g, '');
      }

      // 3. Category (Child 1 - same as rating)
      let category = '';
      if (divs.length > 1) {
        const catDiv = divs[1];
        const text = catDiv.textContent.trim();
        const parts = text.split('·').map(p => p.trim());
        if (parts.length > 1) {
          category = parts[parts.length - 1];
        } else if (!ratingEl) {
          category = text;
        }
      }

      // 4. Address (Child 2)
      let address = '';
      if (divs.length > 2) {
        const addrDiv = divs[2];
        const text = addrDiv.textContent.trim();
        const parts = text.split('·').map(p => p.trim());
        address = parts[parts.length - 1];
      }

      // 5. Status & Phone (Child 3 or hidden aria-labels)
      let status = '';
      let phone = '';

      // --- NEW: Priority 1 - Search for hidden accessibility labels ("Call phone number ...") ---
      const callIcon = listingLink.querySelector('span[aria-label*="Call phone number"]') 
                       || parent.querySelector('span[aria-label*="Call phone number"]');
      if (callIcon) {
        const ariaLabel = callIcon.getAttribute('aria-label');
        const phoneMatch = ariaLabel.match(/Call\s+phone\s+number\s+(.+)$/i);
        if (phoneMatch) {
          phone = phoneMatch[1].trim();
          console.log(`[Lead Extractor] Found phone in aria-label: ${phone}`);
        }
      }

      // --- Priority 2 - Search for any element with data-phone-number (sometimes present in list) ---
      if (!phone) {
        const dataPhoneEl = parent.querySelector('[data-phone-number]');
        if (dataPhoneEl) {
          phone = dataPhoneEl.getAttribute('data-phone-number');
          console.log(`[Lead Extractor] Found phone in data-phone-number: ${phone}`);
        }
      }

      // --- Priority 3 - Text Parsing Fallback ---
      for (let i = 1; i < divs.length; i++) {
        const text = divs[i].textContent.trim();
        
        // Skip review snippets (usually in quotes or long text)
        if (text.startsWith('"') || text.length > 100) continue;

        // Look for phone number pattern
        const phoneMatch = text.match(/((?:\+?\s?[\d\s-]{7,}))/);
        if (phoneMatch) {
          const parts = text.split('·').map(p => p.trim());
          if (parts.length >= 2) {
            const p = parts[parts.length - 1];
            // Only update if we didn't find a better one via aria-label
            if (!phone && /[\d\s-]{7,}/.test(p)) phone = p;
            status = parts.slice(0, parts.length - 1).join(' · ');
          } else {
            if (!phone) phone = text;
          }
          if (phone) break; 
        }
        
        // Fallback for status if phone not found yet
        if (!status && (text.includes('Open') || text.includes('Closed'))) {
          const parts = text.split('·').map(p => p.trim());
          status = parts[0];
          if (!phone && parts.length > 1) phone = parts[parts.length - 1];
        }
      }

      // Clean up phone (sometimes it has weird trailing spaces)
      if (phone) phone = phone.replace(/\s+/g, ' ').trim();

      seenCids.add(cid);
      console.log(`[Lead Extractor] + Found Lead: ${name} | Phone: ${phone || 'N/A'} | Status: ${status || 'N/A'}`);

      return {
        cid,
        name,
        category,
        phone,
        address,
        rating,
        reviews,
        status
      };
    } catch (e) {
      console.error('[Lead Extractor] Error extracting listing:', e);
      return null;
    }
  }

  /**
   * Scan all visible listings and send new ones to the background script
   */
  function scanListings() {
    if (!isCollecting || !isPlacesTab()) return;

    console.log('[Lead Extractor] Scanning for listings...');
    const listingLinks = document.querySelectorAll('a.rllt__link[data-cid]');
    const newLeads = [];

    listingLinks.forEach(link => {
      const lead = extractListing(link);
      if (lead) {
        newLeads.push(lead);
      }
    });

    if (newLeads.length > 0) {
      console.log(`[Lead Extractor] Sending ${newLeads.length} new leads to background.`);
      chrome.runtime.sendMessage({
        action: 'newLeads',
        leads: newLeads
      });
    } else {
      console.log('[Lead Extractor] No new leads found in this scan.');
    }
  }

  /**
   * Debounced scan — avoids excessive scanning during rapid DOM changes
   */
  function debouncedScan() {
    if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
    scanDebounceTimer = setTimeout(scanListings, 300);
  }

  /**
   * Start observing the DOM for new listings
   */
  function startObserving() {
    if (observer) observer.disconnect();

    console.log('[Lead Extractor] Starting MutationObserver.');
    const container = document.querySelector('[id="search"]') 
      || document.querySelector('[id="rcnt"]')
      || document.querySelector('[id="main"]')
      || document.body;

    observer = new MutationObserver((mutations) => {
      let hasRelevantChanges = false;
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          hasRelevantChanges = true;
          break;
        }
      }
      if (hasRelevantChanges) {
        debouncedScan();
      }
    });

    observer.observe(container, {
      childList: true,
      subtree: true
    });

    scanListings();
  }

  /**
   * Stop observing
   */
  function stopObserving() {
    if (observer) {
      console.log('[Lead Extractor] Stopping MutationObserver.');
      observer.disconnect();
      observer = null;
    }
  }

  /**
   * Initialize — ask the background script if we should be collecting
   * (session might be active from before a page reload)
   */
  async function init() {
    console.log('[Lead Extractor] Content script initialized.');
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getState' });
      if (response && response.isCollecting) {
        console.log('[Lead Extractor] Resuming collection session.');
        isCollecting = true;
        seenCids = new Set(response.seenCids || []);
        if (isPlacesTab()) {
          startObserving();
        }
      }
    } catch (e) {
      console.log('[Lead Extractor] Waiting for activation via popup.');
    }
  }

  /**
   * Listen for messages from the background script
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log(`[Lead Extractor] Message received: ${message.action}`);
    if (message.action === 'startScan') {
      isCollecting = true;
      seenCids = new Set(message.seenCids || []);
      if (isPlacesTab()) {
        console.log('[Lead Extractor] Starting scan process.');
        startObserving();
        sendResponse({ status: 'scanning' });
      } else {
        console.log('[Lead Extractor] Not on a Places tab, cannot start scan.');
        sendResponse({ status: 'not_places_tab' });
      }
    } else if (message.action === 'stopScan') {
      isCollecting = false;
      stopObserving();
      console.log('[Lead Extractor] Scan process stopped.');
      sendResponse({ status: 'stopped' });
    } else if (message.action === 'ping') {
      sendResponse({ status: 'alive', isPlacesTab: isPlacesTab() });
    }
    return true; 
  });

  init();

  let scrollTimer = null;
  window.addEventListener('scroll', () => {
    if (!isCollecting || !isPlacesTab()) return;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(scanListings, 500);
  }, { passive: true });

})();

