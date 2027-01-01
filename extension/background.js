chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'ask-cody-selection',
    title: 'Hỏi coDY Bot về "%s"',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === 'ask-cody-selection' && info.selectionText) {
    chrome.storage.local.set({ pendingQuery: info.selectionText.trim() });
  }
});
