/**
 * background.js — Minimal service worker.
 * Currently only used to forward settings changes. Required by Manifest V3 even
 * if trivial — we'll extend it later for icon badge state.
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ llmcmd_enabled: true });
});