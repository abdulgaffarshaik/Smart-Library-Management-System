import crypto from 'crypto';
import Razorpay from 'razorpay';
import pool from '../config/db.js';

// Initializes Razorpay client when API keys are configured
function getRazorpayClient() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) {
    return null;
  }
  return new Razorpay({ key_id, key_secret });
}

// Lists overdue fines for staff or current member
export const getFines = async (req, res, next) => {
  try {
    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    const whereClause = isStaff ? '' : 'WHERE f.user_id = $1';
    const params = isStaff ? [] : [req.user.id];

    const result = await pool.query(
      `SELECT
         f.*,
         l.due_date,
         l.return_date,
         b.title AS book_title,
         b.barcode AS book_barcode,
         u.name AS member_name,
         u.member_code,
         u.email AS member_email
       FROM fines f
       JOIN loans l ON l.id = f.loan_id
       JOIN books b ON b.id = l.book_id
       JOIN users u ON u.id = f.user_id
       ${whereClause}
       ORDER BY f.created_at DESC`,
      params
    );

    res.json({ fines: result.rows });
  } catch (err) {
    next(err);
  }
};

// Creates a Razorpay order in INR paise for a pending fine
export const createRazorpayOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const fineRes = await pool.query('SELECT * FROM fines WHERE id = $1', [id]);
    if (fineRes.rows.length === 0) {
      return res.status(404).json({ message: 'Fine record not found' });
    }
    const fine = fineRes.rows[0];

    const isStaff = ['admin', 'librarian'].includes(req.user.role);
    if (!isStaff && fine.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to pay this fine' });
    }
    if (fine.status !== 'pending') {
      return res.status(400).json({ message: `Fine is already ${fine.status}` });
    }

    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(500).json({
        message: 'Razorpay keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      });
    }

    const amountPaise = Math.max(100, Math.round(Number(fine.amount) * 100));
    const order = await rzp.orders.create({
      amount: amountPaise,
      currency: fine.currency || 'INR',
      receipt: `shelfdesk_fine_${fine.id}`,
      notes: {
        fine_id: String(fine.id),
        user_id: String(fine.user_id),
      },
    });

    await pool.query('UPDATE fines SET razorpay_order_id = $1 WHERE id = $2', [
      order.id,
      fine.id,
    ]);

    res.json({
      order,
      keyId: process.env.RAZORPAY_KEY_ID,
      fine,
    });
  } catch (err) {
    next(err);
  }
};

// Verifies Razorpay HMAC signature and marks fine as paid
export const verifyRazorpayPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing Razorpay payment verification fields' });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return res.status(500).json({ message: 'RAZORPAY_KEY_SECRET is not configured' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Invalid Razorpay payment signature' });
    }

    const updated = await pool.query(
      `UPDATE fines
       SET status = 'paid',
           razorpay_order_id = $1,
           razorpay_payment_id = $2,
           razorpay_signature = $3,
           paid_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [razorpay_order_id, razorpay_payment_id, razorpay_signature, id]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ message: 'Fine record not found' });
    }

    res.json({ message: 'Payment verified and receipt issued', fine: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Allows staff to waive a pending fine
export const waiveFine = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await pool.query(
      "UPDATE fines SET status = 'waived', paid_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *",
      [id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ message: 'Fine record not found' });
    }
    res.json({ fine: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};
