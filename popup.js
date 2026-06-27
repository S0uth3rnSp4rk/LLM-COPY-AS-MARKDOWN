const ENABLED_KEY = 'llmcmd_enabled';
const $ = (s) => document.querySelector(s);

const toggle = $('#toggle');
chrome.storage.local.get([ENABLED_KEY], (res) => {
  const enabled = res[ENABLED_KEY] !== false;
  toggle.classList.toggle('on', enabled);
});

toggle.addEventListener('click', () => {
  const next = !toggle.classList.contains('on');
  toggle.classList.toggle('on', next);
  chrome.storage.local.set({ [ENABLED_KEY]: next });
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    for (const t of tabs) {
      chrome.tabs.sendMessage(t.id, { type: 'LLMCMD_SET_ENABLED', value: next });
    }
  });
});