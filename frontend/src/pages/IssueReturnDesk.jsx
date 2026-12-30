import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { QrCode, RefreshCw } from 'lucide-react';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { apiRequest } from '../utils/api';

// Staff circulation desk for issuing and returning books with barcode/QR scanning
export default function IssueReturnDesk() {
  const location = useLocation();
  const [mode, setMode] = useState('issue'); // 'issue' | 'return'
  const [memberCode, setMemberCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [activity, setActivity] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHistory = async () => {
    try {
      const data = await apiRequest('/circulation/history');
      setActivity((data.loans || []).slice(0, 10));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('scan') === '1') {
      setScannerOpen(true);
    }
  }, [location.search]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!barcode.trim()) {
      setError('Please scan or enter a book barcode.');
      return;
    }
    if (mode === 'issue' && !memberCode.trim()) {
      setError('Member code (e.g. M-1001) is required to issue a book.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'issue') {
        await apiRequest('/circulation/issue', {
          method: 'POST',
          body: JSON.stringify({
            memberCode: memberCode.trim(),
            barcode: barcode.trim(),
            dueDate: dueDate || undefined,
          }),
        });
        setNotice(`Book ${barcode.trim()} issued to ${memberCode.trim()}.`);
      } else {
        const res = await apiRequest('/circulation/return', {
          method: 'POST',
          body: JSON.stringify({
            memberCode: memberCode.trim(),
            barcode: barcode.trim(),
          }),
        });
        setNotice(
          res.fine
            ? `Book returned. Overdue fine of ₹${res.fine.amount} generated.`
            : 'Book returned successfully.'
        );
      }
      setBarcode('');
      await loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">CIRCULATION</span>
          <h1>Issue &amp; return desk</h1>
          <p className="sd-muted">
            Check books out or in, scan a copy barcode/QR, and assign loan dates.
          </p>
        </div>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}
      {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

      <div className="sd-two-col">
        <section className="sd-card">
          <div className="sd-mode-pills">
            <button
              type="button"
              className={`sd-pill-tab ${mode === 'issue' ? 'is-active' : ''}`}
              onClick={() => setMode('issue')}
            >
              Issue book
            </button>
            <button
              type="button"
              className={`sd-pill-tab ${mode === 'return' ? 'is-active' : ''}`}
              onClick={() => setMode('return')}
            >
              Return book
            </button>
          </div>

          <form onSubmit={handleSubmit} className="sd-form">
            <div className="sd-field">
              <label>Member ID {mode === 'return' ? '(optional)' : '*'}</label>
              <input
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                placeholder="e.g. M-1001"
              />
            </div>

            <div className="sd-field">
              <label>Book Barcode / QR *</label>
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="e.g. BK-02843"
              />
            </div>

            {mode === 'issue' && (
              <div className="sd-field">
                <label>Custom Due Date (optional, default 14 days)</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            )}

            <button type="submit" className="sd-btn sd-btn-primary" disabled={submitting}>
              <RefreshCw size={15} />
              <span>
                {submitting
                  ? 'Processing...'
                  : mode === 'issue'
                  ? 'Confirm Issue'
                  : 'Confirm Return'}
              </span>
            </button>
          </form>
        </section>

        <section className="sd-card sd-scanner-card">
          <h2>Barcode / QR scanner</h2>
          <p className="sd-muted">
            Scan a physical book label with your camera to auto-fill the barcode field.
          </p>
          <div className="sd-scanner-preview">
            <QrCode size={48} />
            <button
              type="button"
              className="sd-btn sd-btn-primary"
              onClick={() => setScannerOpen(true)}
            >
              Open Camera Scanner
            </button>
          </div>
        </section>
      </div>

      <section className="sd-card sd-table-card">
        <div className="sd-card-head">
          <h2>Recent desk activity</h2>
        </div>
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Book</th>
                <th>Member</th>
                <th>Status</th>
                <th>Due Date</th>
              </tr>
            </thead>
            <tbody>
              {activity.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sd-empty">
                    No circulation activity yet.
                  </td>
                </tr>
              ) : (
                activity.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.book_title}</strong>
                      <div className="sd-subtext">{l.book_barcode}</div>
                    </td>
                    <td>
                      {l.member_name} · {l.member_code}
                    </td>
                    <td>
                      <span
                        className={`sd-pill ${
                          l.status === 'returned'
                            ? 'sd-pill-green'
                            : l.status === 'overdue'
                            ? 'sd-pill-red'
                            : 'sd-pill-blue'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td>{new Date(l.due_date).toLocaleDateString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => setBarcode(code)}
      />
    </div>
  );
}
