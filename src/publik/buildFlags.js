// publik edition: build-time values for babel.config.js (Node, not app code).
//  - __PUBLIK_APP_TOKEN__: the app token from publik-app-token.txt at the repo
//    root. A `pat_` token is public by design: it only mints capped keys for
//    this app. Never print it.
//  - __PUBLIK_SELF_TEST__: test builds (env PUBLIK_SELF_TEST=1) log the
//    module's self-test line once at start-up.
const fs = require('fs');
const path = require('path');

const TOKEN_FILE = path.join(__dirname, '..', '..', 'publik-app-token.txt');

function readToken() {
  try {
    return fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  } catch {
    return '';
  }
}

/** One cache-key segment (no ':' inside). */
function publikBuildFlags() {
  const selfTest = process.env.PUBLIK_SELF_TEST === '1';
  return `${encodeURIComponent(readToken())}:${selfTest}`;
}

/** The transform-define entries, from the segments of `publikBuildFlags()`. */
function publikDefines(segments) {
  const [token = '', selfTest = 'false'] = segments || [];
  return {
    __PUBLIK_APP_TOKEN__: decodeURIComponent(token),
    __PUBLIK_SELF_TEST__: selfTest === 'true',
  };
}

module.exports = {publikBuildFlags, publikDefines};
