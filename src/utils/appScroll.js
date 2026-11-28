// The admin shell scrolls the document on phones and its own content on desktop.
export function getAppScrollElement(element) {
  if (!element) return null;
  return element.closest('.admin-shell--mobile')
    ? document.scrollingElement
    : element.closest('.app-content');
}
