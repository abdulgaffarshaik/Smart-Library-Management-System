import pool from '../config/db.js';

// Issues a book copy to a registered member using memberCode/userId + barcode/bookId
export const issueBook = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { userId, memberCode, bookId, barcode, dueDate } = req.body;
    await client.query('BEGIN');

    const memberRes = userId
      ? await client.query('SELECT * FROM users WHERE id = $1', [userId])
      : await client.query('SELECT * FROM users WHERE LOWER(member_code) = LOWER($1)', [
          String(memberCode || '').trim(),
        ]);

    if (memberRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Library member not found' });
    }
    const member = memberRes.rows[0];

    const bookRes = bookId
      ? await client.query('SELECT * FROM books WHERE id = $1 FOR UPDATE', [bookId])
      : await client.query('SELECT * FROM books WHERE LOWER(barcode) = LOWER($1) FOR UPDATE', [
          String(barcode || '').trim(),
        ]);

    if (bookRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Book not found for that ID or barcode' });
    }
    const book = bookRes.rows[0];

    if (book.available_copies <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'No available copies left for this book' });
    }

    const settingsRes = await client.query('SELECT * FROM library_settings WHERE id = 1');
    const loanDays = settingsRes.rows[0]?.loan_duration_days || 14;
    const computedDue = dueDate
      ? new Date(dueDate)
      : new Date(Date.now() + loanDays * 24 * 60 * 60 * 1000);

    const loanRes = await client.query(
      `INSERT INTO loans (book_id, user_id, issued_by, due_date, status)
       VALUES ($1, $2, $3, $4, 'issued')
       RETURNING *`,
      [book.id, member.id, req.user.id, computedDue]
    );

    await client.query(
      'UPDATE books SET available_copies = available_copies - 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [book.id]
    );

    // If this member had a ready_for_pickup reservation for this book, mark it fulfilled
    await client.query(
      `UPDATE reservations
       SET status = 'fulfilled'
       WHERE book_id = $1 AND user_id = $2 AND status IN ('waitlisted', 'ready_for_pickup')`,
      [book.id, member.id]
    );

    await client.query(
      `INSERT INTO notifications (user_id, type, title, message)
       VALUES ($1, 'due_soon', $2, $3)`,
      [
        member.id,
        'Book Issued',
        `"${book.title}" has been issued to you. Due date: ${computedDue.toDateString()}.`,
      ]
    );

    await client.query('COMMIT');
    res.status(201).json({ loan: loanRes.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// Records a book return, computes overdue fine if late, and notifies next waitlisted member
export const returnBook = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { loanId, barcode, memberCode } = req.body;
    await client.query('BEGIN');

    let loanRes;
    if (loanId) {
      loanRes = await client.query(
        "SELECT * FROM loans WHERE id = $1 AND status IN ('issued', 'overdue') FOR UPDATE",
        [loanId]
      );
    } else {
      loanRes = await client.query(
        `SELECT l.*
         FROM loans l
         JOIN books b ON b.id = l.book_id
         JOIN users u ON u.id = l.user_id
         WHERE LOWER(b.barcode) = LOWER($1)
           AND ($2 = '' OR LOWER(u.member_code) = LOWER($2))
           AND l.status IN ('issued', 'overdue')
         ORDER BY l.issue_date ASC
         LIMIT 1
         FOR UPDATE`,
        [String(barcode || '').trim(), String(memberCode || '').trim()]
      );
    }

    if (loanRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'No active loan found to return' });
    }

    const loan = loanRes.rows[0];
    const now = new Date();
    const due = new Date(loan.due_date);
    const msPerDay = 24 * 60 * 60 * 1000;
    const overdueDays = Math.max(0, Math.floor((now.getTime() - due.getTime()) / msPerDay));

    const settingsRes = await client.query('SELECT * FROM library_settings WHERE id = 1');
    const settings = settingsRes.rows[0] || {
      fine_per_day: 10,
      max_fine_per_item: 500,
      hold_pickup_days: 3,
    };

    let createdFine = null;
    if (overdueDays > 0) {
      const rawFine = overdueDays * Number(settings.fine_per_day);
      const finalFine = Math.min(rawFine, Number(settings.max_fine_per_item));
      const fineRes = await client.query(
        `INSERT INTO fines (loan_id, user_id, overdue_days, amount, status)
         VALUES ($1, $2, $3, $4, 'pending')
         RETURNING *`,
        [loan.id, loan.user_id, overdueDays, finalFine]
      );
      createdFine = fineRes.rows[0];

      await client.query(
        `INSERT INTO notifications (user_id, type, title, message)
         VALUES ($1, 'overdue', 'Overdue Fine Generated', $2)`,
        [
          loan.user_id,
          `A fine of ₹${finalFine.toFixed(2)} was generated for ${overdueDays} overdue day(s).`,
        ]
      );
    }

    const updatedLoan = await client.query(
      "UPDATE loans SET status = 'returned', return_date = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *",
      [loan.id]
    );

    await client.query(
      'UPDATE books SET available_copies = available_copies + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [loan.book_id]
    );

    // Promote first waitlisted reservation if any
    const nextHold = await client.query(
      `SELECT r.*, b.title AS book_title
       FROM reservations r
       JOIN books b ON b.id = r.book_id
       WHERE r.book_id = $1 AND r.status = 'waitlisted'
       ORDER BY r.created_at ASC
       LIMIT 1`,
      [loan.book_id]
    );

    if (nextHold.rows.length > 0) {
      const hold = nextHold.rows[0];
      const pickupBy = new Date(
        Date.now() + Number(settings.hold_pickup_days || 3) * 24 * 60 * 60 * 1000
      );
      await client.query(
        "UPDATE reservations SET status = 'ready_for_pickup', pickup_by = $1 WHERE id = $2",
        [pickupBy, hold.id]
      );
      await client.query(
        `INSERT INTO notifications (user_id, type, title, message)
         VALUES ($1, 'reservation_ready', 'Reserved Book Ready', $2)`,
        [
          hold.user_id,
          `"${hold.book_title}" is now ready for pickup until ${pickupBy.toDateString()}.`,
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ loan: updatedLoan.rows[0], fine: createdFine });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// Borrowing history (members see own loans; librarians/admins see all)
export const getBorrowingHistory = async (req, res, next) => {
  try {
    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    const { status } = req.query;

    // Sync overdue status for past-due active loans
    await pool.query(
      "UPDATE loans SET status = 'overdue' WHERE status = 'issued' AND due_date < CURRENT_TIMESTAMP"
    );

    const conditions = [];
    const params = [];

    if (!isStaff) {
      params.push(req.user.id);
      conditions.push(`l.user_id = $${params.length}`);
    }
    if (status && ['issued', 'returned', 'overdue'].includes(status)) {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT
         l.*,
         b.title AS book_title,
         b.author AS book_author,
         b.barcode AS book_barcode,
         u.name AS member_name,
         u.member_code,
         u.email AS member_email
       FROM loans l
       JOIN books b ON b.id = l.book_id
       JOIN users u ON u.id = l.user_id
       ${whereClause}
       ORDER BY l.issue_date DESC
       LIMIT 100`,
      params
    );

    res.json({ loans: result.rows });
  } catch (err) {
    next(err);
  }
};

// Returns loans due within 3 days or already overdue
export const getDueAlerts = async (req, res, next) => {
  try {
    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    const params = isStaff ? [] : [req.user.id];
    const userFilter = isStaff ? '' : 'AND l.user_id = $1';

    const result = await pool.query(
      `SELECT
         l.id,
         l.due_date,
         l.status,
         b.title AS book_title,
         u.name AS member_name,
         u.member_code
       FROM loans l
       JOIN books b ON b.id = l.book_id
       JOIN users u ON u.id = l.user_id
       WHERE l.status IN ('issued', 'overdue')
         AND l.due_date <= CURRENT_TIMESTAMP + INTERVAL '3 days'
         ${userFilter}
       ORDER BY l.due_date ASC
       LIMIT 25`,
      params
    );

    res.json({ alerts: result.rows });
  } catch (err) {
    next(err);
  }
};
