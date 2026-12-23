export type ApiErrorKind = 'http' | 'network' | 'invalid-response';

/** The `service` of errors from the system-manager client, and the default of every ApiError. */
export const OAKESTRA_SERVICE = 'oakestra';

/** The `code` of an ApiError for a response that did not match the expected schema. */
export const INVALID_RESPONSE_CODE = 'invalid_response';

export interface ApiErrorOptions {
  kind: ApiErrorKind;
  /** HTTP status, or 0 when no response was received. */
  status: number;
  method: string;
  /** Path relative to the API base URL, e.g. `/user/Admin`. */
  path: string;
  body?: unknown;
  cause?: unknown;
  /** Which backend answered; defaults to `'oakestra'` (the system-manager). */
  service?: string;
  code?: string;
  fieldErrors?: Record<string, string[]>;
  sessionAlive?: boolean;
}

/**
 * Every failure of an `@oakestra/api` call: HTTP errors, network errors and responses that do not
 * match the expected shape. `message` is always something a user can read.
 */
export class ApiError extends Error {
  override name = 'ApiError' as const;
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  /**
   * `'oakestra'` for the system-manager, `'addons-manager'`, `'marketplace'`, or an addon id for
   * an addon's own backend. Only a 401 from `'oakestra'` can mean the session is over (see
   * `sessionAlive`).
   */
  readonly service: string;
  /** A machine-readable code from the error body (`code`, `error_code` or `error`), if any. */
  readonly code: string | undefined;
  /** Field path (`services.0.image`) to messages, when the body reported validation errors. */
  readonly fieldErrors: Record<string, string[]> | undefined;
  /**
   * True for a 401 in answer to a freshly refreshed token. The system-manager also uses 401 for
   * "not allowed", so the user stays logged in.
   */
  readonly sessionAlive: boolean | undefined;

  constructor(message: string, options: ApiErrorOptions) {
    super(message, { cause: options.cause });
    this.kind = options.kind;
    this.status = options.status;
    this.method = options.method;
    this.path = options.path;
    this.body = options.body;
    this.service = options.service ?? OAKESTRA_SERVICE;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors;
    this.sessionAlive = options.sessionAlive;
  }
}

const sessionAliveResponses = new WeakSet<Response>();

/**
 * For the host's authorized fetch: marks a 401 as the answer to a fresh token, which becomes
 * `ApiError.sessionAlive`. The response itself stays as the backend sent it, because callers of
 * the raw fetch read it too.
 */
export function markSessionAlive(response: Response): Response {
  sessionAliveResponses.add(response);
  return response;
}

export function isMarkedSessionAlive(response: Response): boolean {
  return sessionAliveResponses.has(response);
}

/**
 * Duck-typed on purpose: an addon's error may come from a different module instance than the one
 * doing the check, and `instanceof` would then be false.
 */
export function isApiError(error: unknown): error is ApiError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'ApiError' &&
    typeof (error as { status?: unknown }).status === 'number'
  );
}

/**
 * A sentence for a toast or an inline error, whatever was thrown. `ApiError` messages are written
 * for users already; other errors fall back to their own message.
 */
export function describeError(error: unknown): string {
  if (isApiError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong.';
}

const STATUS_MESSAGES: Readonly<Record<number, string>> = {
  400: 'The request was not accepted.',
  401: 'Your session has expired. Please log in again.',
  403: 'You do not have permission to do this.',
  404: 'The requested item does not exist.',
  409: 'This conflicts with an existing item.',
  422: 'The request was not accepted.',
  501: 'The backend does not support this yet.',
};

const GATEWAY_STATUSES = new Set([502, 503, 504]);

export interface ErrorMessageOptions {
  /** The `service` of the error. A 401 only mentions the session for `'oakestra'` (the default). */
  service?: string;
  /**
   * Names the backend in messages that have nothing better to say, e.g. `addons manager` gives
   * "The addons manager is not reachable (502).". Without it the messages are the ones the
   * system-manager client has always shown.
   */
  serviceLabel?: string;
  /** See `ApiError.sessionAlive`: a 401 then reads as missing permission, not as a logout. */
  sessionAlive?: boolean;
}

/** The label `createJsonClient` uses when none is given. */
export function defaultServiceLabel(service: string): string {
  if (service === OAKESTRA_SERVICE) return 'Oakestra backend';
  if (service === 'addons-manager') return 'addons manager';
  if (service === 'marketplace') return 'marketplace';
  return `${service} backend`;
}

/** For a request that never got a response. */
export function networkErrorMessage(serviceLabel: string): string {
  return `Could not reach the ${serviceLabel}. Check your connection and try again.`;
}

function fallbackMessage(status: number, options: ErrorMessageOptions = {}): string {
  const label = options.serviceLabel;
  // A gateway status comes from a proxy in front of the backend, so the backend itself is down
  // or not deployed; "ran into an error" would blame code that never ran.
  if (label && GATEWAY_STATUSES.has(status)) {
    return `The ${label} is not reachable (${status}). It may not be deployed or is currently down.`;
  }
  const service = options.service ?? OAKESTRA_SERVICE;
  if (status === 401 && service !== OAKESTRA_SERVICE) {
    // Only the system-manager's 401 ends the session; saying so for another backend would be wrong.
    return `The ${label ?? defaultServiceLabel(service)} did not accept your credentials.`;
  }
  if (status === 401 && options.sessionAlive) return STATUS_MESSAGES[403]!;
  if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
  if (status >= 500)
    return label ? `The ${label} ran into an error.` : 'The Oakestra backend ran into an error.';
  return `The request failed with HTTP ${status}.`;
}

function stringField(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  // flask-smorest sometimes nests the payload: {"message": {"message": "..."}}.
  if (typeof value === 'object' && value !== null && 'message' in value) {
    return stringField(value.message);
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const MAX_FIELD_ERRORS = 5;

function joinCapped(entries: readonly string[]): string {
  const shown = entries.slice(0, MAX_FIELD_ERRORS).join(' ');
  const hidden = entries.length - MAX_FIELD_ERRORS;
  return hidden > 0 ? `${shown} (and ${hidden} more)` : shown;
}

/**
 * Walks a marshmallow error tree (`{field: ["msg"], nested: {"0": {field: ["msg"]}}}`) and
 * produces one `path: message` entry per leaf. Array indices come out as `services[0].image`.
 */
function collectFieldErrors(node: unknown, path: string, out: string[]): void {
  if (typeof node === 'string') {
    out.push(path ? `${path}: ${node}` : node);
  } else if (Array.isArray(node)) {
    for (const item of node) collectFieldErrors(item, path, out);
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, child] of Object.entries(node)) {
      // `_schema` holds errors of the whole object, `_all` is webargs' equivalent.
      if (key === '_schema' || key === '_all') collectFieldErrors(child, path, out);
      else if (/^\d+$/.test(key)) collectFieldErrors(child, `${path}[${key}]`, out);
      else collectFieldErrors(child, path ? `${path}.${key}` : key, out);
    }
  }
}

/**
 * flask-smorest 422s look like `{code, status, errors: {json: {field: [msg]}}}`, with the
 * location (`json`, `query`, ...) as the first level. The body location is the one the user
 * typed, so it is left out of the text; other locations keep their name.
 */
function messageFromFieldErrors(errors: unknown): string | undefined {
  if (!isRecord(errors)) return undefined;
  const entries: string[] = [];
  for (const [location, tree] of Object.entries(errors)) {
    collectFieldErrors(tree, location === 'json' ? '' : location, entries);
  }
  return entries.length > 0 ? joinCapped(entries) : undefined;
}

/**
 * Error bodies differ per backend and per layer: `{message}` from handlers, `{msg}` from
 * flask-jwt-extended, `{error}` from a few endpoints, `{detail}` from FastAPI,
 * `{code, status}` from flask-smorest aborts (the original message is lost there),
 * `{code, status, errors: {json: {field: [msg]}}}` from flask-smorest validation (422),
 * `{detail: [{loc, msg}]}` from FastAPI validation and plain strings. This picks the most
 * specific one and falls back to a message per status code.
 */
export function messageFromErrorBody(
  body: unknown,
  status: number,
  options: ErrorMessageOptions = {},
): string {
  if (typeof body === 'string') {
    const text = body.trim();
    // HTML error pages from proxies are not worth showing.
    if (text && !text.startsWith('<') && text.length < 300) return text;
    return fallbackMessage(status, options);
  }
  if (isRecord(body)) {
    for (const key of ['message', 'msg', 'error', 'description', 'detail']) {
      const value = stringField(body[key]);
      if (value) return value;
    }
    const smorest = messageFromFieldErrors(body.errors);
    if (smorest) return smorest;
    const fields = fieldErrorsFromBody(body);
    if (fields) {
      const entries = Object.entries(fields).flatMap(([path, messages]) =>
        messages.map((message) => (path ? `${path}: ${message}` : message)),
      );
      if (entries.length > 0) return joinCapped(entries);
    }
  }
  return fallbackMessage(status, options);
}

// `error` often carries a sentence ("Missing or invalid JSON body"), which is a message, not a
// code; only identifier-like values count.
const CODE_PATTERN = /^[A-Za-z][\w.:-]*$/;

/** The machine-readable code of an error body: a string `code`, `error_code` or `error`. */
export function codeFromErrorBody(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined;
  for (const key of ['code', 'error_code', 'error']) {
    const value = body[key];
    if (typeof value === 'string' && CODE_PATTERN.test(value.trim())) return value.trim();
  }
  // The envelope several addon backends use: `{ error: { code, message, details } }`.
  return isRecord(body.error) ? codeFromErrorBody(body.error) : undefined;
}

// flask-smorest (webargs) locations. The location is dropped from field paths, like FastAPI's
// `body`/`query`/`path`, so the paths match the names of the form fields that were sent.
const SMOREST_LOCATIONS = new Set([
  'json',
  'query',
  'form',
  'files',
  'headers',
  'cookies',
  'path',
  'view_args',
  'querystring',
]);
const FASTAPI_LOCATIONS = new Set(['body', 'query', 'path', 'header', 'cookie']);

function addFieldError(out: Record<string, string[]>, path: string, message: string): void {
  const text = message.trim();
  if (!text) return;
  (out[path] ??= []).push(text);
}

/** Flattens `{field: "msg" | ["msg"], nested: {"0": {...}}}` into dotted paths. */
function walkFieldTree(node: unknown, path: string, out: Record<string, string[]>): void {
  if (typeof node === 'string') {
    addFieldError(out, path, node);
  } else if (Array.isArray(node)) {
    for (const item of node) walkFieldTree(item, path, out);
  } else if (isRecord(node)) {
    for (const [key, child] of Object.entries(node)) {
      // Errors of the whole object belong to the object's own path; the body's are under ''.
      if (key === '_schema' || key === '_all') walkFieldTree(child, path, out);
      else walkFieldTree(child, path ? `${path}.${key}` : key, out);
    }
  }
}

function isSmorestErrors(errors: Record<string, unknown>): boolean {
  const entries = Object.entries(errors);
  return (
    entries.length > 0 &&
    entries.every(([key, value]) => SMOREST_LOCATIONS.has(key) && isRecord(value))
  );
}

function fastApiFieldErrors(detail: unknown[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const item of detail) {
    if (!isRecord(item) || typeof item.msg !== 'string') continue;
    const loc = Array.isArray(item.loc) ? item.loc.map(String) : [];
    if (loc.length > 0 && FASTAPI_LOCATIONS.has(loc[0]!)) loc.shift();
    addFieldError(out, loc.join('.'), item.msg);
  }
  return out;
}

/**
 * Validation errors of an error body as field path to messages, for showing them next to form
 * fields. Understands flask-smorest 422s (`{errors: {json: {...}}}`), FastAPI/pydantic
 * (`{detail: [{loc, msg}]}`) and plain `{fieldErrors | field_errors | errors: {field: msg}}`.
 * Nested paths are dotted (`services.0.image`); errors about the whole body sit under `''`.
 * Anything else gives `undefined`.
 */
export function fieldErrorsFromBody(body: unknown): Record<string, string[]> | undefined {
  if (!isRecord(body)) return undefined;
  let out: Record<string, string[]> = {};
  if (Array.isArray(body.detail)) {
    out = fastApiFieldErrors(body.detail);
  } else {
    const tree = body.fieldErrors ?? body.field_errors ?? body.errors;
    if (isRecord(tree)) {
      if (isSmorestErrors(tree)) {
        for (const locationTree of Object.values(tree)) walkFieldTree(locationTree, '', out);
      } else {
        walkFieldTree(tree, '', out);
      }
    } else if (isRecord(body.error)) {
      // `{ error: { details } }`: a map of field to message, or a list of `{ path, message }`.
      // Only when the body has no field errors of its own next to the envelope.
      const { details } = body.error;
      if (Array.isArray(details)) {
        for (const entry of details) {
          if (!isRecord(entry)) continue;
          const path = entry.path ?? entry.field;
          if (typeof path !== 'string' || typeof entry.message !== 'string') continue;
          addFieldError(out, path, entry.message);
        }
      } else if (isRecord(details)) {
        walkFieldTree(details, '', out);
      } else {
        return fieldErrorsFromBody(body.error);
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export interface HttpErrorInput {
  status: number;
  method: string;
  path: string;
  /** The parsed body (JSON, or the text when it did not parse). */
  body: unknown;
  service?: string;
  serviceLabel?: string;
  sessionAlive?: boolean;
}

/** The ApiError for a non-2xx response, with message, code and field errors read from the body. */
export function apiErrorFromResponse(input: HttpErrorInput): ApiError {
  const { status, method, path, body, service, sessionAlive } = input;
  const serviceLabel = input.serviceLabel ?? defaultServiceLabel(service ?? OAKESTRA_SERVICE);
  return new ApiError(messageFromErrorBody(body, status, { service, serviceLabel, sessionAlive }), {
    kind: 'http',
    status,
    method,
    path,
    body,
    service,
    code: codeFromErrorBody(body),
    fieldErrors: fieldErrorsFromBody(body),
    sessionAlive,
  });
}
