import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyDbError, isDbInfraError, sanitizeMongoUri } from '../../src/lib/mongoUri';

describe('sanitizeMongoUri', () => {
  it('returns clean standard URIs untouched', () => {
    const uri = 'mongodb+srv://alice:Secret123@cluster0.abcde.mongodb.net/pragati?retryWrites=true';
    assert.equal(sanitizeMongoUri(uri), uri);
  });

  it('trims whitespace, literal escaped newlines, and surrounding quotes', () => {
    assert.equal(
      sanitizeMongoUri('  "mongodb+srv://alice:Secret123@cluster0.mongodb.net/pragati"\\n  '),
      'mongodb+srv://alice:Secret123@cluster0.mongodb.net/pragati',
    );
    assert.equal(
      sanitizeMongoUri("  'mongodb://localhost:27017/pragati'\n"),
      'mongodb://localhost:27017/pragati',
    );
  });

  it('strips an accidental MONGODB_URI= prefix', () => {
    assert.equal(
      sanitizeMongoUri('MONGODB_URI="mongodb+srv://alice:pass@cluster0.mongodb.net/pragati"'),
      'mongodb+srv://alice:pass@cluster0.mongodb.net/pragati',
    );
  });

  it('encodes unescaped special characters in userinfo without touching tail hosts', () => {
    assert.equal(
      sanitizeMongoUri('mongodb+srv://user@name:p@ss:w/rd?#%@cluster0.mongodb.net/pragati?w=majority'),
      'mongodb+srv://user%40name:p%40ss%3Aw%2Frd%3F%23%25@cluster0.mongodb.net/pragati?w=majority',
    );
    assert.equal(
      sanitizeMongoUri('mongodb+srv://alice:my pass+1@cluster0.mongodb.net/pragati'),
      'mongodb+srv://alice:my%20pass%2B1@cluster0.mongodb.net/pragati',
    );
  });

  it('preserves already percent-encoded credentials without double-encoding', () => {
    const uri = 'mongodb+srv://alice:Demo%401234%231@cluster0.mongodb.net/pragati';
    assert.equal(sanitizeMongoUri(uri), uri);
  });

  it('handles unauthenticated local and multi-host replica-set URIs', () => {
    assert.equal(
      sanitizeMongoUri('  mongodb://localhost:27017/pragati  '),
      'mongodb://localhost:27017/pragati',
    );
    assert.equal(
      sanitizeMongoUri('mongodb://alice:p@ss@host1:27017,host2:27017/pragati?replicaSet=rs0'),
      'mongodb://alice:p%40ss@host1:27017,host2:27017/pragati?replicaSet=rs0',
    );
  });

  it('returns empty string for empty input', () => {
    assert.equal(sanitizeMongoUri(''), '');
    assert.equal(sanitizeMongoUri('   '), '');
  });
});

describe('classifyDbError', () => {
  it('classifies missing config errors', () => {
    assert.equal(classifyDbError(new Error('[CONFIG] MONGODB_URI is not set.')), 'missing_uri');
    assert.equal(classifyDbError(new Error('[CONFIG] JWT_SECRET is missing.')), 'missing_jwt_secret');
  });

  it('classifies URI parse errors', () => {
    const err = Object.assign(new Error('Unescaped at-sign in authority section'), {
      name: 'MongoParseError',
    });
    assert.equal(classifyDbError(err), 'invalid_uri');
  });

  it('classifies authentication failures', () => {
    const byMsg = Object.assign(new Error('bad auth : authentication failed'), {
      name: 'MongoServerError',
    });
    const byCode = Object.assign(new Error('Authentication failed.'), {
      name: 'MongoServerError',
      code: 8000,
    });
    assert.equal(classifyDbError(byMsg), 'auth_failed');
    assert.equal(classifyDbError(byCode), 'auth_failed');
  });

  it('classifies permission denied errors', () => {
    const err = Object.assign(new Error('not authorized on pragati to execute command'), {
      name: 'MongoServerError',
      code: 13,
    });
    assert.equal(classifyDbError(err), 'permission_denied');
  });

  it('classifies DNS lookup failures', () => {
    assert.equal(
      classifyDbError(new Error('querySrv ENOTFOUND _mongodb._tcp.cluster0.mongodb.net')),
      'dns_not_found',
    );
  });

  it('classifies TLS failures', () => {
    assert.equal(
      classifyDbError(new Error('error:0A000438:SSL routines::tlsv1 alert internal error')),
      'tls_error',
    );
  });

  it('classifies server selection and disconnected socket errors as network_timeout', () => {
    const sel = Object.assign(new Error('Server selection timed out after 5000 ms'), {
      name: 'MongooseServerSelectionError',
    });
    const notConn = Object.assign(new Error('Client must be connected before running operations'), {
      name: 'MongoNotConnectedError',
    });
    assert.equal(classifyDbError(sel), 'network_timeout');
    assert.equal(classifyDbError(notConn), 'network_timeout');
  });

  it('falls back to unreachable for unknown errors', () => {
    assert.equal(classifyDbError(new Error('something unexpected')), 'unreachable');
  });
});

describe('isDbInfraError', () => {
  it('returns true for database and driver infra failures', () => {
    assert.equal(
      isDbInfraError(
        Object.assign(new Error('bad auth : authentication failed'), { name: 'MongoServerError' }),
      ),
      true,
    );
    assert.equal(
      isDbInfraError(Object.assign(new Error('Invalid scheme'), { name: 'MongoParseError' })),
      true,
    );
    assert.equal(
      isDbInfraError(Object.assign(new Error('timed out'), { name: 'MongooseServerSelectionError' })),
      true,
    );
  });

  it('returns false for application/data errors and generic bugs', () => {
    assert.equal(isDbInfraError(Object.assign(new Error('Cast failed'), { name: 'CastError' })), false);
    assert.equal(isDbInfraError(Object.assign(new Error('Invalid'), { name: 'ValidationError' })), false);
    assert.equal(isDbInfraError(Object.assign(new Error('E11000 duplicate key'), { code: 11000 })), false);
    assert.equal(isDbInfraError(new TypeError('Cannot read properties of undefined')), false);
  });
});
