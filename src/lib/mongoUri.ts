/**
 * Utilities for sanitizing MongoDB connection strings and safely classifying
 * database/configuration failures without leaking sensitive details.
 */

export type DbFailureReason =
  | 'missing_uri'
  | 'missing_jwt_secret'
  | 'invalid_uri'
  | 'auth_failed'
  | 'permission_denied'
  | 'dns_not_found'
  | 'tls_error'
  | 'network_timeout'
  | 'unreachable';

const MONGO_URI_RE =
  /^(mongodb(?:\+srv)?:\/\/)(.+)@([A-Za-z0-9._-]+(?::\d+)?(?:,[A-Za-z0-9._-]+(?::\d+)?)*)((?:[/?].*)?)$/i;

function stripSurroundingQuotes(value: string): string {
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

function encodeUserInfoPart(part: string): string {
  // Preserve valid %XX percent-encodings (e.g. Demo%401234) while encoding lone '%'.
  const withSafePercents = part.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  return withSafePercents.replace(/[^A-Za-z0-9_.!~*'()%-]/g, (ch) => encodeURIComponent(ch));
}

/**
 * Clean common copy-paste / env-injection issues in MONGODB_URI:
 *  - surrounding whitespace or literal trailing `\n` / `\r`
 *  - surrounding single or double quotes
 *  - accidental `MONGODB_URI=` prefix
 *  - unescaped special characters (`@`, `:`, `/`, `?`, `#`, spaces, etc.) in
 *    username or password without double-encoding valid `%XX` escapes
 */
export function sanitizeMongoUri(raw: string): string {
  if (!raw) return '';

  let cleaned = raw
    .trim()
    .replace(/(?:\\r|\\n)+$/g, '')
    .trim();
  cleaned = stripSurroundingQuotes(cleaned);

  if (/^MONGODB_URI\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^MONGODB_URI\s*=/i, '').trim();
    cleaned = stripSurroundingQuotes(cleaned);
  }

  const match = MONGO_URI_RE.exec(cleaned);
  if (!match) return cleaned;

  const [, scheme, userinfo, hosts, tail] = match;
  const colonIdx = userinfo.indexOf(':');

  if (colonIdx === -1) {
    return `${scheme}${encodeUserInfoPart(userinfo)}@${hosts}${tail}`;
  }

  const rawUser = userinfo.slice(0, colonIdx);
  const rawPass = userinfo.slice(colonIdx + 1);
  return `${scheme}${encodeUserInfoPart(rawUser)}:${encodeUserInfoPart(rawPass)}@${hosts}${tail}`;
}

function extractErrorFields(err: unknown): {
  name: string;
  code: unknown;
  msg: string;
} {
  if (!err || typeof err !== 'object') {
    return {
      name: '',
      code: undefined,
      msg: typeof err === 'string' ? err : '',
    };
  }
  const e = err as Record<string, unknown>;
  return {
    name: typeof e.name === 'string' ? e.name : '',
    code: e.code,
    msg: typeof e.message === 'string' ? e.message : '',
  };
}

const TIMEOUT_OR_NET_ERROR_NAMES = new Set([
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkTimeoutError',
  'MongoNetworkError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
]);

/**
 * Map a database/startup exception to a closed enum of non-sensitive operator
 * reason codes so API responses never expose URIs, hostnames, or credentials.
 */
export function classifyDbError(err: unknown): DbFailureReason {
  const { name, code, msg } = extractErrorFields(err);

  if (/MONGODB_URI is not set/i.test(msg)) {
    return 'missing_uri';
  }
  if (/JWT_SECRET/i.test(msg)) {
    return 'missing_jwt_secret';
  }
  if (
    name === 'MongoParseError' ||
    /Invalid scheme|Unescaped|URI malformed|Invalid port|Option .* is not supported|cannot be parsed/i.test(
      msg,
    )
  ) {
    return 'invalid_uri';
  }
  if (
    code === 8000 ||
    code === 18 ||
    /bad auth|authentication failed|AuthenticationFailed|SCRAM/i.test(msg)
  ) {
    return 'auth_failed';
  }
  if (code === 13 || /not authorized|not allowed to do action/i.test(msg)) {
    return 'permission_denied';
  }
  if (/ENOTFOUND|EREFUSED|ENODATA|ESERVFAIL|querySrv|queryTxt|getaddrinfo/i.test(msg)) {
    return 'dns_not_found';
  }
  if (/\bSSL\b|\bTLS\b|tlsv1 alert|ERR_SSL|certificate/i.test(msg)) {
    return 'tls_error';
  }
  if (
    TIMEOUT_OR_NET_ERROR_NAMES.has(name) ||
    /Server selection timed out|Could not connect to any servers|ETIMEDOUT|connect ETIMEOUT|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ReplicaSetNoPrimary|ping timeout|buffering timed out|Client must be connected|Topology is closed|db handle unavailable/i.test(
      msg,
    )
  ) {
    return 'network_timeout';
  }
  return 'unreachable';
}

/**
 * Determine whether an error represents a MongoDB/infrastructure outage
 * (HTTP 503) rather than a user-data validation error (400/409) or bug (500).
 */
export function isDbInfraError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;

  const { name, code, msg } = extractErrorFields(err);

  if (
    name === 'CastError' ||
    name === 'ValidationError' ||
    name === 'StrictModeError' ||
    name === 'VersionError' ||
    code === 11000 ||
    code === 11001
  ) {
    return false;
  }

  if (classifyDbError(err) !== 'unreachable') {
    return true;
  }
  if (/^Mongo(ose)?/i.test(name)) {
    return true;
  }
  return /MONGODB_URI|USE_IN_MEMORY_MONGO|mongo|jwt_secret|ECONNREFUSED|getaddrinfo|ETIMEDOUT|connect ETIMEOUT/i.test(
    msg,
  );
}
