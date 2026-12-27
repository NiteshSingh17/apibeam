// Reads DeepSeek's replies. Injected into the chat.deepseek.com page world.
//
// The reply streams as SSE patches to one object. "p" (path) and "o" (operation)
// carry over from the previous patch when they are left out:
//   data: {"v":{"response":{"status":"WIP","fragments":[{"type":"THINK","content":"Hm"}]}}}
//   data: {"p":"response/fragments/-1/content","o":"APPEND","v":", ok"}
//   data: {"v":"."}
//   data: {"p":"response/fragments","o":"APPEND","v":[{"type":"RESPONSE","content":"{"}]}
//   data: {"p":"response","o":"BATCH","v":[{"p":"quasi_status","v":"FINISHED"}]}
//   data: {"p":"response/status","o":"SET","v":"FINISHED"}
// Events with a name (ready, title, close, ...) are not patches.
(function () {
  const COMPLETION_URL = /\/api\/v0\/chat\/completion(\?|$)/;

  type Patch = { p?: string; o?: string; v?: any };

  function parseJson(text: string): unknown {
    const candidates = [
      text,
      text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1),
      text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? '',
    ];
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        // Try the next one.
      }
    }
    return null;
  }

  // SDKs expect an object, so plain text goes out in OpenAI's format.
  const wrapText = (content: string, finished: boolean) => ({
    id: 'chatcmpl-' + Math.random().toString(36).substring(2, 15),
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: 'deepseek-chat',
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content },
        finish_reason: finished ? 'stop' : 'length',
      },
    ],
  });

  function applyPatch(state: any, path: string, operation: string, value: any) {
    const keys = path.split('/').filter(Boolean);
    const lastKey = keys.pop();
    if (lastKey === undefined) {
      Object.assign(state, value);
      return;
    }
    // Lists can be counted from the end: -1 is the last item.
    const find = (target: any, key: string) =>
      Array.isArray(target) && Number(key) < 0 ? target.length + Number(key) : key;

    let target = state;
    for (const key of keys) target = target?.[find(target, key)];
    if (!target || typeof target !== 'object') return;

    const key = find(target, lastKey);
    if (operation !== 'APPEND') target[key] = value;
    else if (Array.isArray(target[key])) target[key] = target[key].concat(value);
    else target[key] = (target[key] ?? '') + value;
  }

  function createPatcher(state: any, parentPath = '') {
    let path = '';
    let operation = 'SET';
    return (patch: Patch) => {
      path = patch.p ?? path;
      operation = patch.o ?? operation;
      const fullPath = `${parentPath}/${path}`;
      if (operation === 'BATCH') patch.v.forEach(createPatcher(state, fullPath));
      else applyPatch(state, fullPath, operation, patch.v);
    };
  }

  function createReplyReader() {
    const state: any = {};
    const patch = createPatcher(state);
    let unread = '';
    let sent = false;

    function sendReply() {
      if (sent) return;
      sent = true;
      // The other fragments hold its thinking and web searches.
      const answer = (state.response?.fragments ?? [])
        .filter((fragment: any) => fragment?.type === 'RESPONSE')
        .map((fragment: any) => fragment.content ?? '')
        .join('')
        .trim();
      if (!answer) {
        console.error('[ApiBeam DeepSeek] DeepSeek finished without a text reply');
        return;
      }
      const finished = state.response.status === 'FINISHED';
      window.postMessage({ data: parseJson(answer) ?? wrapText(answer, finished) }, '*');
    }

    function readEvent(event: string) {
      const lines = event.split(/\r?\n/);
      const data = lines.find((line) => line.startsWith('data:'))?.slice('data:'.length);
      if (!data) return;
      try {
        const message = JSON.parse(data);
        if (lines.some((line) => line.startsWith('event:'))) {
          if (message?.type === 'error') console.error('[ApiBeam DeepSeek]', message.content);
          return;
        }
        patch(message);
      } catch (err) {
        console.error('[ApiBeam DeepSeek] Could not read a stream message:', err);
        return;
      }
      const status = state.response?.status;
      if (status && status !== 'WIP') sendReply();
    }

    return {
      read(text: string) {
        const events = (unread + text).split(/\r?\n\r?\n/);
        unread = events.pop() ?? '';
        events.forEach(readEvent);
      },
      end() {
        if (unread) readEvent(unread);
        unread = '';
        sendReply();
      },
    };
  }

  function watchXhr(xhr: XMLHttpRequest) {
    const reply = createReplyReader();
    let position = 0;

    const readNewText = () => {
      if (xhr.readyState < 3 || (xhr.responseType !== '' && xhr.responseType !== 'text')) return;
      const text = xhr.responseText.slice(position);
      position += text.length;
      if (text) reply.read(text);
    };

    xhr.addEventListener('progress', readNewText);
    xhr.addEventListener('readystatechange', readNewText);
    xhr.addEventListener('loadend', () => {
      readNewText();
      reply.end();
    });
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: any[]) {
    if (COMPLETION_URL.test(String(args[1]))) watchXhr(this);
    return (originalOpen as any).apply(this, args);
  };

  async function watchFetch(response: Response) {
    const reader = response.clone().body?.getReader();
    if (!reader) return;
    const reply = createReplyReader();
    const decoder = new TextDecoder('utf-8');
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      reply.read(decoder.decode(value, { stream: true }));
    }
    reply.end();
  }

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch(...args);
    const url = args[0] instanceof Request ? args[0].url : String(args[0]);
    if (COMPLETION_URL.test(url)) {
      watchFetch(response).catch((err) =>
        console.error('[ApiBeam DeepSeek] Could not read the reply:', err)
      );
    }
    return response;
  };
})();
