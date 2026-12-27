/** Returns the match for the first selector that has one. */
export const findElement = <T extends Element = HTMLElement>(selectors: string[]): T | null => {
  for (const selector of selectors) {
    const element = document.querySelector<T>(selector);
    if (element) return element;
  }
  return null;
};

export const waitForElement = (selectors: string[], timeout = 10000): Promise<Element | null> =>
  new Promise((resolve) => {
    const el = findElement(selectors);
    if (el) return resolve(el);
    const observer = new MutationObserver(() => {
      const found = findElement(selectors);
      if (found) {
        observer.disconnect();
        resolve(found);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { observer.disconnect(); resolve(null); }, timeout);
  });
