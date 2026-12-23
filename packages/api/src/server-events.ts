/** One event of a server-sent event stream. */
export interface ServerEvent<T = unknown> {
  /** The `event:` field, `'message'` when the server sent none. */
  readonly event: string;
  /** The parsed JSON, or the text when it is not JSON (`[DONE]`) or was asked for as text. */
  readonly data: T;
  /** The last `id:` seen so far, not only this event's; `''` when there was none. */
  readonly id: string;
  /** The reconnection delay in milliseconds the server last asked for with `retry:`, if any. */
  readonly retry?: number;
}

/** What a later connection needs to continue a stream. */
export interface EventsResumeState {
  /** The last `id:` of the stream, to be sent as `Last-Event-ID`; `''` when there was none. */
  readonly lastEventId: string;
  /** The reconnection delay in milliseconds the server last asked for with `retry:`, if any. */
  readonly retry?: number;
}

/**
 * The event stream parser of the HTML standard, fed with decoded text in chunks of any size. An
 * event is complete at its blank line, so whatever a dropped connection leaves behind is discarded.
 */
export function createServerEventParser(lastEventId = ''): {
  push(text: string): ServerEvent<string>[];
  /** What the server said so far about reconnecting, with an event or without one. */
  resumeState(): EventsResumeState;
} {
  let buffer = '';
  // A chunk may end between the two halves of a CRLF. The line is complete at the CR; waiting for
  // the next chunk to be sure would hold back the event.
  let skipLineFeed = false;
  let event = '';
  let data: string[] = [];
  let id = lastEventId;
  // An id counts from its blank line on: resuming after an event that was cut off would lose it.
  let completedId = lastEventId;
  let retry: number | undefined;

  function field(line: string): void {
    const colon = line.indexOf(':');
    // A line starting with a colon is a comment, which servers send to keep the connection open.
    if (colon === 0) return;
    const name = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (name === 'event') event = value;
    else if (name === 'data') data.push(value);
    else if (name === 'id' && !value.includes('\0')) id = value;
    else if (name === 'retry' && /^\d+$/.test(value)) retry = Number(value);
  }

  return {
    resumeState: () => ({ lastEventId: completedId, ...(retry !== undefined && { retry }) }),
    push(text) {
      const events: ServerEvent<string>[] = [];
      if (text === '') return events;
      buffer += skipLineFeed && text.startsWith('\n') ? text.slice(1) : text;
      skipLineFeed = false;
      for (;;) {
        const end = /\r\n|\r|\n/.exec(buffer);
        if (!end) return events;
        const line = buffer.slice(0, end.index);
        buffer = buffer.slice(end.index + end[0].length);
        if (end[0] === '\r' && buffer === '') skipLineFeed = true;
        if (line !== '') {
          field(line);
          continue;
        }
        if (data.length > 0) {
          events.push({
            event: event || 'message',
            data: data.join('\n'),
            id,
            ...(retry !== undefined && { retry }),
          });
        }
        completedId = id;
        event = '';
        data = [];
      }
    },
  };
}
