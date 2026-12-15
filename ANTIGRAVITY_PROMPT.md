# Antigravity Agent Instructions – PULSE Expense Tracker

Act as a senior React Native Expo, TypeScript, Node.js, Express and PostgreSQL engineer.

This repository contains a starter application. First inspect every source file and understand the existing architecture. Then install dependencies, validate the project and fix implementation issues without replacing working code unnecessarily.

## Required architecture

- `mobile/`: React Native + Expo Router application.
- `server/`: Node.js + Express REST API.
- PostgreSQL: persistent expense records.
- Receipt uploads: Express multipart endpoint. Current local storage is for development only.

Do not reintroduce Google Sheets or create a second competing database. PostgreSQL is the source of truth in this version.

## Core requirements to preserve and verify

1. Dashboard: total expenses, monthly expenses, weekly expenses, transaction count, project count, project-wise spending, payment method breakdown and recent transactions.
2. Add/edit expense form: project name, amount in INR, expense date, payment dropdown, category dropdown, Paid By, Paid For, description and receipt.
3. Receipt upload: gallery and camera selection, preview, upload to the API and persist the returned URL with the expense.
4. All Expenses: real API-backed records, search, project filter, payment-type filter, edit and delete.
5. Projects: project totals and transaction counts derived from saved records.
6. Validation, loading states, empty states, API error handling and delete confirmation.
7. No dummy records or fake success messages.

## Work to perform

- Inspect mobile and server package files.
- Run `npm install` in `server/` and `mobile/`.
- Start PostgreSQL using the root `docker-compose.yml`.
- Create local `.env` files from the examples, without committing secrets.
- Run the backend and verify `/api/health`.
- Run `npx expo-doctor` and `npm run typecheck` from `mobile/`.
- Fix actual errors found by the checks.
- Verify API routes and ensure the mobile API client uses the correct base URL.
- Confirm the Expo app opens and the dashboard, create, read, update, delete, filters and receipt attachment paths are connected to the real backend.
- Do not claim a test passed unless it was actually run.

## Final response expected from the agent

Summarize modified files, commands executed, tests and results, any required environment configuration, and exact run steps. Clearly identify remaining production gaps such as authentication, role-based access and durable cloud receipt storage.
