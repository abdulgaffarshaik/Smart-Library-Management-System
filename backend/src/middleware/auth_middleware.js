import crypto from 'crypto';
import pool from '../config/db.js';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';

let cachedCerts = null;
let certsExpiresAt = 0;

// Fetches and caches Google's X.509 public certs for Firebase token verification
async function getGooglePublicCerts() {
  if (cachedCerts && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }
  const certsRes = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!certsRes.ok) {
    throw new Error('Unable to fetch Google public keys');
  }

  const cacheControl = certsRes.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  cachedCerts = await certsRes.json();
  certsExpiresAt = Date.now() + maxAgeMs;
  return cachedCerts;
}

// Verifies Firebase ID token signature and claims
export async function verifyFirebaseIdToken(idToken) {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('FIREBASE_PROJECT_ID is not configured on the server');
  }
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase token format');
  }

  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));

  if (!header.kid || header.alg !== 'RS256') {
    throw new Error('Invalid Firebase token header');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Invalid Firebase token key id');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  const isValid = verifier.verify(cert, Buffer.from(parts[2], 'base64url'));
  if (!isValid) {
    throw new Error('Invalid Firebase token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    !payload.sub ||
    payload.exp <= nowSec
  ) {
    throw new Error('Expired or invalid Firebase token claims');
  }

  return payload;
}

// Verifies Firebase Bearer token and loads the corresponding PostgreSQL user
export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, Firebase token missing' });
    }

    const idToken = authHeader.split(' ')[1];
    const decoded = await verifyFirebaseIdToken(idToken);
    const email = String(decoded.email || '').trim().toLowerCase();

    const userRes = await pool.query(
      'SELECT * FROM users WHERE firebase_uid = $1 OR email = $2 LIMIT 1',
      [decoded.sub, email]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ message: 'User account not registered. Please sign in again.' });
    }

    const user = userRes.rows[0];
    if (!user.is_active) {
      return res.status(403).json({ message: 'Your library account has been deactivated.' });
    }

    const sessionToken = req.headers['x-session-id'];
    if (sessionToken) {
      const sessRes = await pool.query(
        'SELECT id, is_revoked FROM user_sessions WHERE session_token = $1 AND user_id = $2 LIMIT 1',
        [sessionToken, user.id]
      );
      if (sessRes.rows.length > 0) {
        if (sessRes.rows[0].is_revoked) {
          return res.status(401).json({ message: 'Session has been revoked. Please sign in again.' });
        }
        await pool.query(
          'UPDATE user_sessions SET last_active_at = CURRENT_TIMESTAMP WHERE id = $1',
          [sessRes.rows[0].id]
        );
      }
    }

    req.user = user;
    req.firebase = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: err.message || 'Invalid or expired Firebase token' });
  }
}

// Role-Based Access Control guard
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Requires ${allowedRoles.join(' or ')} role.`,
      });
    }
    next();
  };
}
