import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  BookmarkPlus,
  Edit2,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import BookCover from '../components/BookCover';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

const EMPTY_BOOK = {
  isbn: '',
  barcode: '',
  title: '',
  author: '',
  subject: '',
  publisher: '',
  category_id: '',
  shelf_location: '',
  total_copies: 1,
};

// Book catalog with grid/table views, ISBN auto-fill, search, filters, and reservations
export default function BookCatalog() {
  const { user } = useAuth();
  const location = useLocation();
  const isStaff = ['admin', 'librarian'].includes(user?.role);

  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [availability, setAvailability] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [form, setForm] = useState(EMPTY_BOOK);
  const [saving, setSaving] = useState(false);
  const [lookingUpIsbn, setLookingUpIsbn] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryId) qs.set('category_id', categoryId);
      if (availability) qs.set('availability', availability);

      const [booksRes, catsRes] = await Promise.all([
        apiRequest(`/books?${qs.toString()}`),
        apiRequest('/books/categories'),
      ]);
      setBooks(booksRes.books || []);
      setCategories(catsRes.categories || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [categoryId, availability]);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('add') === '1' && isStaff) {
      setEditingBook(null);
      setForm(EMPTY_BOOK);
      setModalOpen(true);
    }
  }, [location.search, isStaff]);

  const handleOpenCreate = () => {
    setEditingBook(null);
    setForm(EMPTY_BOOK);
    setModalOpen(true);
  };

  const handleOpenEdit = (book) => {
    setEditingBook(book);
    setForm({
      isbn: book.isbn || '',
      barcode: book.barcode || '',
      title: book.title || '',
      author: book.author || '',
      subject: book.subject || '',
      publisher: book.publisher || '',
      category_id: book.category_id || '',
      shelf_location: book.shelf_location || '',
      total_copies: book.total_copies || 1,
    });
    setModalOpen(true);
  };

  const handleIsbnLookup = async () => {
    const cleanIsbn = form.isbn.replace(/[^0-9Xx]/g, '');
    if (!cleanIsbn) {
      setError('Enter an ISBN first to auto-fill book details.');
      return;
    }
    setLookingUpIsbn(true);
    setError('');
    try {
      const res = await fetch(
        `https://openlibrary.org/api/books?bibkeys=ISBN:${cleanIsbn}&format=json&jscmd=data`
      );
      const data = await res.json();
      const info = data[`ISBN:${cleanIsbn}`];
      if (!info) {
        setError('No metadata found on OpenLibrary for that ISBN.');
        return;
      }
      setForm((prev) => ({
        ...prev,
        title: info.title || prev.title,
        author: info.authors?.[0]?.name || prev.author,
        publisher: info.publishers?.[0]?.name || prev.publisher,
        subject: info.subjects?.[0]?.name || prev.subject,
      }));
    } catch {
      setError('Could not reach OpenLibrary ISBN lookup.');
    } finally {
      setLookingUpIsbn(false);
    }
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingBook) {
        await apiRequest(`/books/${editingBook.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setNotice('Book updated successfully.');
      } else {
        await apiRequest('/books', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setNotice('Book added to catalog.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBook = async (book) => {
    if (!window.confirm(`Delete "${book.title}" from catalog?`)) return;
    setError('');
    try {
      await apiRequest(`/books/${book.id}`, { method: 'DELETE' });
      setNotice('Book removed.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReserve = async (book) => {
    setError('');
    setNotice('');
    try {
      await apiRequest('/reservations', {
        method: 'POST',
        body: JSON.stringify({ bookId: book.id }),
      });
      setNotice(`Reservation placed for "${book.title}".`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="sd-page">
      <div className="sd-page-header">
        <div>
          <span className="sd-eyebrow">COLLECTION</span>
          <h1>Book catalog</h1>
          <p className="sd-muted">
            Browse physical stacks with book covers, filter by category or availability, and
            manage catalog records.
          </p>
        </div>
        <div className="sd-row-actions">
          <div className="sd-view-toggle">
            <button
              type="button"
              className={`sd-icon-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Shelf Grid View"
            >
              <LayoutGrid size={16} />
            </button>
            <button
              type="button"
              className={`sd-icon-btn ${viewMode === 'table' ? 'is-active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Table View"
            >
              <List size={16} />
            </button>
          </div>
          {isStaff && (
            <button type="button" className="sd-btn sd-btn-primary" onClick={handleOpenCreate}>
              <Plus size={16} />
              <span>Add Book</span>
            </button>
          )}
        </div>
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}
      {notice && <div className="sd-alert sd-alert-success">{notice}</div>}

      <div className="sd-card sd-filter-card">
        <div className="sd-filter-bar sd-filter-bar--flush">
          <form
            className="sd-search-input"
            onSubmit={(e) => {
              e.preventDefault();
              loadData();
            }}
          >
            <Search size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, author, ISBN, or barcode..."
            />
            <button type="submit" className="sd-btn sd-btn-outline sd-btn-sm">
              Search
            </button>
          </form>

          <div className="sd-filter-selects">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select value={availability} onChange={(e) => setAvailability(e.target.value)}>
              <option value="">All Availability</option>
              <option value="available">Available</option>
              <option value="issued">Issued</option>
              <option value="reserved">Reserved</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="sd-card sd-empty">Loading catalog...</div>
      ) : books.length === 0 ? (
        <div className="sd-card sd-empty">No books match your filters.</div>
      ) : viewMode === 'grid' ? (
        <div className="sd-shelf-grid">
          {books.map((b) => {
            const status =
              b.available_copies > 0
                ? { label: `${b.available_copies} Available`, cls: 'sd-pill-green' }
                : b.reserved_copies > 0
                ? { label: 'Reserved', cls: 'sd-pill-amber' }
                : { label: 'Issued', cls: 'sd-pill-slate' };
            return (
              <div key={b.id} className="sd-shelf-book-card">
                <div className="sd-shelf-cover-wrap">
                  <BookCover isbn={b.isbn} title={b.title} author={b.author} size="md" />
                </div>
                <div className="sd-shelf-book-body">
                  <strong title={b.title}>{b.title}</strong>
                  <span className="sd-subtext">{b.author}</span>
                  <span className="sd-subtext">
                    {b.category_name || 'General'} · {b.barcode}
                  </span>
                  <div className="sd-shelf-book-foot">
                    <span className={`sd-pill ${status.cls}`}>{status.label}</span>
                    <div className="sd-row-actions">
                      <button
                        type="button"
                        className="sd-btn sd-btn-outline sd-btn-sm"
                        onClick={() => handleReserve(b)}
                      >
                        <BookmarkPlus size={13} />
                        <span>Reserve</span>
                      </button>
                      {isStaff && (
                        <>
                          <button
                            type="button"
                            className="sd-icon-btn"
                            onClick={() => handleOpenEdit(b)}
                            title="Edit book"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="sd-icon-btn sd-text-red"
                            onClick={() => handleDeleteBook(b)}
                            title="Delete book"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="sd-card sd-table-card">
          <div className="sd-table-scroll">
            <table className="sd-table">
              <thead>
                <tr>
                  <th>Book</th>
                  <th>ISBN / Barcode</th>
                  <th>Category</th>
                  <th>Shelf</th>
                  <th>Copies</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.map((b) => {
                  const status =
                    b.available_copies > 0
                      ? { label: 'Available', cls: 'sd-pill-green' }
                      : b.reserved_copies > 0
                      ? { label: 'Reserved', cls: 'sd-pill-amber' }
                      : { label: 'Issued', cls: 'sd-pill-slate' };
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="sd-table-book-cell">
                          <BookCover isbn={b.isbn} title={b.title} author={b.author} size="sm" />
                          <div>
                            <strong>{b.title}</strong>
                            <div className="sd-subtext">
                              {b.author} {b.publisher ? `· ${b.publisher}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>{b.isbn}</div>
                        <div className="sd-subtext">{b.barcode}</div>
                      </td>
                      <td>{b.category_name || 'General'}</td>
                      <td>{b.shelf_location || '—'}</td>
                      <td>
                        {b.available_copies} / {b.total_copies}
                      </td>
                      <td>
                        <span className={`sd-pill ${status.cls}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className="sd-row-actions">
                          <button
                            type="button"
                            className="sd-btn sd-btn-outline sd-btn-sm"
                            onClick={() => handleReserve(b)}
                          >
                            <BookmarkPlus size={14} />
                            <span>Reserve</span>
                          </button>
                          {isStaff && (
                            <>
                              <button
                                type="button"
                                className="sd-icon-btn"
                                onClick={() => handleOpenEdit(b)}
                                title="Edit book"
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                className="sd-icon-btn sd-text-red"
                                onClick={() => handleDeleteBook(b)}
                                title="Delete book"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="sd-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="sd-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sd-modal-head">
              <h3>{editingBook ? 'Edit Book Record' : 'Add New Book'}</h3>
              <button type="button" className="sd-icon-btn" onClick={() => setModalOpen(false)}>
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSaveBook} className="sd-form">
              <div className="sd-field">
                <label>ISBN * (Enter ISBN &amp; click Auto-fill to fetch details)</label>
                <div className="sd-manual-code-form">
                  <input
                    required
                    value={form.isbn}
                    onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                    placeholder="e.g. 9780132350884"
                  />
                  <button
                    type="button"
                    className="sd-btn sd-btn-outline"
                    onClick={handleIsbnLookup}
                    disabled={lookingUpIsbn}
                  >
                    <Sparkles size={14} />
                    <span>{lookingUpIsbn ? 'Fetching...' : 'Auto-fill'}</span>
                  </button>
                </div>
              </div>

              <div className="sd-form-grid">
                <div className="sd-field">
                  <label>Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Author *</label>
                  <input
                    required
                    value={form.author}
                    onChange={(e) => setForm({ ...form, author: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Barcode / QR Code</label>
                  <input
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="Auto-generated if empty"
                  />
                </div>
                <div className="sd-field">
                  <label>Category</label>
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sd-field">
                  <label>Subject</label>
                  <input
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Publisher</label>
                  <input
                    value={form.publisher}
                    onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                  />
                </div>
                <div className="sd-field">
                  <label>Shelf Location</label>
                  <input
                    value={form.shelf_location}
                    onChange={(e) => setForm({ ...form, shelf_location: e.target.value })}
                    placeholder="e.g. A2 / 04"
                  />
                </div>
                <div className="sd-field">
                  <label>Total Copies</label>
                  <input
                    type="number"
                    min="1"
                    value={form.total_copies}
                    onChange={(e) => setForm({ ...form, total_copies: e.target.value })}
                  />
                </div>
              </div>

              <div className="sd-modal-actions">
                <button
                  type="button"
                  className="sd-btn sd-btn-ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="sd-btn sd-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingBook ? 'Save Changes' : 'Add Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
