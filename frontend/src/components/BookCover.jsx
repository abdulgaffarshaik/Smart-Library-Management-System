import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

// Displays ISBN book cover from OpenLibrary with fallback cover card
export default function BookCover({ isbn, title, author, size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const cleanIsbn = String(isbn || '').replace(/[^0-9Xx]/g, '');
  const coverUrl = cleanIsbn
    ? `https://covers.openlibrary.org/b/isbn/${cleanIsbn}-${size === 'lg' ? 'L' : 'M'}.jpg?default=false`
    : '';

  if (!coverUrl || failed) {
    return (
      <div className={`sd-book-cover sd-book-cover--fallback sd-book-cover--${size}`}>
        <BookOpen size={size === 'sm' ? 16 : 22} />
        {size !== 'sm' && (
          <>
            <strong>{title || 'Untitled'}</strong>
            <span>{author || ''}</span>
          </>
        )}
      </div>
    );
  }

  return (
    <img
      src={coverUrl}
      alt={title || 'Book cover'}
      className={`sd-book-cover sd-book-cover--${size}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
