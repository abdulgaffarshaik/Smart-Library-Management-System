import crypto from 'crypto';
import pool from '../config/db.js';
import { verifyFirebaseIdToken } from '../middleware/auth_middleware.js';

// Formats sequential library member ID (e.g. M-1001)
function generateMemberCode(id) {
  return `M-${1000 + Number(id)}`;
}

// Authenticates or registers a user via Firebase Google / Email token
export const firebaseAuthSync = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const bodyToken = req.body?.idToken;
    const idToken =
      bodyToken || (authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : '');

    if (!idToken) {
      return res.status(400).json({ message: 'Firebase ID token is required' });
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    const email = String(decoded.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ message: 'Email not available in Firebase token' });
    }

    const displayName = String(
      req.body?.name || decoded.name || email.split('@')[0] || 'Library Member'
    ).trim();
    const avatar = String(decoded.picture || '');
    const provider = decoded.firebase?.sign_in_provider === 'google.com' ? 'google' : 'firebase';
    const requestedLoginRole = req.body?.loginRole;

    const existingRes = await pool.query(
      'SELECT * FROM users WHERE firebase_uid = $1 OR email = $2 LIMIT 1',
      [decoded.sub, email]
    );

    let user = existingRes.rows[0];

    if (!user) {
      const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      const initialRole = adminEmail && email === adminEmail ? 'admin' : 'member';

      const inserted = await pool.query(
        `INSERT INTO users (firebase_uid, name, email, avatar, role, auth_provider)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [decoded.sub, displayName, email, avatar, initialRole, provider]
      );
      user = inserted.rows[0];

      const memberCode = generateMemberCode(user.id);
      const updatedCode = await pool.query(
        'UPDATE users SET member_code = $1 WHERE id = $2 RETURNING *',
        [memberCode, user.id]
      );
      user = updatedCode.rows[0];
    } else {
      if (!user.is_active) {
        return res.status(403).json({ message: 'Your library account has been deactivated.' });
      }
      if (!user.firebase_uid || (!user.avatar && avatar)) {
        const updated = await pool.query(
          `UPDATE users
           SET firebase_uid = COALESCE(firebase_uid, $1),
               avatar = CASE WHEN avatar = '' OR avatar IS NULL THEN $2 ELSE avatar END
           WHERE id = $3
           RETURNING *`,
          [decoded.sub, avatar, user.id]
        );
        user = updated.rows[0];
      }
    }

    if (requestedLoginRole && requestedLoginRole !== 'member') {
      if (requestedLoginRole === 'admin' && user.role !== 'admin') {
        return res.status(403).json({ message: 'Access denied. Admin account required.' });
      }
      if (requestedLoginRole === 'librarian' && !['librarian', 'admin'].includes(user.role)) {
        return res.status(403).json({ message: 'Access denied. Librarian account required.' });
      }
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');
    const deviceInfo = String(req.headers['user-agent'] || 'Web Browser').slice(0, 240);
    const ipAddress = String(
      req.headers['x-forwarded-for'] || req.socket?.remoteAddress || ''
    ).slice(0, 75);

    await pool.query(
      `INSERT INTO user_sessions (user_id, session_token, device_info, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [user.id, sessionToken, deviceInfo, ipAddress]
    );

    res.json({ user, sessionToken });
  } catch (err) {
    if (err.message?.includes('Firebase token')) {
      return res.status(401).json({ message: err.message });
    }
    next(err);
  }
};

// Returns authenticated user profile and loan/fine/notification counts
export const getMe = async (req, res, next) => {
  try {
    const loansRes = await pool.query(
      "SELECT COUNT(*)::int AS active_loans FROM loans WHERE user_id = $1 AND status IN ('issued', 'overdue')",
      [req.user.id]
    );
    const finesRes = await pool.query(
      "SELECT COALESCE(SUM(amount), 0)::numeric(10,2) AS pending_fines FROM fines WHERE user_id = $1 AND status = 'pending'",
      [req.user.id]
    );
    const unreadNotifRes = await pool.query(
      'SELECT COUNT(*)::int AS unread_notifications FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user.id]
    );

    res.json({
      user: req.user,
      summary: {
        activeLoans: loansRes.rows[0].active_loans,
        pendingFines: Number(finesRes.rows[0].pending_fines),
        unreadNotifications: unreadNotifRes.rows[0].unread_notifications,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Updates user profile fields and notification preference
export const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, department, email_notifications, avatar } = req.body;
    const updated = await pool.query(
      `UPDATE users
       SET name = COALESCE(NULLIF(TRIM($1), ''), name),
           phone = COALESCE($2, phone),
           department = COALESCE($3, department),
           email_notifications = COALESCE($4, email_notifications),
           avatar = COALESCE($5, avatar)
       WHERE id = $6
       RETURNING *`,
      [name ?? '', phone, department, email_notifications, avatar, req.user.id]
    );
    res.json({ user: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Lists recent notifications for the current user
export const getNotifications = async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
      [req.user.id]
    );
    res.json({ notifications: result.rows });
  } catch (err) {
    next(err);
  }
};

// Marks all unread notifications as read
export const markNotificationsRead = async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET is_read = true WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
};

// Lists active non-revoked login sessions for the current user
export const getActiveSessions = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, session_token, device_info, ip_address, login_at, last_active_at
       FROM user_sessions
       WHERE user_id = $1 AND is_revoked = false
       ORDER BY last_active_at DESC
       LIMIT 20`,
      [req.user.id]
    );
    res.json({ sessions: result.rows });
  } catch (err) {
    next(err);
  }
};

// Revokes a specific login session by id
export const revokeSession = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await pool.query(
      'UPDATE user_sessions SET is_revoked = true WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ message: 'Session not found' });
    }
    res.json({ message: 'Session revoked' });
  } catch (err) {
    next(err);
  }
};

// Signs out all other active sessions except the current one
export const revokeOtherSessions = async (req, res, next) => {
  try {
    const currentSessionToken = req.headers['x-session-id'] || '';
    await pool.query(
      'UPDATE user_sessions SET is_revoked = true WHERE user_id = $1 AND session_token != $2',
      [req.user.id, currentSessionToken]
    );
    res.json({ message: 'All other sessions signed out' });
  } catch (err) {
    next(err);
  }
};

// Marks the current session as revoked on logout
export const logoutCurrentSession = async (req, res, next) => {
  try {
    const currentSessionToken = req.headers['x-session-id'] || '';
    if (currentSessionToken) {
      await pool.query(
        'UPDATE user_sessions SET is_revoked = true WHERE user_id = $1 AND session_token = $2',
        [req.user.id, currentSessionToken]
      );
    }
    res.json({ message: 'Logged out' });
  } catch (err) {
    next(err);
  }
};
