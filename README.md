# Care Refrigeration - Appliance Repair Service

[Production](https://www.carerefrigeration.com) runs on Cloudflare Workers and D1. See the [deployment guide](CLOUDFLARE.md), [staging guide](CLOUDFLARE_STAGING.md) and [admin guide](ADMIN_GUIDE.md).

## Local development

Use Node 24 and run `npm ci`. Create a private .dev.vars file with ADMIN_USERNAME and a unique ADMIN_PASSWORD of at least 16 characters. Run `npm run cf:dev` to use local D1 with mail disabled. Run `npm run cf:check` before merging changes into main.

The Express server remains available for local use and recovery. The legacy Railway staging address redirects to Cloudflare.

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📝 License

This project is private and proprietary.

## 📧 Contact

- **Email**: asadcare94@gmail.com
- **Phone**: +91 9819 124 194
- **Location**: Mumbai, India
