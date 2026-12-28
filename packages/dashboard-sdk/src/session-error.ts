import { isApiError, OAKESTRA_SERVICE } from '@oakestra/api';

// Its own module without React, so `./host` can use it without pulling in the contexts: the shell
// loads that entry outside the shared root module, and a second `createContext` there would be a
// different context from the one addons see.

/**
 * True for the one error that means the dashboard session is over: a 401 from the Oakestra
 * backend that survived the shell's refresh and retry. The shell is already sending the user to
 * the login page, so nothing should toast or render it. A 401 the backend gave to a fresh token
 * (`sessionAlive`) means "not allowed", and one from any other backend is that backend's own
 * answer; both are shown like every other error.
 */
export function isSessionError(error: unknown): boolean {
  return (
    isApiError(error) &&
    error.status === 401 &&
    error.service === OAKESTRA_SERVICE &&
    !error.sessionAlive
  );
}
