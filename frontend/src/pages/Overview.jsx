import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Plus,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

// Dashboard overview showing catalog stats, due-date alerts, and quick actions
export default function Overview() {
  const { user, summary } = useAuth();
  const navigate = useNavigate();
  const isStaff = ['admin', 'librarian'].includes(user?.role);

  const [books, setBooks] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [booksRes, alertsRes, historyRes] = await Promise.all([
          apiRequest('/books'),
          apiRequest('/circulation/due-alerts'),
          apiRequest('/circulation/history'),
        ]);
        if (!active) return;
        setBooks(booksRes.books || []);
        setAlerts(alertsRes.alerts || []);
        setLoans(historyRes.loans || []);
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const totalTitles = books.length;
  const activeLoansCount = loans.filter((l) => l.status !== 'returned').length;
  const overdueCount = loans.filter((l) => l.status === 'overdue').length;

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">LIBRARY OVERVIEW</span>
          <h1>Welcome back, {user?.name}</h1>
          <p className="sd-muted">
            Monitor collection availability, active loans, and upcoming return deadlines.
          </p>
        </div>
      </div>

      <div className="sd-kpi-grid">
        <div className="sd-kpi-card">
          <span className="sd-kpi-label">Catalog titles</span>
          <strong className="sd-kpi-val">{loading ? '—' : totalTitles}</strong>
        </div>
        <div className="sd-kpi-card">
          <span className="sd-kpi-label">{isStaff ? 'Active loans' : 'My active loans'}</span>
          <strong className="sd-kpi-val">{loading ? '—' : activeLoansCount}</strong>
        </div>
        <div className="sd-kpi-card">
          <span className="sd-kpi-label">Due soon (3 days)</span>
          <strong className="sd-kpi-val sd-text-amber">{loading ? '—' : alerts.length}</strong>
        </div>
        <div className="sd-kpi-card">
          <span className="sd-kpi-label">Overdue</span>
          <strong className="sd-kpi-val sd-text-red">{loading ? '—' : overdueCount}</strong>
        </div>
      </div>

      <div className="sd-two-col">
        <section className="sd-card">
          <div className="sd-card-head">
            <div>
              <h2>Due date alerts</h2>
              <p className="sd-muted">Upcoming returns and overdue items</p>
            </div>
            <Clock size={18} className="sd-muted" />
          </div>

          {alerts.length === 0 ? (
            <div className="sd-empty">No urgent due dates or overdue books right now.</div>
          ) : (
            <ul className="sd-alert-list">
              {alerts.map((a) => (
                <li key={a.id} className="sd-alert-item">
                  <div className="sd-alert-item-icon">
                    {a.status === 'overdue' ? (
                      <AlertTriangle size={16} className="sd-text-red" />
                    ) : (
                      <Calendar size={16} className="sd-text-amber" />
                    )}
                  </div>
                  <div className="sd-alert-item-body">
                    <strong>{a.book_title}</strong>
                    <span>
                      {a.member_name} ({a.member_code}) · Due{' '}
                      {new Date(a.due_date).toLocaleDateString()}
                    </span>
                  </div>
                  <span
                    className={`sd-pill ${
                      a.status === 'overdue' ? 'sd-pill-red' : 'sd-pill-amber'
                    }`}
                  >
                    {a.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="sd-card">
          <div className="sd-card-head">
            <div>
              <h2>Quick actions</h2>
              <p className="sd-muted">Common tasks for your role</p>
            </div>
          </div>

          <div className="sd-quick-actions">
            <button
              type="button"
              className="sd-quick-btn"
              onClick={() => navigate('/app/catalog')}
            >
              <div>
                <BookOpen size={17} />
                <span>Browse Book Catalog</span>
              </div>
              <ArrowRight size={15} />
            </button>

            {isStaff && (
              <>
                <button
                  type="button"
                  className="sd-quick-btn"
                  onClick={() => navigate('/app/desk')}
                >
                  <div>
                    <RefreshCw size={17} />
                    <span>Issue or Return a Book</span>
                  </div>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  className="sd-quick-btn"
                  onClick={() => navigate('/app/desk?scan=1')}
                >
                  <div>
                    <QrCode size={17} />
                    <span>Scan Book Barcode / QR</span>
                  </div>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  className="sd-quick-btn"
                  onClick={() => navigate('/app/catalog?add=1')}
                >
                  <div>
                    <Plus size={17} />
                    <span>Add New Book Title</span>
                  </div>
                  <ArrowRight size={15} />
                </button>
              </>
            )}

            <button
              type="button"
              className="sd-quick-btn"
              onClick={() => navigate('/app/fines')}
            >
              <div>
                <span>Pending Fines: ₹{Number(summary.pendingFines || 0).toFixed(2)}</span>
              </div>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
