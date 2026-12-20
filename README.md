# YODHA Trading Journal

**Your Edge. Your Discipline. Your Growth.**

YODHA Trading Journal is a full-stack web application designed to help
individual traders record, review, and analyze their Futures & Options
(F&O) trading activity. It brings trade records, contract details,
charges, trading mistakes, and performance analytics into one workspace.

> **Project status:** Development project / starter application. Review
> the limitations and integration notes below before using it with live
> brokerage data.

------------------------------------------------------------------------

## Table of Contents

-   [Overview](#overview)
-   [Features](#features)
-   [F&O Trade Details](#fo-trade-details)
-   [Charges and P&L](#charges-and-pl)
-   [Analytics](#analytics)
-   [Technology Stack](#technology-stack)
-   [Project Structure](#project-structure)
-   [Prerequisites](#prerequisites)
-   [Installation and Local Setup](#installation-and-local-setup)
-   [Environment Variables](#environment-variables)
-   [Run the Application](#run-the-application)
-   [MongoDB Setup](#mongodb-setup)
-   [API Overview](#api-overview)
-   [Groww Integration Status](#groww-integration-status)
-   [AI Review Status](#ai-review-status)
-   [Deployment Notes](#deployment-notes)
-   [Security Notes](#security-notes)
-   [Troubleshooting](#troubleshooting)
-   [Roadmap](#roadmap)
-   [Disclaimer](#disclaimer)

------------------------------------------------------------------------

## Overview

Trading performance is not just about profit and loss. Consistent
improvement also requires understanding execution quality, risk,
charges, setups, and repeated behavioural mistakes.

YODHA is intended to help traders:

-   Maintain a structured journal of F&O trades.
-   Record index, contract type, strike, expiry, entry, exit, and
    quantity.
-   Track brokerage and statutory/exchange charges.
-   Tag more than one mistake on a single trade.
-   Review net P&L and historical performance.
-   Identify recurring mistakes and compare performance across
    instruments and setups.

The initial instrument choices are **NIFTY**, **BANKNIFTY**, **SENSEX**,
and a custom instrument name.

## Features

### 1. User accounts

-   Account registration and login.
-   Password hashing using bcrypt.
-   JWT-based authentication for protected API routes.

### 2. Trade journal

-   Create and view trade records.
-   Record BUY or SELL direction.
-   Record entry and exit prices, quantity, date/time, stop loss, and
    target.
-   Store setup, mood, notes, and trade source.
-   Keep trades associated with the authenticated user.
-   Delete a trade from the journal.

### 3. Multiple mistake tagging

A trade can have multiple mistake tags instead of being restricted to
one. Example tags include:

-   FOMO / Chasing
-   Late Entry / Early Entry
-   Revenge Trading
-   Overtrading
-   Oversizing / Excessive Leverage
-   No Stop Loss
-   Moved Stop Loss
-   Premature Exit
-   Held Loser Too Long
-   Wrong Strike / Expiry Selection
-   Trading Against Trend
-   Ignoring Support / Resistance
-   Emotional Trading
-   Trading Outside Plan
-   Other

The list is intended as a journaling taxonomy, not a definitive
diagnosis of trading behaviour.

### 4. F&O contract details

The trade form supports:

-   **Underlying / Index:** NIFTY, BANKNIFTY, SENSEX, or Other.
-   **Contract type:** Options, Futures, or Equity.
-   **Option type:** CE or PE for Options.
-   **Strike price:** Numeric strike value for Options.
-   **Expiry date:** Contract expiry date.
-   **Lot size:** Optional lot-size field.
-   **Side:** BUY or SELL.
-   **Entry and exit prices.**
-   **Quantity in units.**

For an `Other` instrument, enter the instrument name in the custom-name
field.

### 5. Charges breakdown

The trade form provides fields for:

-   Brokerage
-   STT
-   Exchange charges
-   GST
-   Stamp duty
-   SEBI charges
-   Other charges

The form totals these entered values and sends the total as the trade's
`charges` value. The backend uses the total charges when calculating
journal P&L.

**Important:** Charges are entered by the user. They are not currently
calculated from exchange rates or automatically fetched from a broker
contract note. Verify the values against your actual contract note.

### 6. Dashboard

The dashboard provides a quick view of recorded performance, including:

-   Net P&L
-   Win rate
-   Profit factor
-   Total trades
-   Open positions
-   Equity curve
-   Average winner and loser
-   Expectancy per trade
-   Recent trades

### 7. Analytics

The Analytics page brings several journal metrics together:

-   Net P&L
-   Win rate
-   Profit factor
-   Expectancy per trade
-   Average winning trade
-   Average losing trade
-   Closed and open trade counts
-   Equity curve
-   P&L grouped by instrument
-   Winning, losing, and breakeven trade counts
-   Total recorded charges
-   Mistake frequency
-   P&L grouped by setup

Analytics are calculated from the trade records stored in the database.
Their accuracy depends on complete and correctly entered trade data.

### 8. Mistake Tracker

The Mistake Tracker counts mistake tags across saved trades. It can help
highlight repeated patterns, but the counts do not independently prove
why a trade lost money.

### 9. CSV import

The Trade Log includes a basic CSV import facility. Broker CSV formats
vary, so imported records should be checked carefully. The current
parser is intentionally simple and may not correctly map every broker
export, partial fill, or multi-leg execution.

### 10. AI Coach / Smart Review

The application includes a review endpoint with rule-based screening. An
optional OpenAI API key can enable an AI-generated review. Reviews are
intended to help examine journal notes and recorded trade details, not
to generate trading signals.

See [AI Review Status](#ai-review-status) for limitations.

------------------------------------------------------------------------

## Technology Stack

  Layer                 Technology
  --------------------- -----------------------
  Frontend              React
  Build tool            Vite
  Styling               CSS
  Charts                Recharts
  Icons                 Lucide React
  Backend               Node.js
  API framework         Express
  Database              MongoDB
  ODM                   Mongoose
  Authentication        JSON Web Tokens (JWT)
  Password hashing      bcryptjs
  Security middleware   Helmet
  Optional AI review    OpenAI API

------------------------------------------------------------------------

## Project Structure

``` text
yodha-fullstack/
├── client/
│   ├── src/
│   │   ├── main.jsx
│   │   └── style.css
│   ├── index.html
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   └── index.js
│   ├── .env.example
│   └── package.json
├── package.json
├── render.yaml
├── .gitignore
└── README.md
```

-   `client/` contains the React frontend.
-   `server/` contains the Express API and Mongoose models.
-   `.env.example` files document the environment variables required by
    each application.
-   `render.yaml` is a deployment configuration starting point.

------------------------------------------------------------------------

## Prerequisites

Install the following before running the project:

1.  **Node.js** (use a current supported LTS release; Node.js 20 or
    newer is recommended).
2.  **npm** (included with Node.js).
3.  **MongoDB**, either:
    -   Local MongoDB Community Server, or
    -   MongoDB Atlas cloud database.
4.  **Visual Studio Code** or another code editor.
5.  A modern browser such as Chrome, Edge, or Firefox.

Check Node.js and npm:

``` bash
node -v
npm -v
```

------------------------------------------------------------------------

## Installation and Local Setup

### 1. Download and extract

Download the project ZIP and extract it. Open the extracted
`yodha-fullstack` directory in VS Code.

### 2. Configure the backend

Open a VS Code terminal at the project root:

``` bash
cd server
npm install
```

Create a `.env` file inside the `server` directory by copying the
example file.

**Windows PowerShell:**

``` powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

``` bash
cp .env.example .env
```

Open `server/.env` and set the values described in [Environment
Variables](#environment-variables).

### 3. Configure the frontend

Open a second terminal at the project root:

``` bash
cd client
npm install
```

Create the frontend environment file.

**Windows PowerShell:**

``` powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

``` bash
cp .env.example .env
```

Set the frontend API URL:

``` env
VITE_API_URL=http://localhost:4000
```

### 4. Start MongoDB

If using local MongoDB, make sure the MongoDB service is running.

If using Atlas, confirm that: - Your database user exists. - Your IP
address is permitted in the Atlas network access settings. - Your
connection string includes the database name. - Special characters in
the database password are URL-encoded.

------------------------------------------------------------------------

## Environment Variables

### Backend: `server/.env`

Example for local MongoDB:

``` env
MONGODB_URI=mongodb://127.0.0.1:27017/yodha
JWT_SECRET=replace-with-a-long-random-secret-at-least-32-characters
CLIENT_ORIGIN=http://localhost:5173
PORT=4000

# Optional AI review
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini

# Optional Groww integration
GROWW_ACCESS_TOKEN=
GROWW_SEGMENT=FNO
```

Example for MongoDB Atlas:

``` env
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@YOUR_CLUSTER.mongodb.net/yodha
```

Replace the placeholders with your own values. Do not commit `.env`
files to GitHub.

### Frontend: `client/.env`

``` env
VITE_API_URL=http://localhost:4000
```

Frontend environment variables prefixed with `VITE_` are exposed to the
browser bundle. Never put database passwords, JWT secrets, broker
tokens, or private AI keys in the frontend environment file.

------------------------------------------------------------------------

## Run the Application

Run the backend and frontend in separate terminals.

### Terminal 1 --- Backend

``` bash
cd server
npm run dev
```

The API should start at:

``` text
http://localhost:4000
```

### Terminal 2 --- Frontend

``` bash
cd client
npm run dev
```

Vite should display a local development URL, normally:

``` text
http://localhost:5173
```

Open that URL in your browser.

### Health check

Visit:

``` text
http://localhost:4000/api/health
```

A healthy response should indicate that the API is running and whether
the MongoDB connection is established.

### Stop the servers

Use `Ctrl + C` in each terminal.

------------------------------------------------------------------------

## MongoDB Setup

### Local MongoDB

The default local connection string is:

``` text
mongodb://127.0.0.1:27017/yodha
```

The database and collections are created by MongoDB/Mongoose as data is
written. You can inspect them using MongoDB Compass.

### MongoDB Atlas

1.  Create or open an Atlas cluster.
2.  Create a database user.
3.  Configure Network Access to allow your development or deployment
    environment.
4.  Copy the application connection string.
5.  Replace the username, password, cluster host, and database name.
6.  Put the completed URI in `server/.env` as `MONGODB_URI`.

Use a dedicated database user with only the permissions required by the
application. Avoid broad network access where possible.

------------------------------------------------------------------------

## API Overview

The backend exposes the following routes:

  Method   Endpoint               Purpose
  -------- ---------------------- ------------------------------------------
  GET      `/api/health`          API and database health
  POST     `/api/auth/register`   Register a user
  POST     `/api/auth/login`      Authenticate a user
  GET      `/api/me`              Get the authenticated user
  GET      `/api/trades`          List the user's trades
  POST     `/api/trades`          Create a trade
  PUT      `/api/trades/:id`      Update a trade
  DELETE   `/api/trades/:id`      Delete a trade
  GET      `/api/analytics`       Get analytics for the user
  POST     `/api/review`          Review a trade
  GET      `/api/groww/status`    Check Groww token configuration
  POST     `/api/groww/sync`      Trigger the current Groww import starter

Protected routes require a JWT in the request header:

``` http
Authorization: Bearer YOUR_JWT_TOKEN
```

------------------------------------------------------------------------

## Groww Integration Status

The project contains a **starter, read-only Groww order-history
import**. It is not a complete broker synchronisation engine.

Before enabling it: - Activate and configure the appropriate Groww API
access. - Store the access token only as a backend environment
variable. - Never put a Groww token, password, OTP, or API secret in
React code or GitHub. - Confirm the current Groww API documentation,
authentication requirements, scopes, rate limits, and token expiry
behaviour.

The current import starter imports completed orders as open journal
records. It does **not** fully reconstruct: - Entry and exit legs into a
single completed trade. - Partial fills and partial exits. - Multi-leg
option strategies. - All brokerage, taxes, and exchange charges. -
Reliable realised P&L for every execution scenario.

Do not treat imported records as reconciled broker statements. Compare
them with your broker order book and contract notes.

------------------------------------------------------------------------

## AI Review Status

The current review feature combines rule-based screening with an
optional AI request when `OPENAI_API_KEY` is configured on the backend.

Limitations: - It reviews only the data supplied to it. - It does not
automatically know the chart, market structure, volatility, news, or
full order history unless those data are separately provided. - It can
miss mistakes or flag issues incorrectly. - It is not a trading signal,
investment recommendation, or substitute for reviewing the actual chart
and execution.

Keep the OpenAI key on the server only. Monitor API usage and costs.

------------------------------------------------------------------------

## Deployment Notes

The repository includes a `render.yaml` deployment starting point. A
typical deployment uses:

-   A Node.js hosting service for the Express backend.
-   A static hosting service for the Vite frontend.
-   MongoDB Atlas for the production database.

Before deployment:

1.  Push the project to a private or public GitHub repository.
2.  Create a MongoDB Atlas database for production.
3.  Deploy the backend and configure its environment variables.
4.  Set `CLIENT_ORIGIN` to the deployed frontend origin.
5.  Set the frontend `VITE_API_URL` to the deployed backend URL.
6.  Build and deploy the frontend.
7.  Test registration, login, trade creation, analytics, and deletion.
8.  Confirm that database access is restricted and secrets are not
    present in the repository.

Build the frontend locally:

``` bash
cd client
npm run build
```

Start the backend in production mode:

``` bash
cd server
npm start
```

The exact hosting configuration may need adjustment for your chosen
provider. Test the deployed application before entering real trading
records.

------------------------------------------------------------------------

## Security Notes

-   Never commit `.env` files or credentials.
-   Use a strong, unique `JWT_SECRET` of at least 32 characters.
-   Use HTTPS in production.
-   Restrict MongoDB Atlas network access.
-   Use a dedicated database user with least-privilege access.
-   Keep Groww and OpenAI credentials on the backend.
-   Do not share broker passwords, OTPs, access tokens, or API secrets.
-   Back up your MongoDB database regularly.
-   Add rate limiting, production logging, and monitoring before public
    launch.

------------------------------------------------------------------------

## Troubleshooting

### `npm is not recognized`

Install Node.js, restart VS Code, and verify:

``` bash
node -v
npm -v
```

### MongoDB connection failed

-   Confirm the MongoDB service is running for local development.
-   Check `MONGODB_URI` for spelling errors.
-   Verify Atlas username, password, cluster host, and network access.
-   URL-encode special characters in the password.

### `Please sign in again`

Sign in again. The API uses JWT authentication and tokens expire.

### Frontend cannot reach the backend

-   Confirm the backend is running on port `4000`.
-   Confirm `VITE_API_URL` is `http://localhost:4000`.
-   Confirm `CLIENT_ORIGIN` includes the frontend origin.
-   Restart Vite after changing `.env`.

### Port already in use

Stop the process using the port or configure a different backend port
and update the frontend API URL accordingly.

------------------------------------------------------------------------

## Roadmap

Potential future improvements:

-   Complete Groww order and trade reconciliation.
-   Partial fill and partial exit matching.
-   Contract-note CSV import with broker-specific parsers.
-   Accurate charge reconciliation from contract notes.
-   Advanced options strategy and multi-leg trade journaling.
-   Calendar view and session-wise analytics.
-   Risk-per-trade and drawdown analytics.
-   Screenshot and chart attachment support.
-   Customisable playbooks and pre-trade checklists.
-   AI reviews using structured trade, chart, and market context.
-   Automated scheduled broker synchronisation.
-   Cloud backup and data export tools.
-   Automated tests and production monitoring.

------------------------------------------------------------------------

## Disclaimer

YODHA Trading Journal is a personal trade-recording and
performance-analysis project. It is not a broker, exchange, investment
adviser, or trading-signal service.

Trading in Futures & Options involves substantial risk and may result in
significant losses. Journal calculations depend on the accuracy and
completeness of entered data. Always verify prices, quantities, charges,
and realised P&L against official broker statements and contract notes.
Past performance does not guarantee future results.

------------------------------------------------------------------------

## Author

**YODHA Trading Journal**\
*Your Edge. Your Discipline. Your Growth.*

If you use or extend this project, document your changes and keep
credentials and personal trading data private.
