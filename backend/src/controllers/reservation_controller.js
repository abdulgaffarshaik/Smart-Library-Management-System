import pool from '../config/db.js';

// Lists book reservations for staff or current member
export const getReservations = async (req, res, next) => {
  try {
    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    const whereClause = isStaff ? '' : 'WHERE r.user_id = $1';
    const params = isStaff ? [] : [req.user.id];

    const result = await pool.query(
      `SELECT
         r.*,
         b.title AS book_title,
         b.author AS book_author,
         b.barcode AS book_barcode,
         u.name AS member_name,
         u.member_code
       FROM reservations r
       JOIN books b ON b.id = r.book_id
       JOIN users u ON u.id = r.user_id
       ${whereClause}
       ORDER BY r.created_at DESC`,
      params
    );

    res.json({ reservations: result.rows });
  } catch (err) {
    next(err);
  }
};

// Creates a hold or waitlist reservation for a book
export const createReservation = async (req, res, next) => {
  try {
    const { bookId } = req.body;
    if (!bookId) {
      return res.status(400).json({ message: 'bookId is required' });
    }

    const bookRes = await pool.query('SELECT * FROM books WHERE id = $1', [bookId]);
    if (bookRes.rows.length === 0) {
      return res.status(404).json({ message: 'Book not found' });
    }

    const existing = await pool.query(
      "SELECT id FROM reservations WHERE book_id = $1 AND user_id = $2 AND status IN ('waitlisted', 'ready_for_pickup')",
      [bookId, req.user.id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: 'You already have an active reservation for this book' });
    }

    const status = bookRes.rows[0].available_copies > 0 ? 'ready_for_pickup' : 'waitlisted';
    const pickupBy =
      status === 'ready_for_pickup'
        ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
        : null;

    const inserted = await pool.query(
      `INSERT INTO reservations (book_id, user_id, status, pickup_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [bookId, req.user.id, status, pickupBy]
    );

    await pool.query(
      'UPDATE books SET reserved_copies = reserved_copies + 1 WHERE id = $1',
      [bookId]
    );

    res.status(201).json({ reservation: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Cancels an active reservation and releases the reserved count
export const cancelReservation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isStaff = ['admin', 'librarian'].includes(req.user.role);

    const existing = await pool.query('SELECT * FROM reservations WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'Reservation not found' });
    }
    const reservation = existing.rows[0];

    if (!isStaff && reservation.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to cancel this reservation' });
    }

    await pool.query("UPDATE reservations SET status = 'cancelled' WHERE id = $1", [id]);
    await pool.query(
      'UPDATE books SET reserved_copies = GREATEST(0, reserved_copies - 1) WHERE id = $1',
      [reservation.book_id]
    );

    res.json({ message: 'Reservation cancelled' });
  } catch (err) {
    next(err);
  }
};

// Lists loan renewal requests for staff or current member
export const getRenewalRequests = async (req, res, next) => {
  try {
    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    const whereClause = isStaff ? '' : 'WHERE rr.user_id = $1';
    const params = isStaff ? [] : [req.user.id];

    const result = await pool.query(
      `SELECT
         rr.*,
         l.due_date AS current_due_date,
         l.renewal_count,
         b.title AS book_title,
         u.name AS member_name,
         u.member_code
       FROM renewal_requests rr
       JOIN loans l ON l.id = rr.loan_id
       JOIN books b ON b.id = l.book_id
       JOIN users u ON u.id = rr.user_id
       ${whereClause}
       ORDER BY rr.created_at DESC`,
      params
    );

    res.json({ renewals: result.rows });
  } catch (err) {
    next(err);
  }
};

// Submits a due-date renewal request for an eligible active loan
export const requestRenewal = async (req, res, next) => {
  try {
    const { loanId } = req.body;
    const loanRes = await pool.query(
      "SELECT * FROM loans WHERE id = $1 AND user_id = $2 AND status = 'issued'",
      [loanId, req.user.id]
    );
    if (loanRes.rows.length === 0) {
      return res.status(404).json({ message: 'Active eligible loan not found' });
    }
    const loan = loanRes.rows[0];

    const settingsRes = await pool.query('SELECT * FROM library_settings WHERE id = 1');
    const settings = settingsRes.rows[0] || { max_renewals: 1, loan_duration_days: 14 };

    if (loan.renewal_count >= settings.max_renewals) {
      return res.status(400).json({ message: 'Maximum renewal limit reached for this loan' });
    }

    const waitlisted = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM reservations WHERE book_id = $1 AND status = 'waitlisted'",
      [loan.book_id]
    );
    if (waitlisted.rows[0].cnt > 0) {
      return res.status(400).json({ message: 'Cannot renew because another member is waiting for this book' });
    }

    const requestedDueDate = new Date(
      new Date(loan.due_date).getTime() + settings.loan_duration_days * 24 * 60 * 60 * 1000
    );

    const created = await pool.query(
      `INSERT INTO renewal_requests (loan_id, user_id, requested_due_date, status)
       VALUES ($1, $2, $3, 'pending')
       RETURNING *`,
      [loan.id, req.user.id, requestedDueDate]
    );

    res.status(201).json({ renewal: created.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Approves or declines a pending renewal request and extends due date
export const reviewRenewal = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { action } = req.body; // 'approved' | 'declined'
    if (!['approved', 'declined'].includes(action)) {
      return res.status(400).json({ message: 'Action must be approved or declined' });
    }

    await client.query('BEGIN');
    const rrRes = await client.query(
      "SELECT * FROM renewal_requests WHERE id = $1 AND status = 'pending' FOR UPDATE",
      [id]
    );
    if (rrRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Pending renewal request not found' });
    }
    const rr = rrRes.rows[0];

    await client.query(
      `UPDATE renewal_requests
       SET status = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [action, req.user.id, id]
    );

    if (action === 'approved') {
      await client.query(
        'UPDATE loans SET due_date = $1, renewal_count = renewal_count + 1 WHERE id = $2',
        [rr.requested_due_date, rr.loan_id]
      );
    }

    await client.query(
      `INSERT INTO notifications (user_id, type, title, message)
       VALUES ($1, 'renewal_update', 'Renewal Request Updated', $2)`,
      [rr.user_id, `Your book renewal request has been ${action}.`]
    );

    await client.query('COMMIT');
    res.json({ message: `Renewal ${action}` });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};
