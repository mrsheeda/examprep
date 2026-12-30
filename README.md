# ExamPrep

A configurable quiz and mock-test portal for certification candidates, students, tutors and independent training providers.

## Features

- Define courses and optional domains.
- Manage multiple-choice questions, answer keys, explanations, difficulty and approval status.
- Import validated CSV or XLSX question banks, with duplicate detection, row-level errors, domain mapping and import review.
- Practice by course/domain, run timed mock exams, bookmark questions and review results.
- Store each authenticated user's workspace in Cloudflare D1.
- No AI service or API key required: document conversion can be done separately.

## Local development

Requires Node.js 22.13+ and npm. The original project uses React, TypeScript, Vinext, Vite, Cloudflare Workers and D1.

```bash
npm ci
npm run build
npx wrangler d1 execute DB --local --persist-to .wrangler/state --config dist/server/wrangler.json --file drizzle/0000_uneven_gorilla_man.sql
npm run dev
```

Open the loopback development URL printed by the server. The portable development profile supports mock sign-in at `/signin-with-chatgpt?return_to=/`. This mock identity is for local testing only. Consult [STARTER.md](STARTER.md) for build details and local migrations.

## Deployment

This source snapshot retains its original ChatGPT Sites / Cloudflare runtime architecture, without a deployed Site ID or account data. The current implementation uses trusted platform-injected identity headers and a D1 database binding named `DB`. The source is not a turnkey authenticated public deployment on arbitrary hosting. Before deploying independently:

1. Configure a real Cloudflare D1 database and apply the SQL migration.
2. Replace `app/chatgpt-auth.ts` with a production authentication integration and enforce verified sessions on every state endpoint.
3. Never trust client-supplied identity headers; strip them at the trusted edge or verify signed identity tokens.
4. Add server-side role-based access control if separate administrators and students share a question bank. Currently the Admin and Student modes share a single user's workspace and are UI modes, not a multi-user authorization boundary.
5. Configure deployment, security and backups for your target environment.

## Question bank format

Download [CSV template](public/question-bank-template.csv) or [Excel template](public/question-bank-template.xlsx), select a course and import via the admin portal. The importer supports:

`Question ID, Domain, Question, Option A, Option B, Option C, Option D, Option E, Option F, Correct Answer, Explanation, Difficulty`

The answer is a letter (A–F), not the answer text. There must be at least two options. Domains should match the selected course or be mapped in the import review. Use Easy, Medium or Hard for difficulty.

For scanned PDFs or Word files: extract the text (OCR where necessary), then convert it externally to the template. Review the resulting questions and answer keys before uploading. The portal contains no AI model. [sample-questions.txt](examples/sample-questions.txt) is a separate original demonstration input, not a real exam question bank and not directly importable. Convert it to CSV or XLSX first.

The built-in sample questions are for demonstration and are not official exam questions. Import only content you own or have permission to use; proprietary question banks, uploaded files and private student/workspace data are deliberately excluded.

## Source layout

- `app/`: portal UI, seed content, import parser and workspace API
- `db/`, `drizzle/`: persistence schema and migration
- `public/`: question bank templates and favicon
- `worker/`: Cloudflare Worker entrypoint
- `scripts/`: build and local development tooling

## License

No project-wide license has been selected yet. Third-party license notices remain in their original files. Contact the repository owner for reuse terms.
