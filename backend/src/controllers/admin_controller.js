import pool from '../config/db.js';

// Lists all registered users, librarians, and admins with loan/fine totals
export const getAdminUsers = async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        u.id,
        u.member_code,
        u.name,
        u.email,
        u.phone,
        u.department,
        u.role,
        u.auth_provider,
        u.is_active,
        u.created_at,
        COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('issued', 'overdue'))::int AS active_loans,
        COALESCE(SUM(f.amount) FILTER (WHERE f.status = 'pending'), 0)::numeric(10,2) AS pending_fines
      FROM users u
      LEFT JOIN loans l ON l.user_id = u.id
      LEFT JOIN fines f ON f.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);

    res.json({ users: result.rows });
  } catch (err) {
    next(err);
  }
};

// Updates a user's RBAC role (admin, librarian, or member)
export const updateUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!['admin', 'librarian', 'member'].includes(role)) {
      return res.status(400).json({ message: 'Role must be admin, librarian, or member' });
    }
    if (Number(id) === Number(req.user.id) && role !== 'admin') {
      return res.status(400).json({ message: 'You cannot remove your own admin role' });
    }

    const updated = await pool.query(
      'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, member_code, name, email, role, is_active',
      [role, id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Activates or deactivates a library user account
export const updateUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    if (Number(id) === Number(req.user.id) && !is_active) {
      return res.status(400).json({ message: 'You cannot deactivate your own admin account' });
    }

    const updated = await pool.query(
      'UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, name, email, role, is_active',
      [Boolean(is_active), id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Permanently removes a user account
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (Number(id) === Number(req.user.id)) {
      return res.status(400).json({ message: 'You cannot delete your own admin account' });
    }

    const deleted = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id, name, email', [id]);
    if (deleted.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User deleted successfully', user: deleted.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Returns configurable library loan and fine rules
export const getLibrarySettings = async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM library_settings WHERE id = 1');
    res.json({ settings: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Updates library loan duration, renewal limit, and fine rules
export const updateLibrarySettings = async (req, res, next) => {
  try {
    const {
      library_name,
      loan_duration_days,
      max_renewals,
      hold_pickup_days,
      fine_per_day,
      max_fine_per_item,
    } = req.body;

    const updated = await pool.query(
      `UPDATE library_settings
       SET library_name = COALESCE(NULLIF(TRIM($1), ''), library_name),
           loan_duration_days = COALESCE($2, loan_duration_days),
           max_renewals = COALESCE($3, max_renewals),
           hold_pickup_days = COALESCE($4, hold_pickup_days),
           fine_per_day = COALESCE($5, fine_per_day),
           max_fine_per_item = COALESCE($6, max_fine_per_item),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1
       RETURNING *`,
      [
        library_name ?? '',
        loan_duration_days !== undefined ? Number(loan_duration_days) : null,
        max_renewals !== undefined ? Number(max_renewals) : null,
        hold_pickup_days !== undefined ? Number(hold_pickup_days) : null,
        fine_per_day !== undefined ? Number(fine_per_day) : null,
        max_fine_per_item !== undefined ? Number(max_fine_per_item) : null,
      ]
    );

    res.json({ settings: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};
