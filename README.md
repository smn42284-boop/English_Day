# THRIVE – MY ENGLISH DAY

Corporate social-learning frontend for Coca-Cola Pinya Beverages Myanmar.

## Interfaces
- `/`: words, phrases, saved favorites, search, and little wins.
- `/posts/:id`: original learning entry, isolated comments, sorting, and fixed composer.
- `/admin/activities`: content management, drafts, Publish Now, and Myanmar-time scheduling.
- `/admin/activities/:id`: editing and comment moderation.
- `/admin/dashboard`: illustrative engagement reports and CSV exports.
- `/display`: read-only TV view, automatic community rotation, QR, and offline recovery.

Light/dark preference is remembered; learning data changes are in-memory and reset on reload. No database, employee authentication, automatic scheduled publication, or Outlook delivery is connected. All participant statistics are illustrative.

See [publishing and Outlook integration](docs/publishing-integration.md) for the separate Node.js, Azure Cosmos DB, Microsoft Entra ID, and Microsoft Graph handoff. Brand fonts and colors are configurable in `src/styles.css`; the shared brand uses `public/logo.png`.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/56bd3ae7-c560-4e31-b1ac-14e21570ad66).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
