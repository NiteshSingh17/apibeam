import { useCallback, useEffect, useRef } from 'react';
import { useMessageHandler } from '../../shared/useMessageHandler';
import { getSiteConfig } from '../../shared/siteConfig';
import { findElement, waitForElement } from '../../shared/utils';

const BUILT_IN = {
  selectors: {
    // Google shows people one of two page designs; the older one comes first.
    input: [
      'rich-textarea .ql-editor[contenteditable="true"]',
      '[data-test-id="prompt-input"][contenteditable="true"]',
    ],
    // In the older design the same button carries "stop" while Gemini answers.
    sendButton: ['.send-button:not(.stop)', 'button[data-test-id="send-button"]'],
    temporaryChatButton: ['[data-test-id="temp-chat-button"]'],
  },
};

const insertText = (editor: HTMLElement, text: string) => {
  editor.focus();
  document.getSelection()?.selectAllChildren(editor);
  // Gemini blocks innerHTML, and its editor tracks real text input.
  if (document.execCommand('insertText', false, text) && editor.textContent?.trim()) return;
  editor.textContent = text;
  editor.dispatchEvent(new Event('input', { bubbles: true }));
};

const waitForSendButton = (selectors: string[], timeout = 5000): Promise<HTMLElement | null> =>
  new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const host = findElement(selectors);
      // Newer layouts wrap the real button in <gem-icon-button>.
      const button = host?.querySelector<HTMLButtonElement>('button') ?? host;
      const disabled = [host, button].some(
        (el) => el?.getAttribute('aria-disabled') === 'true' || el?.hasAttribute('disabled')
      );
      if (button && !disabled) return resolve(button);
      if (Date.now() - start > timeout) return resolve(null);
      setTimeout(check, 200);
    };
    check();
  });

export const Gemini = () => {
  const openedTemporaryChat = useRef(false);

  const sendToChat = useCallback(
    async (content: { route: string; body: object }, prompt: string, useTemporaryChat?: boolean) => {
      const { selectors } = await getSiteConfig('gemini', BUILT_IN);
      if (!(await waitForElement(selectors.input))) {
        console.error('[ApiBeam Gemini] Could not find the Gemini input');
        return;
      }

      if (useTemporaryChat && !openedTemporaryChat.current) {
        const toggle = (await waitForElement(selectors.temporaryChatButton, 3000)) as HTMLElement | null;
        if (toggle) {
          toggle.click();
          openedTemporaryChat.current = true;
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else {
          console.warn('[ApiBeam Gemini] No temporary chat button, using a normal chat');
        }
      }

      // Opening a temporary chat can replace the editor, so look it up again.
      const editor = (await waitForElement(selectors.input)) as HTMLElement | null;
      if (!editor) return;
      insertText(
        editor,
        `${prompt ? prompt + '\n' : ''}Route: ${content.route}\nPayload: ${JSON.stringify(content.body)}`
      );

      const sendButton = await waitForSendButton(selectors.sendButton);
      if (!sendButton) {
        console.error('[ApiBeam Gemini] Send button is missing or still disabled');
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
    script.src = chrome.runtime.getURL('loader-gemini.js');
    script.onerror = () => console.error('[ApiBeam Gemini] Gemini blocked the reply reader');
    document.body.appendChild(script);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return null;
};
