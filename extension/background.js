const POPUP_WIDTH = 380;
const POPUP_HEIGHT = 640;
const MARGIN = 16;

let popupWindowId = null;

async function focusExistingPopup() {
  if (popupWindowId === null) return false;
  try {
    await chrome.windows.get(popupWindowId);
    await chrome.windows.update(popupWindowId, { focused: true });
    return true;
  } catch (e) {
    popupWindowId = null;
    return false;
  }
}

async function computeTopRightPosition() {
  let left = MARGIN;
  const top = MARGIN;
  try {
    const displays = await chrome.system.display.getInfo();
    const primary = displays.find((d) => d.isPrimary) || displays[0];
    if (primary) {
      left = primary.bounds.left + primary.bounds.width - POPUP_WIDTH - MARGIN;
    }
  } catch (e) {
    // system.display unavailable; fall back to a default corner offset.
  }
  return { left: Math.max(0, Math.round(left)), top: Math.max(0, Math.round(top)) };
}

chrome.action.onClicked.addListener(async () => {
  if (await focusExistingPopup()) return;

  const { left, top } = await computeTopRightPosition();
  const win = await chrome.windows.create({
    url: chrome.runtime.getURL('popup.html'),
    type: 'popup',
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    left,
    top,
  });
  popupWindowId = win.id;
});

chrome.windows.onRemoved.addListener((closedId) => {
  if (closedId === popupWindowId) {
    popupWindowId = null;
  }
});
