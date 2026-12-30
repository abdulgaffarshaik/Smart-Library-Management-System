import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { API_BASE_URL, apiRequest, getFreshIdToken } from '../utils/api';

// Analytics dashboard for inventory, borrowing trends, overdue loans, and CSV export
export default function ReportsAnalytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    apiRequest('/reports/analytics')
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const token = await getFreshIdToken();
      const res = await fetch(`${API_BASE_URL}/reports/export.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shelfdesk-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const inv = data?.inventory || {};
  const ov = data?.overdue || {};
  const eng = data?.engagement || {};
  const trends = data?.borrowingTrends || [];
  const maxTrend = Math.max(1, ...trends.map((t) => t.loans_count));

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">ANALYTICS</span>
          <h1>Reports &amp; analytics</h1>
          <p className="sd-muted">
            Track book inventory, borrowing trends, overdue loans, and active members.
          </p>
        </div>
        <button
          type="button"
          className="sd-btn sd-btn-primary"
          onClick={handleExportCsv}
          disabled={exporting}
        >
          <Download size={15} />
          <span>{exporting ? 'Exporting...' : 'Export CSV Report'}</span>
        </button>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}

      <div className="sd-two-col">
        <section className="sd-card">
          <h2>Book inventory</h2>
          <strong className="sd-kpi-val">{inv.total_copies ?? 0}</strong>
          <div className="sd-stat-rows">
            <div>
              <span>Available</span>
              <strong>{inv.available_copies ?? 0}</strong>
            </div>
            <div>
              <span>Issued</span>
              <strong>{inv.issued_copies ?? 0}</strong>
            </div>
            <div>
              <span>Reserved</span>
              <strong>{inv.reserved_copies ?? 0}</strong>
            </div>
          </div>
        </section>

        <section className="sd-card">
          <h2>Borrowing trends</h2>
          <strong className="sd-kpi-val">{eng.loans_last_30_days ?? 0} loans (30d)</strong>
          <div className="sd-bars-wrap">
            {trends.length === 0 ? (
              <p className="sd-muted">No borrowing trend data yet.</p>
            ) : (
              trends.map((t) => (
                <div key={t.month_label} className="sd-bar-col">
                  <div
                    className="sd-bar-fill"
                    style={{ height: `${Math.max(12, (t.loans_count / maxTrend) * 100)}%` }}
                  />
                  <span>{t.month_label}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="sd-card">
          <h2>Overdue books</h2>
          <strong className="sd-kpi-val sd-text-red">{ov.total_overdue ?? 0}</strong>
          <div className="sd-stat-rows">
            <div>
              <span>1–3 days overdue</span>
              <strong>{ov.days_1_3 ?? 0}</strong>
            </div>
            <div>
              <span>4–7 days overdue</span>
              <strong>{ov.days_4_7 ?? 0}</strong>
            </div>
            <div>
              <span>8+ days overdue</span>
              <strong>{ov.days_8_plus ?? 0}</strong>
            </div>
          </div>
        </section>

        <section className="sd-card">
          <h2>Active members</h2>
          <strong className="sd-kpi-val">{eng.active_borrowers ?? 0}</strong>
          <p className="sd-muted">Unique borrowers in the last 30 days</p>
        </section>
      </div>
    </div>
  );
}
