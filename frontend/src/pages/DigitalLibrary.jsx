import React, { useEffect, useRef, useState } from 'react';
import ePub from 'epubjs';
import { BookOpen, ChevronLeft, ChevronRight, Download, FileText, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL, apiRequest, getFreshIdToken } from '../utils/api';

// Digital library with in-browser PDF/EPUB reader and physical borrowing history
export default function DigitalLibrary() {
  const { user } = useAuth();
  const isStaff = ['admin', 'librarian'].includes(user?.role);

  const [resources, setResources] = useState([]);
  const [history, setHistory] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [authorSource, setAuthorSource] = useState('');
  const [format, setFormat] = useState('PDF');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const [readerItem, setReaderItem] = useState(null);
  const [readerUrl, setReaderUrl] = useState('');
  const [readerIsPdf, setReaderIsPdf] = useState(true);
  const [readerLoading, setReaderLoading] = useState(false);
  const epubContainerRef = useRef(null);
  const epubRenditionRef = useRef(null);
  const epubBookRef = useRef(null);

  const loadData = async () => {
    try {
      const [resData, histData] = await Promise.all([
        apiRequest('/digital'),
        apiRequest('/circulation/history'),
      ]);
      setResources(resData.resources || []);
      setHistory(histData.loans || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('author_source', authorSource.trim());
      fd.append('format', format);
      fd.append('file', file);

      await apiRequest('/digital', {
        method: 'POST',
        body: fd,
      });
      setUploadOpen(false);
      setTitle('');
      setAuthorSource('');
      setFile(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenReader = async (resource) => {
    setError('');
    setReaderItem(resource);
    const isPdf = String(resource.file_name || '').toLowerCase().endsWith('.pdf');
    setReaderIsPdf(isPdf);
    setReaderLoading(true);
    try {
      const token = await getFreshIdToken();
      const res = await fetch(`${API_BASE_URL}/digital/${resource.id}/view`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to open document reader.');
      const buf = await res.arrayBuffer();

      if (isPdf) {
        const blob = new Blob([buf], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        setReaderUrl(url);
      } else {
        setReaderUrl('');
        setTimeout(() => {
          if (!epubContainerRef.current) return;
          epubContainerRef.current.innerHTML = '';
          const book = ePub(buf);
          epubBookRef.current = book;
          const rendition = book.renderTo(epubContainerRef.current, {
            width: '100%',
            height: '100%',
            spread: 'auto',
          });
          epubRenditionRef.current = rendition;
          rendition.display();
        }, 50);
      }
    } catch (err) {
      setError(err.message);
      setReaderItem(null);
    } finally {
      setReaderLoading(false);
    }
  };

  const handleCloseReader = () => {
    if (readerUrl) URL.revokeObjectURL(readerUrl);
    if (epubBookRef.current) {
      try {
        epubBookRef.current.destroy();
      } catch {
        // ignore
      }
      epubBookRef.current = null;
      epubRenditionRef.current = null;
    }
    setReaderUrl('');
    setReaderItem(null);
  };

  const handleDownload = async (resource) => {
    try {
      const token = await getFreshIdToken();
      const res = await fetch(`${API_BASE_URL}/digital/${resource.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resource.file_name || `${resource.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiRequest(`/digital/${id}`, { method: 'DELETE' });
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
          <h1>Digital library &amp; borrowing history</h1>
          <p className="sd-muted">
            Read permitted e-books and PDFs online, and review physical book loan history.
          </p>
        </div>
        {isStaff && (
          <button type="button" className="sd-btn sd-btn-primary" onClick={() => setUploadOpen(true)}>
            <Upload size={15} />
            <span>Upload E-book / PDF</span>
          </button>
        )}
      </div>

      {error && <div className="sd-alert sd-alert-error">{error}</div>}

      <section className="sd-digital-grid">
        {resources.length === 0 ? (
          <div className="sd-card sd-empty">No digital resources uploaded yet.</div>
        ) : (
          resources.map((r) => (
            <div key={r.id} className="sd-card sd-digital-card">
              <div className="sd-digital-icon">
                <FileText size={22} />
              </div>
              <h3>{r.title}</h3>
              <p className="sd-muted">{r.author_source || 'Library Resource'}</p>
              <div className="sd-digital-foot">
                <span className="sd-pill sd-pill-blue">{r.format}</span>
                <div className="sd-row-actions">
                  <button
                    type="button"
                    className="sd-btn sd-btn-primary sd-btn-sm"
                    onClick={() => handleOpenReader(r)}
                  >
                    <BookOpen size={14} />
                    <span>Read</span>
                  </button>
                  <button
                    type="button"
                    className="sd-icon-btn"
                    onClick={() => handleDownload(r)}
                    title="Download PDF"
                  >
                    <Download size={14} />
                  </button>
                  {isStaff && (
                    <button
                      type="button"
                      className="sd-icon-btn sd-text-red"
                      onClick={() => handleDelete(r.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="sd-card sd-table-card">
        <div className="sd-card-head">
          <h2>Borrowing history</h2>
        </div>
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Book</th>
                <th>Member</th>
                <th>Status</th>
                <th>Due Date</th>
                <th>Returned</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sd-empty">
                    No borrowing history yet.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <strong>{h.book_title}</strong>
                    </td>
                    <td>
                      {h.member_name} · {h.member_code}
                    </td>
                    <td>
                      <span
                        className={`sd-pill ${
                          h.status === 'returned'
                            ? 'sd-pill-green'
                            : h.status === 'overdue'
                            ? 'sd-pill-red'
                            : 'sd-pill-slate'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>
                    <td>{new Date(h.due_date).toLocaleDateString()}</td>
                    <td>{h.return_date ? new Date(h.return_date).toLocaleDateString() : '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {readerItem && (
        <div className="sd-reader-overlay" onClick={handleCloseReader}>
          <div className="sd-reader-shell" onClick={(e) => e.stopPropagation()}>
            <div className="sd-reader-bar">
              <div>
                <strong>{readerItem.title}</strong>
                <span className="sd-subtext">
                  {readerItem.author_source || 'Digital Library Reader'}
                </span>
              </div>
              <div className="sd-row-actions">
                {!readerIsPdf && (
                  <>
                    <button
                      type="button"
                      className="sd-btn sd-btn-outline sd-btn-sm"
                      onClick={() => epubRenditionRef.current?.prev()}
                    >
                      <ChevronLeft size={15} />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      className="sd-btn sd-btn-outline sd-btn-sm"
                      onClick={() => epubRenditionRef.current?.next()}
                    >
                      <span>Next</span>
                      <ChevronRight size={15} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="sd-btn sd-btn-outline sd-btn-sm"
                  onClick={() => handleDownload(readerItem)}
                >
                  <Download size={14} />
                  <span>Download</span>
                </button>
                <button type="button" className="sd-icon-btn" onClick={handleCloseReader}>
                  <X size={17} />
                </button>
              </div>
            </div>
            <div className="sd-reader-frame-wrap">
              {readerLoading ? (
                <div className="sd-empty">Opening document...</div>
              ) : !readerIsPdf ? (
                <div ref={epubContainerRef} className="sd-epub-stage" />
              ) : (
                <iframe
                  title={readerItem.title}
                  src={readerUrl}
                  className="sd-reader-iframe"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {uploadOpen && (
        <div className="sd-modal-backdrop" onClick={() => setUploadOpen(false)}>
          <div className="sd-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sd-modal-head">
              <h3>Upload E-book / PDF</h3>
              <button type="button" className="sd-icon-btn" onClick={() => setUploadOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handleUpload} className="sd-form">
              <div className="sd-field">
                <label>Title *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="sd-field">
                <label>Author / Source</label>
                <input value={authorSource} onChange={(e) => setAuthorSource(e.target.value)} />
              </div>
              <div className="sd-field">
                <label>Format</label>
                <select value={format} onChange={(e) => setFormat(e.target.value)}>
                  <option value="PDF">PDF</option>
                  <option value="E-book">E-book</option>
                </select>
              </div>
              <div className="sd-field">
                <label>File (PDF / EPUB) *</label>
                <input
                  type="file"
                  accept=".pdf,.epub"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </div>
              <div className="sd-modal-actions">
                <button
                  type="button"
                  className="sd-btn sd-btn-ghost"
                  onClick={() => setUploadOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="sd-btn sd-btn-primary" disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
