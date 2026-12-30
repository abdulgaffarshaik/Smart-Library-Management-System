import React, { useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

// Dynamically loads Razorpay checkout.js if it wasn't loaded on initial page load
function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// Overdue fines table with Razorpay checkout and staff waive action
export default function FinesCheckout() {
  const { user, refreshProfile } = useAuth();
  const isStaff = ['admin', 'librarian'].includes(user?.role);

  const [fines, setFines] = useState([]);
  const [payingId, setPayingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFines = async () => {
    try {
      const data = await apiRequest('/fines');
      setFines(data.fines || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadFines();
  }, []);

  const handlePayWithRazorpay = async (fine) => {
    setError('');
    setNotice('');
    setPayingId(fine.id);
    try {
      const { order, keyId } = await apiRequest(`/fines/${fine.id}/razorpay-order`, {
        method: 'POST',
      });

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Razorpay checkout script failed to load. Please check your internet or disable ad-blocker.');
      }

      const options = {
        key: keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'ShelfDesk Library',
        description: `Overdue fine for ${fine.book_title}`,
        order_id: order.id,
        prefill: {
          name: fine.member_name || user?.name,
          email: fine.member_email || user?.email,
        },
        handler: async (response) => {
          try {
            await apiRequest(`/fines/${fine.id}/razorpay-verify`, {
              method: 'POST',
              body: JSON.stringify(response),
            });
            setNotice('Payment verified! Fine receipt issued.');
            await loadFines();
            await refreshProfile();
          } catch (err) {
            setError(err.message);
          }
        },
        theme: {
          color: '#1D4ED8',
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setError(err.message);
    } finally {
      setPayingId(null);
    }
  };

  const handleWaive = async (fineId) => {
    setError('');
    try {
      await apiRequest(`/fines/${fineId}/waive`, { method: 'PATCH' });
      setNotice('Fine waived.');
      await loadFines();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">PAYMENTS</span>
          <h1>Fines &amp; Razorpay checkout</h1>
          <p className="sd-muted">
            Review overdue fines, pay online via Razorpay (UPI / Card / Netbanking), and view
            receipts.
          </p>
        </div>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}
      {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

      <section className="sd-card sd-table-card">
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Book / Member</th>
                <th>Overdue Days</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Receipt / Payment ID</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {fines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sd-empty">
                    No overdue fines recorded.
                  </td>
                </tr>
              ) : (
                fines.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <strong>{f.book_title}</strong>
                      <div className="sd-subtext">
                        {f.member_name} · {f.member_code}
                      </div>
                    </td>
                    <td>{f.overdue_days} day(s)</td>
                    <td>
                      <strong>₹{Number(f.amount).toFixed(2)}</strong>
                    </td>
                    <td>
                      <span
                        className={`sd-pill ${
                          f.status === 'paid'
                            ? 'sd-pill-green'
                            : f.status === 'waived'
                            ? 'sd-pill-slate'
                            : 'sd-pill-amber'
                        }`}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td>{f.razorpay_payment_id || 'Not issued'}</td>
                    <td>
                      {f.status === 'pending' && (
                        <div className="sd-row-actions">
                          <button
                            type="button"
                            className="sd-btn sd-btn-primary sd-btn-sm"
                            disabled={payingId === f.id}
                            onClick={() => handlePayWithRazorpay(f)}
                          >
                            <CreditCard size={14} />
                            <span>
                              {payingId === f.id
                                ? 'Opening...'
                                : `Pay ₹${Number(f.amount).toFixed(2)} with Razorpay`}
                            </span>
                          </button>
                          {isStaff && (
                            <button
                              type="button"
                              className="sd-btn sd-btn-outline sd-btn-sm"
                              onClick={() => handleWaive(f.id)}
                            >
                              Waive
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}