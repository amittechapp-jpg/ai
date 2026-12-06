# JEEVAN24

Emergency Road Ambulance Booking & Driver Partner Platform across all 22 districts of Haryana, India.

- **Brand:** JEEVAN24
- **Founder:** Amit Kumar

## Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Framer Motion (`motion`), Lucide Icons, Installable PWA (`vite-plugin-pwa`)
- **Backend & Real-Time:** Express (`server.ts`) + WebSockets (`ws`) for live dispatch alerts and atomic driver booking acceptance
- **Database:** PostgreSQL with Drizzle ORM (`src/db/schema.ts`)
- **Authentication:** Firebase Auth (Google Sign-In for Admin) + `scrypt`-hashed email/mobile login with HMAC-signed tokens for Drivers

## Environment Variables

Copy `.env.example` to `.env` (or configure secrets in your hosting provider):

- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: PostgreSQL credentials
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `PAYMENT_MODE`: Set `PAYMENT_MODE=razorpay` with live Razorpay keys for real ₹499 checkout; defaults to `sandbox` server-verified checkout when unset
- `ADMIN_PASSCODE`: Optional passcode fallback (primary Admin login uses Google Sign-In)

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm start
```
