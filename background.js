/**
 * Google Places Lead Extractor — Background Service Worker
 * 
 * Manages session state, stores collected leads, handles CSV export,
 * and coordinates between popup and content script.
 */

/**
 * Save the current state to session storage
 */
async function saveState(state) {
  await chrome.storage.session.set(state);
}

/**
 * Get the current state from session storage
 */
async function getState() {
  const data = await chrome.storage.session.get([
    'isCollecting',
    'collectedLeads',
    'seenCids'
  ]);
  return {
    isCollecting: data.isCollecting || false,
    collectedLeads: data.collectedLeads || [],
    seenCids: data.seenCids || []
  };
}

/**
 * Generate CSV content from leads array
 */
function generateCSV(leads) {
  const headers = [
    'Business Name',
    'Category',
    'Phone Number',
    'Address',
    'Rating',
    'Total Reviews',
    'Open/Closed Status'
  ];

  const escapeCSV = (value) => {
    if (!value) return '';
    const str = String(value);
    // Escape quotes and wrap in quotes if contains comma, quote, or newline
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  };

  const rows = leads.map(lead => [
    escapeCSV(lead.name),
    escapeCSV(lead.category),
    escapeCSV(lead.phone),
    escapeCSV(lead.address),
    escapeCSV(lead.rating),
    escapeCSV(lead.reviews),
    escapeCSV(lead.status)
  ].join(','));

  return headers.join(',') + '\n' + rows.join('\n');
}

/**
 * Download CSV file
 */
function downloadCSV(csvContent) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const filename = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}.csv`;

  // Convert to Base64 data URI for Manifest V3 compatibility
  const base64Data = btoa(unescape(encodeURIComponent(csvContent)));
  const dataUrl = `data:text/csv;base64,${base64Data}`;

  chrome.downloads.download({
    url: dataUrl,
    filename: filename,
    saveAs: true
  });
}

/**
 * Send startScan message to the active tab's content script
 */
async function startCollection(tabId) {
  console.log(`[Lead Extractor] Starting collection for tab: ${tabId}`);
  const state = await getState();
  
  await saveState({
    isCollecting: true,
    collectedLeads: state.collectedLeads,
    seenCids: state.seenCids
  });

  try {
    const response = await chrome.tabs.sendMessage(tabId, {
      action: 'startScan',
      seenCids: state.seenCids
    });
    console.log('[Lead Extractor] content.js response:', response);
  } catch (e) {
    console.error('[Lead Extractor] Could not reach content script:', e);
  }
}

/**
 * Stop collection and download CSV
 */
async function endAndSave(tabId) {
  console.log(`[Lead Extractor] Ending collection for tab: ${tabId}`);
  const state = await getState();

  try {
    await chrome.tabs.sendMessage(tabId, { action: 'stopScan' });
    console.log('[Lead Extractor] Sent stopScan to content script.');
  } catch (e) {
    console.log('[Lead Extractor] Content script not reached during stop.');
  }

  if (state.collectedLeads.length > 0) {
    console.log(`[Lead Extractor] Generating CSV for ${state.collectedLeads.length} leads.`);
    const csv = generateCSV(state.collectedLeads);
    downloadCSV(csv);
  } else {
    console.log('[Lead Extractor] No leads to save.');
  }

  await saveState({
    isCollecting: false,
    collectedLeads: [],
    seenCids: []
  });
  console.log('[Lead Extractor] Session reset.');
}

/**
 * Listen for messages from popup and content script
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log(`[Lead Extractor] BG Message: ${message.action}`);
  
  if (message.action === 'start') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]) {
        await startCollection(tabs[0].id);
        sendResponse({ status: 'started' });
      } else {
        sendResponse({ status: 'no_tab' });
      }
    });
    return true; 

  } else if (message.action === 'endAndSave') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]) {
        await endAndSave(tabs[0].id);
        sendResponse({ status: 'saved' });
      } else {
        sendResponse({ status: 'no_tab' });
      }
    });
    return true; 

  } else if (message.action === 'newLeads') {
    (async () => {
      const state = await getState();
      const existingCids = new Set(state.seenCids);
      let newCount = 0;

      console.log(`[Lead Extractor] Received ${message.leads.length} leads from content script.`);

      for (const lead of message.leads) {
        if (!existingCids.has(lead.cid)) {
          existingCids.add(lead.cid);
          state.collectedLeads.push(lead);
          newCount++;
        }
      }

      if (newCount > 0) {
        console.log(`[Lead Extractor] Added ${newCount} new unique leads. Total: ${state.collectedLeads.length}`);
        state.seenCids = Array.from(existingCids);
        await saveState(state);

        try {
          chrome.runtime.sendMessage({
            action: 'countUpdate',
            count: state.collectedLeads.length
          });
        } catch (e) {}
      } else {
        console.log('[Lead Extractor] No new unique leads in this batch.');
      }

      sendResponse({ added: newCount, total: state.collectedLeads.length });
    })();
    return true; 

  } else if (message.action === 'getLeads') {
    getState().then(state => {
      console.log(`[Lead Extractor] Supplying ${state.collectedLeads.length} leads to popup.`);
      sendResponse({ leads: state.collectedLeads });
    });
    return true; 

  } else if (message.action === 'getState') {
    // From popup or content script — get current state
    getState().then(state => {
      console.log(`[Lead Extractor] Supplying state: isCollecting=${state.isCollecting}, count=${state.collectedLeads.length}`);
      sendResponse({
        isCollecting: state.isCollecting,
        count: state.collectedLeads.length,
        seenCids: state.seenCids
      });
    });
    return true; 
  }
});


