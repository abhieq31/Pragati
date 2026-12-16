# Pragati

A shared board for a small team: everyone sees the work, a blocked task has to say why, and nothing is quietly deleted.

**[Live demo](https://pragatialm.vercel.app)** — `demo.lead@pragati.local` / `Demo@1234`. Same password for `demo.ic@pragati.local`. Public demo workspace; don't put real work there.

![Dashboard — projects, what is overdue, and what is up next](./docs/screenshots/dashboard.png)

## Quickstart

```bash
npm install
USE_IN_MEMORY_MONGO=true npm run dev
```

Open http://localhost:3000. On an empty database the login page becomes **Set up workspace** and the first account is created in the browser. For a real database, copy `.env.example` to `.env.local` and set `MONGODB_URI` and `JWT_SECRET`. The longer path, including running it alone, is in [docs/SELF_HOSTING.md](./docs/SELF_HOSTING.md).

The in-memory database downloads a Mongo binary on first start. If that download fails, set `MONGOMS_VERSION=7.0.7`.

## How it works

Open a project and move tasks across To do, In progress, Review, Blocked, and Done. A new project can start blank or from a lifecycle (change control, deviation, CAPA, a sprint, and others). Contributors see the team board and can update tasks assigned to them. Leads assign work. Admins manage people and an append-only audit log. A personal project stays visible only to its owner.

Reads render on the server. Changes go through a Zod-validated route and are written to the audit log. What is overdue, and what looks likely to slip, is ordinary code in `src/lib` — not a model call.

## Limitations

- Not a validated 21 CFR Part 11 system. The audit trail and the lifecycle shapes are borrowed from regulated work; they have not been through a formal validation.
- Invite-only. There is no public sign-up. Ask for access at [pragatialm.vercel.app/request-access](https://pragatialm.vercel.app/request-access).
- One workspace per deployment. A multi-tenant mode is in the code and stays off unless `PRAGATI_MULTI_TENANT=true`.
- The morning email and browser push do nothing until their environment variables are set.

## License

[MIT](./LICENSE)
