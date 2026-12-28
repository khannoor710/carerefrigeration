# Care Refrigeration - Appliance Repair Service

See the [Cloudflare release and rollback guide](CLOUDFLARE.md) for Workers, D1 and Resend. The [Railway checklist](RAILWAY_DEPLOYMENT.md) applies to the legacy Express service. See the [admin guide](ADMIN_GUIDE.md) for the inbox and gallery.

## Local development

Use Node.js 24. Run `npm ci`, copy `.env.local.example` to `.env.local` if it does not exist and set a unique random ADMIN_PASSWORD. Keep MAIL_DISABLED=1 in previews. Run `npm run dev:all` and open http://127.0.0.1:5173/ or http://127.0.0.1:5173/admin.

## Validation

Run `npm run lint` and `npm test`. The test command builds the site and runs isolated tests with no outbound mail. The server serves the Vite build, handles callbacks and admin sessions and stores enquiries and WebP gallery uploads in SQLite. No Gemini key is required.

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📝 License

This project is private and proprietary.

## 📧 Contact

- **Email**: asadcare94@gmail.com
- **Phone**: +91 9819 124 194
- **Location**: Mumbai, India
