// Reads Gemini's replies. Injected into the gemini.google.com page world.
//
// Google shows people one of two page designs. Both stream replies over XHR GETs
// that can stay open after the reply, so they must be read while running:
//   <length>\n[[id, [item]], ...]
// Every item repeats the whole reply so far. Its format depends on the design:
//   newer (/executeGraphqlStream): { event: { payloadJson: "<JSON string>" } }
//   older (/processSession):       "<base64 protobuf>"
(function () {
  const sentReplies = new Set<string>();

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

  type Update = { requestId: string; text: string; finished: boolean; turnEnded: boolean };

  function handleUpdate({ requestId, text, finished, turnEnded }: Update) {
    if (!requestId || sentReplies.has(requestId)) return;
    // Placeholders for images and cards.
    const answer = text.replace(/https?:\/\/googleusercontent\.com\/(?:\w+\/)+\d+\n*/g, '').trim();
    if (!turnEnded && !(finished && answer)) return;

    sentReplies.add(requestId);
    if (!answer) {
      console.error('[ApiBeam Gemini] Gemini finished without a text reply');
      return;
    }
    window.postMessage({ data: parseJson(answer) ?? { text: answer } }, '*');
  }

  // data.generate = { phase, requestId, turn: { response: { finalResponse,
  //   selectedResponseId, modelResponses: [{ responseId, textResponse: { text } }] } } }
  function readJsonUpdate(payloadJson: string): Update | null {
    const update = JSON.parse(payloadJson)?.data?.generate;
    const response = update?.turn?.response;
    if (!response) return null;
    const drafts: any[] = response.modelResponses ?? [];
    const draft = drafts.find((d) => d?.responseId === response.selectedResponseId) ?? drafts[0];
    return {
      requestId: update.requestId,
      text: draft?.textResponse?.text ?? '',
      finished: Boolean(response.finalResponse),
      turnEnded: update.phase === 'COMPLETED',
    };
  }

  // Protobuf without a schema: returns the first value of each field number.
  function readFields(bytes: Uint8Array): Map<number, number | Uint8Array> {
    const fields = new Map<number, number | Uint8Array>();
    let position = 0;
    const readNumber = () => {
      let value = 0;
      for (let scale = 1; position < bytes.length; scale *= 128) {
        const byte = bytes[position++];
        value += (byte & 127) * scale;
        if (byte < 128) break;
      }
      return value;
    };
    while (position < bytes.length) {
      const tag = readNumber();
      const type = tag % 8;
      let value: number | Uint8Array = 0;
      if (type === 0) value = readNumber();
      else if (type === 1) position += 8;
      else if (type === 5) position += 4;
      else if (type === 2) {
        const length = readNumber();
        value = bytes.subarray(position, position + length);
        position += length;
      } else throw new Error(`Unknown protobuf type ${type}`);
      const number = Math.floor(tag / 8);
      if (!fields.has(number)) fields.set(number, value);
    }
    return fields;
  }

  function readBinaryUpdate(base64: string): Update | null {
    const binary = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
    const root = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const get = (from: number | Uint8Array | undefined, ...path: number[]) =>
      path.reduce<number | Uint8Array | undefined>(
        (value, number) => (value instanceof Uint8Array ? readFields(value).get(number) : undefined),
        from
      );
    const getText = (from: number | Uint8Array | undefined, ...path: number[]) => {
      const value = get(from, ...path);
      return value instanceof Uint8Array ? new TextDecoder().decode(value) : '';
    };

    const turn = get(root, 2, 7, 1);
    const reply = get(turn, 4, 4);
    if (!reply) return null;
    const draft = get(reply, 5);
    return {
      requestId: getText(reply, 2, 2),
      text: getText(draft, 2, 1),
      finished: get(draft, 9, 1) === 2,
      turnEnded: get(turn, 1) === 1,
    };
  }

  function watchStream(xhr: XMLHttpRequest) {
    let position = 0;

    const readNewMessages = () => {
      if (xhr.readyState < 3 || (xhr.responseType !== '' && xhr.responseType !== 'text')) return;
      const body = xhr.responseText;
      while (true) {
        const lineEnd = body.indexOf('\n', position);
        if (lineEnd < 0) return;
        const length = Number(body.slice(position, lineEnd));
        const end = lineEnd + 1 + length;
        if (!(length > 0) || body.length < end) return; // the rest is still on its way
        position = end;
        try {
          for (const [, events] of JSON.parse(body.slice(lineEnd + 1, end))) {
            for (const item of Array.isArray(events) ? events : []) {
              const payload = item?.event?.payloadJson;
              let update: Update | null = null;
              if (typeof payload === 'string') update = readJsonUpdate(payload);
              else if (typeof item === 'string' && item !== 'noop') update = readBinaryUpdate(item);
              if (update) handleUpdate(update);
            }
          }
        } catch (err) {
          console.error('[ApiBeam Gemini] Could not read a stream message:', err);
        }
      }
    };

    xhr.addEventListener('progress', readNewMessages);
    // Gemini clears the request in its own handler when it ends. This one is added
    // first, before the page can add its own, so it still sees the last part.
    xhr.addEventListener('readystatechange', readNewMessages);
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: any[]) {
    // The POSTs to these addresses only carry requests; replies come over the GET.
    if (
      String(args[0]).toUpperCase() === 'GET' &&
      /\/(executeGraphqlStream|processSession)(\?|$)/.test(String(args[1]))
    ) {
      watchStream(this);
    }
    return (originalOpen as any).apply(this, args);
  };
})();
