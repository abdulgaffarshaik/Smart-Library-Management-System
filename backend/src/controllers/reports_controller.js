import pool from '../config/db.js';

// Escapes commas, quotes, and newlines for CSV output
function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Returns inventory, overdue breakdown, active borrowers, and borrowing trends
export const getAnalytics = async (req, res, next) => {
  try {
    const inventoryRes = await pool.query(`
      SELECT
        COALESCE(SUM(total_copies), 0)::int AS total_copies,
        COALESCE(SUM(available_copies), 0)::int AS available_copies,
        COALESCE(SUM(total_copies - available_copies), 0)::int AS issued_copies,
        COALESCE(SUM(reserved_copies), 0)::int AS reserved_copies,
        COUNT(*)::int AS total_titles
      FROM books
    `);

    const overdueRes = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status IN ('issued', 'overdue') AND due_date < CURRENT_TIMESTAMP)::int AS total_overdue,
        COUNT(*) FILTER (WHERE status IN ('issued', 'overdue') AND due_date < CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP - due_date <= INTERVAL '3 days')::int AS days_1_3,
        COUNT(*) FILTER (WHERE status IN ('issued', 'overdue') AND CURRENT_TIMESTAMP - due_date > INTERVAL '3 days' AND CURRENT_TIMESTAMP - due_date <= INTERVAL '7 days')::int AS days_4_7,
        COUNT(*) FILTER (WHERE status IN ('issued', 'overdue') AND CURRENT_TIMESTAMP - due_date > INTERVAL '7 days')::int AS days_8_plus
      FROM loans
    `);

    const activeMembersRes = await pool.query(`
      SELECT
        COUNT(DISTINCT user_id)::int AS active_borrowers,
        COUNT(*)::int AS loans_last_30_days
      FROM loans
      WHERE issue_date >= CURRENT_TIMESTAMP - INTERVAL '30 days'
    `);

    const trendsRes = await pool.query(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', issue_date), 'Mon YYYY') AS month_label,
        COUNT(*)::int AS loans_count
      FROM loans
      WHERE issue_date >= CURRENT_TIMESTAMP - INTERVAL '6 months'
      GROUP BY DATE_TRUNC('month', issue_date)
      ORDER BY DATE_TRUNC('month', issue_date) ASC
    `);

    res.json({
      inventory: inventoryRes.rows[0],
      overdue: overdueRes.rows[0],
      engagement: activeMembersRes.rows[0],
      borrowingTrends: trendsRes.rows,
    });
  } catch (err) {
    next(err);
  }
};

// Exports book inventory and availability status as a downloadable CSV
export const exportLibraryReportCsv = async (req, res, next) => {
  try {
    const booksRes = await pool.query(`
      SELECT
        b.id,
        b.isbn,
        b.barcode,
        b.title,
        b.author,
        COALESCE(c.name, 'Uncategorized') AS category,
        b.publisher,
        b.shelf_location,
        b.total_copies,
        b.available_copies,
        b.reserved_copies
      FROM books b
      LEFT JOIN categories c ON c.id = b.category_id
      ORDER BY b.title ASC
    `);

    const headers = [
      'Book ID',
      'ISBN',
      'Barcode',
      'Title',
      'Author',
      'Category',
      'Publisher',
      'Shelf',
      'Total Copies',
      'Available Copies',
      'Reserved Copies',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const b of booksRes.rows) {
      lines.push(
        [
          b.id,
          b.isbn,
          b.barcode,
          b.title,
          b.author,
          b.category,
          b.publisher,
          b.shelf_location,
          b.total_copies,
          b.available_copies,
          b.reserved_copies,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shelfdesk-library-report.csv"');
    res.send(lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
};
