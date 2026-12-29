# ShelfDesk — Smart Library Management System

ShelfDesk is a full-stack web application designed to digitize library operations with Role-Based Access Control (RBAC), Firebase authentication, real-time book catalog & cover previews, barcode/QR scanning, built-in PDF & EPUB reading, Razorpay overdue fine payments, session management, and analytics.

## Tech Stack

- **Frontend:** React 19, Vite, React Router, Lucide Icons, `html5-qrcode`, `epubjs`, Firebase Auth, Razorpay Checkout
- **Backend:** Node.js, Express 5, `pg` (PostgreSQL), `multer`, `razorpay`, `helmet`, `compression`, `express-rate-limit`
- **Database:** PostgreSQL

## Key Features

1. **Authentication & RBAC:** Firebase Authentication (Google Sign-In & Email/Password) with `admin`, `librarian`, and `member` roles.
2. **Session Management:** Multi-device active session tracking (`user_sessions`), remote session revocation, and 15-minute inactivity auto-logout.
3. **Book Catalog & Covers:** Search by Title, Author, ISBN, or Barcode; filter by Category and Availability (`Available`, `Issued`, `Reserved`); Grid & Table views; OpenLibrary ISBN auto-fill.
4. **Circulation Desk:** Issue and return books using Member ID and Barcode/QR scanner (camera + manual entry) with automatic due-date tracking.
5. **Reservations & Renewals:** Waitlist queue for unavailable books, automatic pickup notifications on return, and loan renewal requests/approvals.
6. **Overdue Fines & Razorpay:** Configurable fine rules (`fine_per_day`, `max_fine_per_item`) with Razorpay checkout and HMAC signature verification.
7. **Digital Library & History:** Upload PDFs/EPUBs and read them inline inside the built-in PDF/EPUB reader, plus complete borrowing history.
8. **Reports & Admin Portal:** Inventory, borrowing trends, overdue breakdown, active members, CSV export, user/role management, and library settings.

## Project Structure

```text
Smart-Library-Management-System/
├── backend/
│   ├── database/schema.sql
│   └── src/
│       ├── config/db.js
│       ├── middleware/auth_middleware.js
│       ├── controllers/
│       ├── routes/
│       ├── app.js
│       └── server.js
├── frontend/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── pages/
│       ├── utils/
│       └── App.jsx
└── README.md
```

## Local Setup

### 1. Database
Create a PostgreSQL database named `shelfdesk`:
```sql
CREATE DATABASE shelfdesk;
```

### 2. Backend
```bash
cd backend
cp .env.example .env
# Fill DATABASE_URL, FIREBASE_PROJECT_ID, ADMIN_EMAIL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
npm install
npm run dev
```

### 3. Frontend
```bash
cd frontend
cp .env.example .env
# Fill VITE_API_URL and Firebase web config
npm install
npm run dev
```
