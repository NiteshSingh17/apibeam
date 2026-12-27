import { useCallback, useEffect } from 'react';
import { useMessageHandler } from '../../shared/useMessageHandler';
import { getSiteConfig } from '../../shared/siteConfig';
import { findElement, waitForElement } from '../../shared/utils';

// ChatGPT keeps the previous conversation in the DOM, hidden, with its own
// composer. Everything must be scoped to the active page.
const ACTIVE_PAGE = '[data-app-shell-active-page="true"]';

const BUILT_IN = {
  selectors: {
    // Logged-in layout, the older one some accounts may still get, then the
    // separate logged-out site, which uses a plain textarea.
    input: [
      `${ACTIVE_PAGE} [data-composer-input] [contenteditable="true"]`,
      '#prompt-textarea',
      'textarea[data-mobile-composer-prompt]',
    ],
    // Only the old layout has this hidden form field.
    formInput: ['[name="prompt-textarea"]'],
    // With an empty composer the primary button starts a voice call, so exclude it.
    sendButton: [
      `${ACTIVE_PAGE} button[data-composer-primary-action]:not([data-composer-voice-start])`,
      '#composer-submit-button',
      'button[data-composer-submit]',
    ],
  },
  labels: { thinkingToggle: ['Think'] },
};

const findThinkingToggle = (input: Element, labels: string[]): HTMLElement | null => {
  const composer = input.closest('form') ?? document;
  const buttons = Array.from(composer.querySelectorAll<HTMLElement>('button'));

  return (
    buttons.find((button) =>
      Array.from(button.querySelectorAll('span')).some(
        (span) => labels.includes(span.textContent?.trim() ?? '')
      )
    ) ?? null
  );
};

type ThinkingEffort = 'high' | 'off';

const dispatchPointerEvents = (el: Element) => {
  const rect = el.getBoundingClientRect();
  const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] as const;
  for (const t of types) {
    el.dispatchEvent(
      new PointerEvent(t, {
        bubbles: true,
        cancelable: true,
        clientX: rect.x + 5,
        clientY: rect.y + 5,
        button: 0,
      })
    );
  }
  (el as HTMLElement).click();
};

const resolveEffort = (req: ThinkingRequest): ThinkingEffort | null => {
  if (req === null) return 'off';
  const effort = req.effort;
  if (typeof effort === 'string') {
    const e = effort.toLowerCase();
    if (e === 'high') return 'high';
    return 'off';
  }
  return 'off';
};

type ThinkingRequest = { effort?: string | number | boolean | null; enabled?: boolean } | null;

const parseThinkingRequestBody = (body: object | undefined): ThinkingRequest => {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, undefined | { effort?: string }>;
  if(b?.reasoning && b.reasoning.effort){
    return { effort: b.reasoning['effort'] }
  }
  return { effort: 'off' }
};

const setThinking = (req: ThinkingRequest, toggle: HTMLElement | null) => {
  const effort = resolveEffort(req);
  if (effort === null || !toggle) return;

  const thinkingEnabled = toggle.getAttribute('aria-pressed') === 'true';
  if (thinkingEnabled !== (effort === 'high')) dispatchPointerEvents(toggle);
};

const setInputText = (input: Element, text: string) => {
  if (input instanceof HTMLTextAreaElement) {
    // The page only notices the text, and shows Send, after an input event.
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  input.innerHTML = text;
};

// The logged-out site hides Send or marks it aria-disabled, not disabled.
const isReady = (button: HTMLButtonElement) =>
  !button.disabled && !button.hidden && button.getAttribute('aria-disabled') !== 'true';

const waitForSendButton = (selectors: string[], timeout = 5000): Promise<HTMLButtonElement | null> =>
  new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const btn = findElement<HTMLButtonElement>(selectors);
      if (btn && isReady(btn)) return resolve(btn);
      if (Date.now() - start > timeout) return resolve(null);
      setTimeout(check, 250);
    };
    check();
  });

export const ChatGPT = () => {
  const sendToChat = useCallback(
    async (content: { route: string; body: object }, prompt: string, useTemporaryChat?: boolean) => {
      const thinkingReq = parseThinkingRequestBody(content.body);
      const { selectors, labels } = await getSiteConfig('chatgpt', BUILT_IN);
      const contentArea = await waitForElement(selectors.input);

      if (!contentArea) {
        console.error('ApiBeam: ChatGPT input not found');
        return;
      }

      const text = ` ${prompt ? prompt + '\n' : ''}Route: ${content.route}\nPayload: ${JSON.stringify(content.body)}`;
      setInputText(contentArea, text);
      const formInput = findElement<HTMLTextAreaElement>(selectors.formInput);
      if (formInput) formInput.value = text;

      if (thinkingReq) setThinking(thinkingReq, findThinkingToggle(contentArea, labels.thinkingToggle));

      const sendButton = await waitForSendButton(selectors.sendButton);
      if (!sendButton) {
        console.error('ApiBeam: ChatGPT send button is missing or still disabled');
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
    const newScript = document.createElement('script');
    newScript.src = chrome.runtime.getURL('loader.js');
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