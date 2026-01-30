// Background service worker for WAnote extension

// Open sidepanel when clicking the extension icon
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

// Set up alarm for auto-cleanup (runs every hour)
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('cleanup', { periodInMinutes: 60 });
});

// Handle alarm for cleanup
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'cleanup') {
    // Send message to sidepanel to trigger cleanup
    chrome.runtime.sendMessage({ action: 'cleanup' }).catch(() => {
      // Sidepanel might not be open, that's OK
    });
  }
});
