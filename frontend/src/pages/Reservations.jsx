import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

// Manages book waitlist reservations and loan renewal requests/approvals
export default function Reservations() {
  const { user } = useAuth();
  const isStaff = ['admin', 'librarian'].includes(user?.role);

  const [reservations, setReservations] = useState([]);
  const [renewals, setRenewals] = useState([]);
  const [activeLoans, setActiveLoans] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = async () => {
    try {
      const [resData, renData, loanData] = await Promise.all([
        apiRequest('/reservations'),
        apiRequest('/reservations/renewals'),
        apiRequest('/circulation/history?status=issued'),
      ]);
      setReservations(resData.reservations || []);
      setRenewals(renData.renewals || []);
      setActiveLoans(loanData.loans || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCancelReservation = async (id) => {
    setError('');
    try {
      await apiRequest(`/reservations/${id}`, { method: 'DELETE' });
      setNotice('Reservation cancelled.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRequestRenewal = async (loanId) => {
    setError('');
    setNotice('');
    try {
      await apiRequest('/reservations/renewals', {
        method: 'POST',
        body: JSON.stringify({ loanId }),
      });
      setNotice('Renewal request submitted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReviewRenewal = async (id, action) => {
    setError('');
    try {
      await apiRequest(`/reservations/renewals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setNotice(`Renewal ${action}.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">CIRCULATION</span>
          <h1>Reservations &amp; renewals</h1>
          <p className="sd-muted">
            Manage book holds, pickup windows, and loan renewal requests.
          </p>
        </div>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}
      {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

      <section className="sd-card sd-table-card">
        <div className="sd-card-head">
          <h2>Reservation queue</h2>
        </div>
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Book / Member</th>
                <th>Status</th>
                <th>Pickup By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {reservations.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sd-empty">
                    No reservations found.
                  </td>
                </tr>
              ) : (
                reservations.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.book_title}</strong>
                      <div className="sd-subtext">
                        {r.member_name} · {r.member_code}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`sd-pill ${
                          r.status === 'ready_for_pickup'
                            ? 'sd-pill-green'
                            : r.status === 'waitlisted'
                            ? 'sd-pill-amber'
                            : 'sd-pill-slate'
                        }`}
                      >
                        {r.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>{r.pickup_by ? new Date(r.pickup_by).toLocaleDateString() : '—'}</td>
                    <td>
                      {['waitlisted', 'ready_for_pickup'].includes(r.status) && (
                        <button
                          type="button"
                          className="sd-btn sd-btn-outline sd-btn-sm"
                          onClick={() => handleCancelReservation(r.id)}
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!isStaff && activeLoans.length > 0 && (
        <section className="sd-card sd-table-card">
          <div className="sd-card-head">
            <h2>Request renewal on active loans</h2>
          </div>
          <div className="sd-table-scroll">
            <table className="sd-table">
              <thead>
                <tr>
                  <th>Book</th>
                  <th>Current Due Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {activeLoans.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.book_title}</strong>
                    </td>
                    <td>{new Date(l.due_date).toLocaleDateString()}</td>
                    <td>
                      <button
                        type="button"
                        className="sd-btn sd-btn-primary sd-btn-sm"
                        onClick={() => handleRequestRenewal(l.id)}
                      >
                        Request Renewal
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="sd-card sd-table-card">
        <div className="sd-card-head">
          <h2>Renewal requests</h2>
        </div>
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Book / Member</th>
                <th>Current Due</th>
                <th>Requested Due</th>
                <th>Status</th>
                {isStaff && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {renewals.length === 0 ? (
                <tr>
                  <td colSpan={isStaff ? 5 : 4} className="sd-empty">
                    No renewal requests yet.
                  </td>
                </tr>
              ) : (
                renewals.map((rr) => (
                  <tr key={rr.id}>
                    <td>
                      <strong>{rr.book_title}</strong>
                      <div className="sd-subtext">
                        {rr.member_name} · {rr.member_code}
                      </div>
                    </td>
                    <td>{new Date(rr.current_due_date).toLocaleDateString()}</td>
                    <td>{new Date(rr.requested_due_date).toLocaleDateString()}</td>
                    <td>
                      <span
                        className={`sd-pill ${
                          rr.status === 'approved'
                            ? 'sd-pill-green'
                            : rr.status === 'declined'
                            ? 'sd-pill-red'
                            : 'sd-pill-amber'
                        }`}
                      >
                        {rr.status}
                      </span>
                    </td>
                    {isStaff && (
                      <td>
                        {rr.status === 'pending' && (
                          <div className="sd-row-actions">
                            <button
                              type="button"
                              className="sd-btn sd-btn-primary sd-btn-sm"
                              onClick={() => handleReviewRenewal(rr.id, 'approved')}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="sd-btn sd-btn-outline sd-btn-sm"
                              onClick={() => handleReviewRenewal(rr.id, 'declined')}
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </td>
                    )}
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
