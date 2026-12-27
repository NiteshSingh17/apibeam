import { useCallback, useEffect } from 'react';
import { useMessageHandler } from '../../shared/useMessageHandler';
import { getSiteConfig } from '../../shared/siteConfig';
import { findElement, waitForElement } from '../../shared/utils';

// The test ids come first: aria-labels change with the user's language.
const BUILT_IN = {
  selectors: {
    input: [
      '[data-testid="chat-input"][contenteditable="true"]',
      'div[contenteditable="true"].ProseMirror',
    ],
    sendButton: ['button[data-testid="chat-input-send"]', 'button[aria-label="Send message"]'],
  },
};

// The send button stays disabled until the editor has registered the text.
const waitForSendButton = (selectors: string[], timeout = 5000): Promise<HTMLButtonElement | null> =>
  new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const button = findElement<HTMLButtonElement>(selectors);
      if (button && !button.disabled) return resolve(button);
      if (Date.now() - start > timeout) return resolve(null);
      setTimeout(check, 200);
    };
    check();
  });

export const Claude = () => {
  const sendToChat = useCallback(
    async (content: { route: string; body: object }, prompt: string, useTemporaryChat?: boolean) => {
      const { selectors } = await getSiteConfig('claude', BUILT_IN);
      const editor = (await waitForElement(selectors.input)) as HTMLElement | null;
      if (!editor) {
        console.error('[ApiBeam Claude] Could not find Claude input editor');
        return;
      }

      const text = `${prompt ? prompt + '\n' : ''}Route: ${content.route}\nPayload: ${JSON.stringify(content.body)}`;

      editor.focus();
      editor.innerText = text;

      const sendButton = await waitForSendButton(selectors.sendButton);
      if (!sendButton) {
        console.error('[ApiBeam Claude] Send button is missing or still disabled');
        return;
      }
      sendButton.click();
    },
    []
  );

  const runLastScript = (json: object) => {
    if (json) {
      chrome.runtime.sendMessage({ type: 'question_answer', content: json });
    }
  };

  useMessageHandler(sendToChat);

  useEffect(() => {
    // Inject Claude loader into page world
    const newScript = document.createElement('script');
    newScript.src = chrome.runtime.getURL('loader-claude.js');
    document.body.appendChild(newScript);
    newScript.onload = () => {
      window.addEventListener('message', (event) => {
        if (event.source !== window) return;
        const { data } = event.data || {};
        runLastScript(data);
      });
    };
  }, []);

  return <div />;
};
