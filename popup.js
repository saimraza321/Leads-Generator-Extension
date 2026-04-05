/**
 * Google Places Lead Extractor — Popup Script
 * 
 * Handles the popup UI: START/END buttons, live counter updates,
 * and communication with the background service worker.
 */

(function () {
  'use strict';

  const startBtn = document.getElementById('startBtn');
  const endBtn = document.getElementById('endBtn');
  const whatsappBtn = document.getElementById('whatsappBtn');
  const leadCount = document.getElementById('leadCount');
  const statusBadge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  const infoText = document.getElementById('infoText');

  /**
   * Update the UI to reflect the current state
   */
  function updateUI(isCollecting, count) {
    console.log(`[Lead Extractor Popup] Updating UI: isCollecting=${isCollecting}, count=${count}`);
    leadCount.textContent = count;

    if (isCollecting) {
      statusBadge.className = 'status-badge collecting';
      statusText.textContent = 'Collecting...';
      startBtn.disabled = true;
      endBtn.disabled = false;
      whatsappBtn.disabled = count === 0;
      infoText.textContent = 'Scroll down to load more businesses';
    } else {
      statusBadge.className = 'status-badge idle';
      statusText.textContent = 'Idle';
      startBtn.disabled = false;
      endBtn.disabled = true;
      whatsappBtn.disabled = count === 0;
      infoText.textContent = 'Navigate to Google Search → Places tab to begin';
    }
  }

  /**
   * Animate the counter bump effect
   */
  function bumpCounter() {
    leadCount.classList.add('bump');
    setTimeout(() => leadCount.classList.remove('bump'), 200);
  }

  /**
   * Initialize popup — get current state from background
   */
  async function init() {
    console.log('[Lead Extractor Popup] Popup opened, requesting state.');
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getState' });
      if (response) {
        updateUI(response.isCollecting, response.count);
      }
    } catch (e) {
      console.error('[Lead Extractor Popup] Init error:', e);
    }
  }

  /**
   * START button click handler
   */
  startBtn.addEventListener('click', async () => {
    console.log('[Lead Extractor Popup] START button clicked.');
    startBtn.disabled = true;
    infoText.textContent = 'Starting collection...';

    try {
      const response = await chrome.runtime.sendMessage({ action: 'start' });
      if (response && response.status === 'started') {
        console.log('[Lead Extractor Popup] Collection started successfully.');
        updateUI(true, 0);
      } else {
        console.log('[Lead Extractor Popup] Failed to start collection:', response);
        infoText.textContent = 'Could not start — make sure you\'re on a Google page';
        startBtn.disabled = false;
      }
    } catch (e) {
      console.error('[Lead Extractor Popup] Start error:', e);
      infoText.textContent = 'Error starting collection';
      startBtn.disabled = false;
    }
  });

  /**
   * END & SAVE button click handler
   */
  endBtn.addEventListener('click', async () => {
    console.log('[Lead Extractor Popup] END & SAVE button clicked.');
    endBtn.disabled = true;
    statusBadge.className = 'status-badge saving';
    statusText.textContent = 'Saving...';
    infoText.textContent = 'Generating CSV file...';

    try {
      const response = await chrome.runtime.sendMessage({ action: 'endAndSave' });
      if (response && response.status === 'saved') {
        console.log('[Lead Extractor Popup] Collection ended and CSV saved.');
        updateUI(false, 0);
        infoText.textContent = 'CSV downloaded! Ready for next session.';
      }
    } catch (e) {
      console.error('[Lead Extractor Popup] Save error:', e);
      infoText.textContent = 'Error saving file';
      endBtn.disabled = false;
    }
  });

  /**
   * WhatsApp button click handler
   */
  whatsappBtn.addEventListener('click', async () => {
    console.log('[Lead Extractor Popup] WHATSAPP button clicked.');
    
    // First, get the current leads from the background script
    let leads = [];
    try {
      // We need to ask background for the ACTUAL leads array, not just the count
      // Let's modify background.js to return the leads array in getState
      const response = await chrome.runtime.sendMessage({ action: 'getLeads' });
      leads = response.leads || [];
    } catch (e) {
      console.error('[Lead Extractor Popup] Error fetching leads:', e);
      infoText.textContent = 'Error fetching leads';
      return;
    }

    if (leads.length === 0) {
      infoText.textContent = 'No leads to send!';
      return;
    }

    whatsappBtn.disabled = true;
    infoText.textContent = 'Connecting to Python server...';

    try {
      const serverResponse = await fetch('http://localhost:5000/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leads: leads,
          template: `Hi *{name}*! 👋

I came across your business and I must say, your work looks really impressive! 🙌

I noticed *{name}* doesn't have a website yet — and honestly, that's a big opportunity waiting for you. Most people in Dubai search online before visiting any business. A simple, professional website can bring you more customers every single day, even while you sleep. 😊

I'm a freelance web developer and I help small businesses in Dubai get online quickly and affordably. No complicated process — I handle everything for you.

✅ Professional design
✅ Mobile friendly
✅ Ready in just a few days
✅ Very affordable price

Would you be open to a quick 5-minute chat? I'd love to help *{name}* grow online! 🚀

Looking forward to hearing from you!`
        })
      });

      const result = await serverResponse.json();
      console.log('[Lead Extractor Popup] Server response:', result);
      
      if (result.status === 'success') {
        infoText.textContent = `Automation started! Sent: ${result.details.successful}, Failed: ${result.details.failed}`;
      } else {
        infoText.textContent = 'Server error: ' + result.message;
      }
    } catch (e) {
      console.error('[Lead Extractor Popup] Server connection failed:', e);
      infoText.textContent = 'Python server is not running! Please start server.py first.';
    } finally {
      whatsappBtn.disabled = false;
    }
  });

  /**
   * Listen for count updates from the background script
   */
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'countUpdate') {
      console.log(`[Lead Extractor Popup] Received count update: ${message.count}`);
      leadCount.textContent = message.count;
      whatsappBtn.disabled = message.count === 0;
      bumpCounter();
    }
  });

  // Initialize on popup open
  init();

})();
