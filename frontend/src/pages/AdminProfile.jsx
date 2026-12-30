import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

// Admin user/role management, circulation rules, user profile, and active sessions
export default function AdminProfile() {
  const { user, updateUserProfile, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [emailNotifications, setEmailNotifications] = useState(
    user?.email_notifications ?? true
  );

  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [newCategory, setNewCategory] = useState('');
  const [settings, setSettings] = useState({
    loan_duration_days: 14,
    max_renewals: 1,
    hold_pickup_days: 3,
    fine_per_day: 10,
    max_fine_per_item: 500,
  });

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [uRes, sRes, cRes] = await Promise.all([
        apiRequest('/admin/users'),
        apiRequest('/admin/settings'),
        apiRequest('/books/categories'),
      ]);
      setUsers(uRes.users || []);
      if (sRes.settings) setSettings(sRes.settings);
      setCategories(cRes.categories || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadSessions = async () => {
    try {
      const sRes = await apiRequest('/auth/sessions');
      setSessions(sRes.sessions || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
    loadAdminData();
  }, [isAdmin]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await updateUserProfile({
        name,
        phone,
        department,
        email_notifications: emailNotifications,
      });
      setNotice('Profile updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRoleChange = async (targetId, nextRole) => {
    setError('');
    try {
      await apiRequest(`/admin/users/${targetId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (!window.confirm(`Delete ${targetUser.name} (${targetUser.email})?`)) return;
    setError('');
    try {
      await apiRequest(`/admin/users/${targetUser.id}`, { method: 'DELETE' });
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setNotice('Circulation & fine rules updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    setError('');
    try {
      await apiRequest('/books/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategory.trim() }),
      });
      setNewCategory('');
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setError('');
    try {
      await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      await loadSessions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setError('');
    try {
      await apiRequest('/auth/sessions/revoke-others', { method: 'POST' });
      setNotice('Signed out from all other devices.');
      await loadSessions();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">MANAGEMENT</span>
          <h1>{isAdmin ? 'Admin & profile' : 'User profile'}</h1>
          <p className="sd-muted">
            {isAdmin
              ? 'Manage library access, policies, categories, and your account details.'
              : 'Manage your account and notification preferences.'}
          </p>
        </div>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}
      {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

      <div className="sd-two-col">
        <section className="sd-card">
          <h2>User profile</h2>
          <p className="sd-muted">
            {user?.member_code} · Role: <strong>{user?.role}</strong>
          </p>
          <form onSubmit={handleSaveProfile} className="sd-form">
            <div className="sd-field">
              <label>Full name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="sd-field">
              <label>Email</label>
              <input value={user?.email || ''} disabled />
            </div>
            <div className="sd-field">
              <label>Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="sd-field">
              <label>Department</label>
              <input value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <label className="sd-checkbox">
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
              />
              <span>Due date &amp; overdue email notifications</span>
            </label>
            <div className="sd-row-actions">
              <button type="submit" className="sd-btn sd-btn-primary">
                Save Profile
              </button>
              <button type="button" className="sd-btn sd-btn-outline" onClick={logout}>
                Logout
              </button>
            </div>
          </form>
        </section>

        {isAdmin && (
          <section className="sd-card">
            <h2>Circulation &amp; fine rules</h2>
            <form onSubmit={handleSaveSettings} className="sd-form">
              <div className="sd-form-grid">
                <div className="sd-field">
                  <label>Standard loan (days)</label>
                  <input
                    type="number"
                    min="1"
                    value={settings.loan_duration_days}
                    onChange={(e) =>
                      setSettings({ ...settings, loan_duration_days: e.target.value })
                    }
                  />
                </div>
                <div className="sd-field">
                  <label>Max renewals</label>
                  <input
                    type="number"
                    min="0"
                    value={settings.max_renewals}
                    onChange={(e) => setSettings({ ...settings, max_renewals: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Fine per day (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={settings.fine_per_day}
                    onChange={(e) => setSettings({ ...settings, fine_per_day: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Max fine per item (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={settings.max_fine_per_item}
                    onChange={(e) =>
                      setSettings({ ...settings, max_fine_per_item: e.target.value })
                    }
                  />
                </div>
              </div>
              <button type="submit" className="sd-btn sd-btn-primary">
                Save Rules
              </button>
            </form>

            <div className="sd-divider" />

            <h3>Book categories ({categories.length})</h3>
            <form onSubmit={handleAddCategory} className="sd-manual-code-form">
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="New category name"
              />
              <button type="submit" className="sd-btn sd-btn-outline">
                Add
              </button>
            </form>
          </section>
        )}
      </div>

      {isAdmin && (
        <section className="sd-card sd-table-card">
          <div className="sd-card-head">
            <h2>Users &amp; librarians ({users.length})</h2>
          </div>
          <div className="sd-table-scroll">
            <table className="sd-table">
              <thead>
                <tr>
                  <th>Name / Email</th>
                  <th>Member ID</th>
                  <th>Role</th>
                  <th>Active Loans</th>
                  <th>Pending Fines</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      <div className="sd-subtext">{u.email}</div>
                    </td>
                    <td>{u.member_code}</td>
                    <td>
                      <select
                        value={u.role}
                        disabled={u.id === user?.id}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      >
                        <option value="member">member</option>
                        <option value="librarian">librarian</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td>{u.active_loans}</td>
                    <td>₹{Number(u.pending_fines || 0).toFixed(2)}</td>
                    <td>
                      {u.id !== user?.id && (
                        <button
                          type="button"
                          className="sd-icon-btn sd-text-red"
                          onClick={() => handleDeleteUser(u)}
                          title="Delete user"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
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
          <div>
            <h2>Active sessions ({sessions.length})</h2>
            <p className="sd-muted">
              Devices currently signed into your account (15-min inactivity auto-logout enabled).
            </p>
          </div>
          {sessions.length > 1 && (
            <button
              type="button"
              className="sd-btn sd-btn-outline sd-btn-sm"
              onClick={handleRevokeOtherSessions}
            >
              Sign out other devices
            </button>
          )}
        </div>
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Device / Browser</th>
                <th>IP Address</th>
                <th>Last Active</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sd-empty">
                    No active sessions recorded.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => {
                  const isCurrent =
                    s.session_token === localStorage.getItem('shelfdesk_session_id');
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.device_info?.slice(0, 65) || 'Web Browser'}</strong>
                        {isCurrent && (
                          <span className="sd-pill sd-pill-green" style={{ marginLeft: 8 }}>
                            Current
                          </span>
                        )}
                      </td>
                      <td>{s.ip_address || 'Localhost'}</td>
                      <td>{new Date(s.last_active_at).toLocaleString()}</td>
                      <td>
                        {!isCurrent && (
                          <button
                            type="button"
                            className="sd-btn sd-btn-outline sd-btn-sm"
                            onClick={() => handleRevokeSession(s.id)}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
