import { describe, expect, it } from 'vitest';

import {
  ApiError,
  apiErrorFromResponse,
  codeFromErrorBody,
  describeError,
  fieldErrorsFromBody,
  isApiError,
  messageFromErrorBody,
} from './errors.ts';

describe('messageFromErrorBody', () => {
  it.each([
    [{ message: 'You have not enough permissions!' }, 403, 'You have not enough permissions!'],
    [{ msg: 'Token has expired' }, 401, 'Token has expired'],
    [{ message: { message: 'Nested' } }, 404, 'Nested'],
    [{ error: 'Missing or invalid JSON body' }, 400, 'Missing or invalid JSON body'],
    [{ code: 404, status: 'Not Found' }, 404, 'The requested item does not exist.'],
    ['Job not deleted', 500, 'Job not deleted'],
    ['<html><body>Bad Gateway</body></html>', 502, 'The Oakestra backend ran into an error.'],
    [
      { code: 422, status: 'Unprocessable Entity', errors: { json: { ui: ['Unknown field.'] } } },
      422,
      'ui: Unknown field.',
    ],
    [
      {
        code: 422,
        errors: {
          json: {
            services: { '0': { image: ['Missing data for required field.'] } },
            name: ['Not a valid string.', 'Too short.'],
          },
        },
      },
      422,
      'services[0].image: Missing data for required field. name: Not a valid string. name: Too short.',
    ],
    [
      { code: 422, errors: { query: { status: ['Must be one of: a, b.'] } } },
      422,
      'query.status: Must be one of: a, b.',
    ],
    [
      { code: 422, errors: { json: { _schema: ['Invalid input type.'] } } },
      422,
      'Invalid input type.',
    ],
    [
      { errors: { json: Object.fromEntries('abcdefg'.split('').map((k) => [k, ['bad']])) } },
      422,
      'a: bad b: bad c: bad d: bad e: bad (and 2 more)',
    ],
    [{ code: 422, errors: {} }, 422, 'The request was not accepted.'],
    [undefined, 418, 'The request failed with HTTP 418.'],
  ])('%j (%i) -> %s', (body, status, expected) => {
    expect(messageFromErrorBody(body, status)).toBe(expected);
  });
});

describe('isApiError', () => {
  it('recognizes ApiErrors without relying on instanceof', () => {
    const error = new ApiError('x', { kind: 'http', status: 403, method: 'GET', path: '/a' });
    expect(isApiError(error)).toBe(true);
    expect(isApiError({ name: 'ApiError', status: 500 })).toBe(true);
    expect(isApiError(new Error('x'))).toBe(false);
  });
});

describe('describeError', () => {
  it('prefers the readable message of an ApiError, also from another module instance', () => {
    const error = new ApiError('Not allowed.', {
      kind: 'http',
      status: 403,
      method: 'GET',
      path: '/a',
    });
    expect(describeError(error)).toBe('Not allowed.');
    expect(describeError({ name: 'ApiError', status: 500, message: 'Backend down.' })).toBe(
      'Backend down.',
    );
  });

  it('falls back to the error message, then to a generic sentence', () => {
    expect(describeError(new Error('Boom'))).toBe('Boom');
    expect(describeError(new Error(''))).toBe('Something went wrong.');
    expect(describeError('a string')).toBe('Something went wrong.');
    expect(describeError(undefined)).toBe('Something went wrong.');
  });
});

describe('messageFromErrorBody with a service', () => {
  it.each([
    [undefined, 502, {}, 'The Oakestra backend ran into an error.'],
    [
      undefined,
      502,
      { serviceLabel: 'addons manager' },
      'The addons manager is not reachable (502). It may not be deployed or is currently down.',
    ],
    [
      '<html>Gateway Timeout</html>',
      504,
      { serviceLabel: 'x backend' },
      'The x backend took too long to answer. The request may still be running.',
    ],
    [
      undefined,
      504,
      {},
      'The Oakestra backend took too long to answer. The request may still be running.',
    ],
    [undefined, 500, { serviceLabel: 'x backend' }, 'The x backend ran into an error.'],
    [undefined, 401, { service: 'x' }, 'The x backend did not accept your credentials.'],
    [undefined, 401, { service: 'oakestra' }, 'Your session has expired. Please log in again.'],
    [{ detail: 'Not here' }, 404, {}, 'Not here'],
  ])('%j (%i, %j) -> %s', (body, status, options, expected) => {
    expect(messageFromErrorBody(body, status, options)).toBe(expected);
  });
});

describe('fieldErrorsFromBody', () => {
  it('flattens flask-smorest errors to dotted paths without the location', () => {
    expect(
      fieldErrorsFromBody({
        code: 422,
        errors: {
          json: {
            name: ['Not a valid string.', 'Too short.'],
            nested: { x: ['Bad.'] },
            services: { '0': { image: ['Missing data for required field.'] } },
            _schema: ['Invalid input type.'],
          },
          query: { status: ['Must be one of: a, b.'] },
        },
      }),
    ).toEqual({
      name: ['Not a valid string.', 'Too short.'],
      'nested.x': ['Bad.'],
      'services.0.image': ['Missing data for required field.'],
      '': ['Invalid input type.'],
      status: ['Must be one of: a, b.'],
    });
  });

  it('reads FastAPI detail lists and drops the location', () => {
    expect(
      fieldErrorsFromBody({
        detail: [
          { loc: ['body', 'field', 'sub'], msg: 'bad' },
          { loc: ['path', 'id'], msg: 'not an int' },
          { loc: ['body'], msg: 'whole body' },
          { loc: ['body', 'items', 0, 'name'], msg: 'missing' },
          { nonsense: true },
        ],
      }),
    ).toEqual({
      'field.sub': ['bad'],
      id: ['not an int'],
      '': ['whole body'],
      'items.0.name': ['missing'],
    });
  });

  it.each(['fieldErrors', 'field_errors', 'errors'])('reads plain %s objects', (key) => {
    expect(fieldErrorsFromBody({ [key]: { email: 'Taken.', name: ['Short.', 'Odd.'] } })).toEqual({
      email: ['Taken.'],
      name: ['Short.', 'Odd.'],
    });
  });

  it.each([
    undefined,
    null,
    'text',
    [],
    { message: 'x' },
    { errors: [] },
    { errors: {} },
    { detail: 'string' },
    { detail: [{ loc: 'x' }] },
    { errors: { json: {} } },
    { fieldErrors: { a: 1 } },
  ])('gives undefined for %j', (body) => {
    expect(fieldErrorsFromBody(body)).toBeUndefined();
  });
});

describe('codeFromErrorBody', () => {
  it.each([
    [{ code: 'quota_exceeded' }, 'quota_exceeded'],
    [{ error_code: 'E_LIMIT' }, 'E_LIMIT'],
    [{ error: 'invalid_token' }, 'invalid_token'],
    [{ code: 422, error: 'Missing or invalid JSON body' }, undefined],
    [{ code: 404, status: 'Not Found' }, undefined],
    ['invalid_token', undefined],
    [undefined, undefined],
  ])('%j -> %s', (body, expected) => {
    expect(codeFromErrorBody(body)).toBe(expected);
  });
});

describe('ApiError service', () => {
  it('defaults to oakestra', () => {
    const error = new ApiError('x', { kind: 'http', status: 401, method: 'GET', path: '/a' });
    expect(error.service).toBe('oakestra');
    expect(error.code).toBeUndefined();
    expect(error.fieldErrors).toBeUndefined();
  });

  it('is filled by apiErrorFromResponse', () => {
    const error = apiErrorFromResponse({
      status: 422,
      method: 'POST',
      path: '/x',
      body: { code: 'invalid', errors: { name: ['Required.'] } },
      service: 'carbon',
    });
    expect(error).toMatchObject({
      kind: 'http',
      service: 'carbon',
      code: 'invalid',
      fieldErrors: { name: ['Required.'] },
      message: 'name: Required.',
    });
    expect(
      apiErrorFromResponse({ status: 500, method: 'GET', path: '/', body: undefined }),
    ).toMatchObject({
      service: 'oakestra',
      message: 'The Oakestra backend ran into an error.',
    });
  });
});

describe('the nested error envelope of addon backends', () => {
  it('reads the code and a details map', () => {
    const body = {
      error: { code: 'invalid_settings', message: 'no', details: { url: 'Not a URL.' } },
    };
    expect(codeFromErrorBody(body)).toBe('invalid_settings');
    expect(fieldErrorsFromBody(body)).toEqual({ url: ['Not a URL.'] });
  });

  it('reads a details list of paths', () => {
    const body = {
      error: { message: 'no', details: [{ path: 'nodes.0.name', message: 'Taken.' }] },
    };
    expect(fieldErrorsFromBody(body)).toEqual({ 'nodes.0.name': ['Taken.'] });
  });

  const problems = [
    { path: 'nodes.0.name', message: 'Taken.' },
    { field: 'url', msg: 'Not a URL.' },
    { loc: ['body', 'size'], msg: 'Too big.' },
    { path: ['ports', 1], message: 'In use.' },
    { message: 'No quota left.' },
    { path: 'ignored' },
    null,
  ];
  const read = {
    'nodes.0.name': ['Taken.'],
    url: ['Not a URL.'],
    size: ['Too big.'],
    'ports.1': ['In use.'],
    '': ['No quota left.'],
  };

  it.each([
    ['details of the envelope', { error: { message: 'no', details: problems } }],
    [
      'a key of the details, next to other facts',
      { error: { details: { problems, hint: 'Look.' } } },
    ],
    ['details without an envelope', { message: 'no', details: { problems, traceId: 'a1' } }],
    ['errors', { errors: problems }],
    ['a key of errors', { errors: { problems } }],
    ['fieldErrors', { fieldErrors: problems }],
    ['errors inside the envelope', { error: { errors: problems } }],
  ])('reads a list of problems in %s', (_where, body) => {
    expect(fieldErrorsFromBody(body)).toEqual(read);
  });

  it('gives problems without a field to the field the list is under', () => {
    const body = { errors: { name: [{ message: 'Taken.', code: 'unique' }] } };
    expect(fieldErrorsFromBody(body)).toEqual({ name: ['Taken.'] });
  });

  it('never takes the keys of a listed record for fields', () => {
    const body = { error: { details: { nodes: [{ id: 'n-1', state: 'down' }] } } };
    expect(fieldErrorsFromBody(body)).toBeUndefined();
  });

  it('takes no map outside the envelope for field errors', () => {
    expect(fieldErrorsFromBody({ message: 'no', details: { traceId: 'a1' } })).toBeUndefined();
  });

  it('words a body that has only a list of problems', () => {
    const errors = { problems: [{ path: 'name', message: 'Taken.' }] };
    expect(messageFromErrorBody({ errors }, 422)).toBe('name: Taken.');
  });

  it('prefers field errors next to the envelope', () => {
    const body = {
      error: { code: 'unprocessable', message: 'no' },
      fieldErrors: { name: 'Taken.' },
    };
    expect(fieldErrorsFromBody(body)).toEqual({ name: ['Taken.'] });
  });

  it('finds nothing in an envelope without details', () => {
    expect(fieldErrorsFromBody({ error: { message: 'no' } })).toBeUndefined();
  });
});
