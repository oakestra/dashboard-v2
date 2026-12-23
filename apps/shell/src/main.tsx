// Module Federation needs an async boundary before any shared module (React, the SDK, ...) is
// evaluated, so the share scope can be initialised first. Keep this file free of other imports.
// A failed import is shown by the script in index.html, which also covers the chunks before this one.
void import('./bootstrap');
