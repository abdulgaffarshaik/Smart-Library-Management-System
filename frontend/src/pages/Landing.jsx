import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookOpen,
  FileText,
  Layers,
  Moon,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import BookCover from '../components/BookCover';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../utils/api';

// Public OpenLibrary-style landing page with stack filters and live book search
export default function Landing() {
  const { theme, toggleTheme } = useAuth();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchCatalogPreview = async (searchText = '', catId = '') => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (searchText.trim()) qs.set('search', searchText.trim());
      if (catId) qs.set('category_id', catId);
      const res = await fetch(`${API_BASE_URL}/books?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBooks((data.books || []).slice(0, 8));
      }
    } catch {
      // Backend might be offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(`${API_BASE_URL}/books/categories`)
      .then((r) => (r.ok ? r.json() : { categories: [] }))
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
    fetchCatalogPreview();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchCatalogPreview(query, activeCategory);
  };

  const handleCategoryClick = (catId) => {
    const next = activeCategory === catId ? '' : catId;
    setActiveCategory(next);
    fetchCatalogPreview(query, next);
  };

  return (
    <div className="sd-landing">
      <header className="sd-landing-bar">
        <div className="sd-container sd-landing-bar-inner">
          <Link to="/" className="sd-brand">
            <span className="sd-brand-icon">
              <BookOpen size={18} />
            </span>
            <span>ShelfDesk</span>
          </Link>

          <form onSubmit={handleSearchSubmit} className="sd-topbar-search">
            <Search size={16} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search books by title, author, ISBN, or category..."
            />
          </form>

          <div className="sd-landing-actions">
            <button
              type="button"
              className="sd-icon-btn"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link to="/auth" className="sd-btn sd-btn-primary">
              <span>Sign in</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      <main className="sd-container sd-landing-main">
        <section className="sd-welcome-banner">
          <div>
            <span className="sd-eyebrow">WELCOME TO SHELFDESK DIGITAL LIBRARY</span>
            <h1>Read free library books, reserve copies, and track your loans.</h1>
            <p className="sd-muted">
              Browse physical stacks with live availability, read digital PDFs online, and manage
              your borrowing history from one workspace.
            </p>
          </div>
          <div className="sd-feature-grid sd-feature-grid--compact">
            <div className="sd-feature-card">
              <span className="sd-feature-icon">
                <BookOpen size={18} />
              </span>
              <h3>Explore the catalog</h3>
              <p>Live available, issued &amp; reserved copy status.</p>
            </div>
            <div className="sd-feature-card">
              <span className="sd-feature-icon">
                <RefreshCw size={18} />
              </span>
              <h3>Issue &amp; return</h3>
              <p>Barcode / QR scan desk with due date tracking.</p>
            </div>
            <div className="sd-feature-card">
              <span className="sd-feature-icon">
                <FileText size={18} />
              </span>
              <h3>Read online</h3>
              <p>Built-in e-book &amp; PDF reader in Digital Library.</p>
            </div>
            <div className="sd-feature-card">
              <span className="sd-feature-icon">
                <Bell size={18} />
              </span>
              <h3>Holds &amp; Razorpay</h3>
              <p>Reservations, renewals, and instant fine checkout.</p>
            </div>
          </div>
        </section>

        <section className="sd-stacks-section">
          <div className="sd-section-head">
            <h2>Browse the stacks</h2>
            <span className="sd-muted">Filter by subject category</span>
          </div>
          <div className="sd-stacks-row">
            <button
              type="button"
              className={`sd-stack-chip ${activeCategory === '' ? 'is-active' : ''}`}
              onClick={() => handleCategoryClick('')}
            >
              <Layers size={16} />
              <span>All Stacks</span>
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`sd-stack-chip ${activeCategory === String(c.id) ? 'is-active' : ''}`}
                onClick={() => handleCategoryClick(String(c.id))}
              >
                <BookOpen size={16} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="sd-shelf-section">
          <div className="sd-section-head">
            <h2>{query ? 'Search results' : 'Trending in the library'}</h2>
            <Link to="/auth" className="sd-link-btn">
              Sign in to borrow or reserve →
            </Link>
          </div>

          {loading ? (
            <div className="sd-card sd-empty">Loading library shelf...</div>
          ) : books.length === 0 ? (
            <div className="sd-card sd-empty">
              No books found. Sign in as Librarian or Admin to add books to the catalog.
            </div>
          ) : (
            <div className="sd-shelf-grid">
              {books.map((b) => {
                const status =
                  b.available_copies > 0
                    ? { label: 'Available', cls: 'sd-pill-green' }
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
                      <div className="sd-shelf-book-foot">
                        <span className={`sd-pill ${status.cls}`}>{status.label}</span>
                        <Link to="/auth" className="sd-btn sd-btn-outline sd-btn-sm">
                          {b.available_copies > 0 ? 'Borrow' : 'Reserve'}
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
