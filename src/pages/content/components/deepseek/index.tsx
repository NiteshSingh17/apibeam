import { useCallback, useEffect } from 'react';
import { useMessageHandler } from '../../shared/useMessageHandler';
import { getSiteConfig } from '../../shared/siteConfig';
import { findElement, waitForElement } from '../../shared/utils';

const BUILT_IN = {
  selectors: {
    input: ['textarea[placeholder*="deepseek" i]', 'textarea.ds-scroll-area'],
    sendButton: [
      'div[role="button"].ds-button--primary.ds-button--circle',
      'button.ds-button--primary',
    ],
  },
};

// The send button stays disabled until the page has registered the text.
const waitForSendButton = (selectors: string[], timeout = 5000): Promise<HTMLElement | null> =>
  new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const button = findElement(selectors);
      const disabled =
        button?.classList.contains('ds-button--disabled') ||
        button?.getAttribute('aria-disabled') === 'true' ||
        button?.hasAttribute('disabled');
      if (button && !disabled) return resolve(button);
      if (Date.now() - start > timeout) return resolve(null);
      setTimeout(check, 200);
    };
    check();
  });

export const DeepSeek = () => {
  const sendToChat = useCallback(
    async (content: { route: string; body: object }, prompt: string) => {
      const { selectors } = await getSiteConfig('deepseek', BUILT_IN);
      const editor = (await waitForElement(selectors.input)) as HTMLTextAreaElement | null;
      if (!editor) {
        console.error('[ApiBeam DeepSeek] Could not find the DeepSeek input');
        return;
      }

      const text = `${prompt ? prompt + '\n' : ''}Route: ${content.route}\nPayload: ${JSON.stringify(content.body)}`;

      editor.focus();

      // React only notices the change when the native setter is used.
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(editor, text);
      } else {
        editor.value = text;
      }
      editor.dispatchEvent(new Event('input', { bubbles: true }));

      const sendButton = await waitForSendButton(selectors.sendButton);
      if (!sendButton) {
        console.error('[ApiBeam DeepSeek] Send button is missing or still disabled');
        return;
      }
      sendButton.click();
    },
    []
  );

  useMessageHandler(sendToChat);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data?.data) return;
      chrome.runtime.sendMessage({ type: 'question_answer', content: event.data.data });
    };
    window.addEventListener('message', onMessage);

    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('loader-deepseek.js');
    script.onerror = () => console.error('[ApiBeam DeepSeek] DeepSeek blocked the reply reader');
    document.body.appendChild(script);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return null;
};
