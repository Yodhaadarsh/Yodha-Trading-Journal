
import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { createRoot } from 'react-dom/client';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  Activity, LayoutDashboard, BookOpen, ChartNoAxesCombined, Brain,
  Settings, Plus, LogOut, RefreshCw, Upload, Trash2, Search, ShieldCheck, Info, ClipboardList
} from 'lucide-react';
import './style.css';

// API endpoint selection:
// - Local Vite development uses the local Express server by default.
// - The deployed website uses the Render API by default.
// - VITE_API_URL can explicitly override either endpoint when needed.
const API = (import.meta.env.VITE_API_URL || (
  import.meta.env.DEV
    ? 'http://localhost:4000'
    : 'https://yodha-trading-api.onrender.com'
)).replace(/\/$/, '');

// Keep this path identical to the Express backend routes in server/src/index.js.
const TRADE_PLANS_API = '/api/trade-plans';

const mistakes = [
  'Clean', 'FOMO / Chasing', 'Late Entry', 'Early Entry',
  'No Setup / Impulsive Entry', 'Wrong Entry Trigger',
  'Ignoring Confirmation', 'Revenge Trading', 'Overtrading',
  'Undertrading / Hesitation', 'Oversizing', 'Undersizing',
  'Excessive Leverage', 'Risk Limit Breach', 'No Stop Loss',
  'Stop Loss Too Tight', 'Stop Loss Too Wide', 'Moved Stop Loss',
  'Removed Stop Loss', 'Ignored Stop Loss', 'Premature Exit',
  'Late Exit', 'Target Too Close', 'Target Too Far',
  'Ignored Target', 'Booked Partial Too Early', 'Held Loser Too Long',
  'Cut Winner Too Early', 'Added to Losing Position',
  'Unplanned Averaging', 'Wrong Position Side', 'Wrong Strike Selection',
  'Wrong Expiry Selection', 'Low Liquidity / Wide Spread',
  'Chasing Breakout', 'Trading Against Trend',
  'Ignoring Market Structure', 'Ignoring Support / Resistance',
  'Ignoring Volume', 'Ignoring Volatility / IV', 'News / Event Gamble',
  'Trading During No-Trade Zone', 'Trading Outside Plan',
  'Strategy Not Backtested', 'Changing Strategy Mid-Trade',
  'Ignoring Correlation', 'Too Many Correlated Positions',
  'Emotional Trading', 'Fear-Based Exit',
  'Greed / Profit Target Extension', 'Boredom Trading',
  'Frustration Trading', 'Trading While Distracted',
  'Fatigue / Poor Focus', 'Failure to Journal', 'Other'
];

function App() {
  const [token, setToken] = useState(localStorage.token || '');
  const [user, setUser] = useState('');
  const [page, setPage] = useState('Dashboard');
  const [trades, setTrades] = useState([]);
  const [selectedTradeIds, setSelectedTradeIds] = useState([]);
  const [stats, setStats] = useState({});
  const [modal, setModal] = useState(false);
  const [review, setReview] = useState(null);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [authStage, setAuthStage] = useState('form');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState([]);
  const [planBusy, setPlanBusy] = useState(false);
  const [planForm, setPlanForm] = useState({
    tradeDate: new Date().toISOString().slice(0, 10),
    instrument: 'NIFTY',
    marketBias: 'Bullish',
    marketTrend: '',
    emaContext: '',
    vwapContext: '',
    support: '',
    resistance: '',
    indiaVix: '',
    impliedVolatility: '',
    pcr: '',
    callOiWall: '',
    putOiWall: '',
    oiSignal: '',
    strategy: 'Directional - Defined Risk',
    optionType: 'CE',
    strike: '',
    expiry: '',
    entry: '',
    stopLoss: '',
    target1: '',
    target2: '',
    quantity: '',
    maxRisk: '',
    riskReward: '',
    adjustmentPlan: '',
    exitPlan: '',
    psychology: 'Calm',
    notes: '',
    status: 'PLANNED',
    outcome: '',
    actualPnl: '',
    reviewNotes: ''
  });

  const [form, setForm] = useState({
    instrument: 'NIFTY',
    indexName: 'NIFTY',
    customInstrument: '',
    instrumentType: 'OPTIONS',
    optionType: 'CE',
    strikePrice: '',
    expiryDate: '',
    lotSize: '',
    side: 'BUY',
    entryPrice: '',
    exitPrice: '',
    quantity: '',
    charges: '',
    brokerage: '',
    stt: '',
    exchangeCharges: '',
    gst: '',
    stampDuty: '',
    sebiCharges: '',
    otherCharges: '',
    entryAt: new Date().toISOString().slice(0, 16),
    stopLoss: '',
    target: '',
    setup: '',
    mood: 'Focused',
    mistakes: ['Clean'],
    notes: ''
  });

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  async function api(path, opts = {}) {
    const r = await fetch(API + path, {
      ...opts,
      headers: { ...headers, ...opts.headers }
    });

    const d = await r.json().catch(() => ({}));

    if (!r.ok) throw Error(d.error || 'Request failed');

    return d;
  }

  async function load() {
    try {
      const [t, s, m] = await Promise.all([
        api('/api/trades'),
        api('/api/analytics'),
        api('/api/me')
      ]);

      setTrades(t);
      setStats(s);
      setUser(m.email);
    } catch (e) {
      setNotice(e.message);
      if (e.message.includes('sign')) logout();
    }
  }

  async function loadPlans() {
    try {
      const data = await api(TRADE_PLANS_API);
      setPlans(data);
    } catch (e) {
      setNotice(e.message || 'Could not load trade plans.');
    }
  }

  useEffect(() => {
    if (token && page === 'Trade Plan') loadPlans();
  }, [token, page]);

  useEffect(() => {
    if (token) load();
  }, [token]);

  const filtered = useMemo(
    () => trades.filter(t =>
      `${t.instrument} ${(t.mistakeTags || t.mistakes || [t.mistake])
        .filter(Boolean).join(' ')} ${t.setup || ''}`
        .toLowerCase()
        .includes(query.toLowerCase())
    ),
    [trades, query]
  );

  function logout() {
    localStorage.removeItem('token');
    setToken('');
    setTrades([]);
    setUser('');
    setPage('Dashboard');
  }

  // ================= AUTHENTICATION =================

  async function submitAuth(e) {
    e.preventDefault();
    setBusy(true);
    setNotice('');

    const email = e.target.email.value.trim().toLowerCase();
    const password = e.target.password.value;

    try {
      const response = await fetch(API + `/api/auth/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!response.ok) {
        throw Error(data.error || 'Request failed');
      }

      if (authMode === 'register' && data.verificationRequired) {
        setPendingEmail(data.email);
        setAuthStage('otp');
        setOtp('');
        setNotice('OTP sent to your email. Please verify your account.');
        return;
      }

      if (data.token) {
        localStorage.token = data.token;
        setToken(data.token);
      }

    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSuccess(credentialResponse) {
    const credential = credentialResponse?.credential;

    if (!credential) {
      setNotice('Google sign-in did not return a credential. Please try again.');
      return;
    }

    setBusy(true);
    setNotice('');

    try {
      const response = await fetch(API + '/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential })
      });

      const data = await response.json();

      if (!response.ok) {
        throw Error(data.error || 'Google sign-in failed.');
      }

      localStorage.token = data.token;
      setToken(data.token);
      setAuthStage('form');
      setNotice('Signed in with Google successfully.');
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmailOtp(e) {
    e.preventDefault();

    if (otp.length !== 6) {
      setNotice('Please enter the complete 6-digit OTP.');
      return;
    }

    setBusy(true);
    setNotice('');

    try {
      const response = await fetch(API + '/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingEmail,
          otp
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw Error(data.error || 'Verification failed');
      }

      localStorage.token = data.token;
      setToken(data.token);
      setAuthStage('form');
      setOtp('');
      setNotice('Email verified successfully!');

    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    setBusy(true);
    setNotice('');

    try {
      const response = await fetch(API + '/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingEmail })
      });

      const data = await response.json();

      if (!response.ok) {
        throw Error(data.error || 'Could not resend OTP');
      }

      setNotice(data.message || 'A new OTP has been sent.');

    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  // ================= TRADES =================

  async function saveTrade(e) {
    e.preventDefault();

    try {
      await api('/api/trades', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          instrument: form.instrument === 'OTHER'
            ? form.customInstrument
            : form.instrument
        })
      });

      setModal(false);

      setForm({
        ...form,
        entryPrice: '',
        exitPrice: '',
        quantity: '',
        notes: ''
      });

      await load();
      setNotice('Trade saved');

    } catch (e) {
      setNotice(e.message);
    }
  }

  async function del(id) {
    if (!confirm('Delete this trade?')) return;

    try {
      await api('/api/trades/' + id, {
        method: 'DELETE'
      });

      load();

    } catch (e) {
      setNotice(e.message);
    }
  }

  function toggleTradeSelection(id, checked) {
    setSelectedTradeIds(current => checked
      ? [...new Set([...current, String(id)])]
      : current.filter(x => x !== String(id))
    );
  }

  function toggleAllVisibleTrades(checked) {
    const visibleIds = filtered.map(t => String(t.id));
    setSelectedTradeIds(current => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter(id => !visibleIds.includes(id))
    );
  }

  async function deleteSelectedTrades() {
    const ids = selectedTradeIds.filter(id => trades.some(t => String(t.id) === id));
    if (!ids.length) return;
    if (!confirm(`Delete ${ids.length} selected trade${ids.length === 1 ? '' : 's'}? This cannot be undone.`)) return;

    try {
      setBusy(true);
      const results = await Promise.allSettled(ids.map(id =>
        api('/api/trades/' + encodeURIComponent(id), { method: 'DELETE' })
      ));
      const failed = results.filter(r => r.status === 'rejected');
      const deleted = results.length - failed.length;
      setSelectedTradeIds([]);
      await load();
      setNotice(failed.length
        ? `${deleted} trade(s) deleted; ${failed.length} could not be deleted.`
        : `${deleted} trade(s) deleted successfully.`
      );
    } catch (e) {
      setNotice(e.message || 'Could not delete selected trades.');
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(e) {
    e.preventDefault();
    setPlanBusy(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(planForm).map(([key, value]) => [
          key,
          value === '' ? null : value
        ])
      );
      await api(TRADE_PLANS_API, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setPlanForm({
        ...planForm,
        tradeDate: new Date().toISOString().slice(0, 10),
        notes: '',
        reviewNotes: '',
        status: 'PLANNED',
        outcome: '',
        actualPnl: ''
      });
      await loadPlans();
      setNotice('Trade plan saved to your YODHA journal.');
    } catch (e) {
      setNotice(e.message || 'Could not save trade plan.');
    } finally {
      setPlanBusy(false);
    }
  }

  async function updatePlan(id, updates) {
    try {
      await api(TRADE_PLANS_API + '/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
      await loadPlans();
      setNotice('Trade plan updated.');
    } catch (e) {
      setNotice(e.message || 'Could not update trade plan.');
    }
  }

  async function deletePlan(id) {
    if (!confirm('Delete this trade plan?')) return;
    try {
      await api(TRADE_PLANS_API + '/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
      await loadPlans();
      setNotice('Trade plan deleted.');
    } catch (e) {
      setNotice(e.message || 'Could not delete trade plan.');
    }
  }

  async function runReview(t) {
    try {
      const d = await api('/api/review', {
        method: 'POST',
        body: JSON.stringify(t)
      });

      setReview({ trade: t, ...d });
      setPage('AI Coach');

    } catch (e) {
      setNotice(e.message);
    }
  }

  async function sync() {
    try {
      const d = await api('/api/groww/sync', {
        method: 'POST'
      });

      setNotice(
        `Groww sync: ${d.imported} new orders imported (${d.fetched} checked).`
      );

      load();

    } catch (e) {
      setNotice(e.message);
    }
  }

  async function importCSV(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(extension)) {
      setNotice('Please upload an Excel (.xlsx/.xls) or CSV (.csv) file.');
      e.target.value = '';
      return;
    }

    const parseCSVLine = (line) => {
      const cells = [];
      let value = '';
      let quoted = false;

      for (let i = 0; i < line.length; i++) {
        const ch = line[i];

        if (ch === '"') {
          if (quoted && line[i + 1] === '"') {
            value += '"';
            i++;
          } else {
            quoted = !quoted;
          }
        } else if (ch === ',' && !quoted) {
          cells.push(value.trim());
          value = '';
        } else {
          value += ch;
        }
      }

      cells.push(value.trim());
      return cells;
    };

    const normalise = (value) =>
      String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

    const number = (value) => {
      const parsed = Number(String(value ?? '').replace(/[,₹\s]/g, ''));
      return Number.isFinite(parsed) ? parsed : null;
    };

    try {
      let text;
      if (extension === 'csv') {
        text = (await file.text()).replace(/^\uFEFF/, '');
      } else {
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
        // Groww F&O workbooks commonly have a first "Trade Level" summary
        // sheet and a second "Contract Level" sheet containing the actual
        // realised contract rows. Prefer the sheet with the recognised
        // contract headers instead of blindly importing the first sheet.
        const sheetTexts = workbook.SheetNames
          .filter(name => workbook.Sheets[name])
          .map(name => ({
            name,
            text: XLSX.utils.sheet_to_csv(workbook.Sheets[name], { blankrows: false })
          }))
          .filter(sheet => sheet.text.trim());

        if (!sheetTexts.length) {
          throw new Error('The Excel workbook has no readable data.');
        }

        const hasGrowwContractHeaders = (csvText) => {
          const rows = csvText.split(/\\r?\\n/);
          return rows.some(line => {
            const h = parseCSVLine(line).map(normalise);
            return h.includes('scripname') &&
              h.includes('quantity') &&
              h.includes('avgbuyprice') &&
              h.includes('avgsellprice');
          });
        };

        const selectedSheet = sheetTexts.find(sheet =>
          hasGrowwContractHeaders(sheet.text)
        ) || sheetTexts.find(sheet => {
          const rows = sheet.text.split(/\\r?\\n/);
          return rows.some(line => {
            const h = parseCSVLine(line).map(normalise);
            return h.some(x => ['instrument', 'symbol', 'tradingsymbol'].includes(x)) &&
              h.some(x => ['entryprice', 'entry', 'buyprice', 'price'].includes(x)) &&
              h.some(x => ['quantity', 'qty'].includes(x));
          });
        }) || sheetTexts[0];

        text = selectedSheet.text;
      }
      const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
      let imported = 0;
      let failed = 0;
      let format = 'standard';
      let section = 'Trade';

      // Groww "Realised trades (contract level)" reports contain separate
      // Futures/Options sections and do not include a trade date per contract.
      const growwRows = [];
      let headerIndexes = null;

      for (const line of lines) {
        const cells = parseCSVLine(line);
        const first = String(cells[0] || '').trim().toLowerCase();

        if (first === 'futures' || first === 'options') {
          section = first.charAt(0).toUpperCase() + first.slice(1);
          headerIndexes = null;
          continue;
        }

        const headers = cells.map(normalise);
        const scripIndex = headers.indexOf('scripname');
        const qtyIndex = headers.indexOf('quantity');
        const buyIndex = headers.indexOf('avgbuyprice');
        const sellIndex = headers.indexOf('avgsellprice');

        if (scripIndex !== -1 && qtyIndex !== -1 &&
            buyIndex !== -1 && sellIndex !== -1) {
          headerIndexes = {
            scripIndex,
            qtyIndex,
            buyIndex,
            sellIndex,
            pnlIndex: headers.indexOf('realizedpnl')
          };
          format = 'groww-contract';
          continue;
        }

        if (headerIndexes) {
          const h = headerIndexes;
          const instrument = cells[h.scripIndex]?.trim();
          const quantity = number(cells[h.qtyIndex]);
          const entryPrice = number(cells[h.buyIndex]);
          const exitPrice = number(cells[h.sellIndex]);
          const realisedPnl = h.pnlIndex >= 0 ? number(cells[h.pnlIndex]) : null;

          if (!instrument || /^total$/i.test(instrument) ||
              quantity === null || quantity <= 0 ||
              entryPrice === null || exitPrice === null ||
              entryPrice <= 0 || exitPrice <= 0) continue;

          growwRows.push({
            instrument,
            quantity,
            entryPrice,
            exitPrice,
            realisedPnl,
            section
          });
        }
      }

      if (format === 'groww-contract') {
        if (!growwRows.length) {
          setNotice('Groww report detected, but no valid contract rows were found. Please check the CSV contents.');
          return;
        }

        const periodMatch = file.name.match(/(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})/);
        const periodNote = periodMatch
          ? `Groww realised ${periodMatch[1]} to ${periodMatch[2]}`
          : 'Groww realised contract-level report';

        for (const row of growwRows) {
          try {
            await api('/api/trades', {
              method: 'POST',
              body: JSON.stringify({
                instrument: row.instrument,
                side: 'BUY',
                entryPrice: row.entryPrice,
                exitPrice: row.exitPrice,
                quantity: row.quantity,
                charges: 0,
                entryAt: new Date().toISOString(),
                notes: `${periodNote}; ${row.section}; contract-level import${row.realisedPnl !== null ? `; Groww reported P&L: ${row.realisedPnl}` : ''}`
              })
            });
            imported++;
          } catch {
            failed++;
          }
        }

        setNotice(
          `${imported} Groww ${growwRows[0]?.section || ''} contract rows imported from ${extension.toUpperCase()}` +
          `${failed ? `; ${failed} failed` : ''}. Note: this report has no individual execution dates or charges, so imported dates use today and charges are set to 0.`
        );
        await load();
        e.target.value = '';
        return;
      }

      // Standard trade CSV support.
      const headerLineIndex = lines.findIndex(line => {
        const h = parseCSVLine(line).map(normalise);
        return h.some(x => ['instrument', 'symbol', 'tradingsymbol'].includes(x)) &&
          h.some(x => ['entryprice', 'entry', 'buyprice', 'price'].includes(x)) &&
          h.some(x => ['quantity', 'qty'].includes(x));
      });

      if (headerLineIndex < 0) {
        setNotice('Could not recognise this file. Upload a trade-level Excel/CSV file or a Groww Realised trades (contract level) report.');
        return;
      }

      const headers = parseCSVLine(lines[headerLineIndex]).map(normalise);
      for (const line of lines.slice(headerLineIndex + 1)) {
        const cells = parseCSVLine(line);
        const row = Object.fromEntries(headers.map((key, i) => [key, cells[i] || '']));

        const instrument = row.instrument || row.symbol || row.tradingsymbol;
        const entry = number(row.entryprice || row.entry || row.buyprice || row.price);
        const quantity = number(row.quantity || row.qty);
        if (!instrument || entry === null || entry <= 0 || quantity === null || quantity <= 0) continue;

        try {
          await api('/api/trades', {
            method: 'POST',
            body: JSON.stringify({
              instrument,
              side: String(row.side || row.transactiontype || 'BUY').toUpperCase(),
              entryPrice: entry,
              exitPrice: number(row.exitprice || row.exit || row.sellprice),
              quantity,
              charges: number(row.charges) || 0,
              entryAt: row.date || new Date().toISOString(),
              notes: 'Imported CSV'
            })
          });
          imported++;
        } catch {
          failed++;
        }
      }

      setNotice(`${imported} rows imported from ${extension.toUpperCase()}${failed ? `; ${failed} failed` : ''}. Please verify mapped fields.`);
      await load();
      e.target.value = '';
    } catch (error) {
      setNotice(`Could not read Excel/CSV file: ${error.message || 'Unknown error'}`);
    }
  }

  // ================= LOGIN / REGISTER / OTP SCREEN =================

  if (!token) {
    return (
      <div className="auth">
        <div className="authbox">
          <img className="brandmark auth-logo" src="/yodha-logo.webp" alt="YODHA Trading Journal logo" />

          <p className="eyebrow">YOUR EDGE. YOUR DISCIPLINE.</p>

          <h1 className="auth-brand-title">
            <span className="auth-brand-name">YODHA</span>
            <span className="auth-brand-subtitle">TRADING JOURNAL</span>
          </h1>

          <p className="muted">
            A serious journal for NIFTY, BANKNIFTY & SENSEX traders.
          </p>

          {authStage === 'form' ? (
            <>
              <form onSubmit={submitAuth}>
                <input
                  name="email"
                  type="email"
                  placeholder="Email address"
                  required
                />

                <input
                  name="password"
                  type="password"
                  placeholder="Password (8+ characters)"
                  minLength="8"
                  required
                />

                <button className="primary full" disabled={busy}>
                  {busy
                    ? 'Please wait...'
                    : authMode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                </button>
              </form>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0', color: '#8190a5', fontSize: 12 }}>
                <span style={{ flex: 1, height: 1, background: '#28364b' }} />
                OR CONTINUE WITH
                <span style={{ flex: 1, height: 1, background: '#28364b' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setNotice('Google sign-in was cancelled or could not be completed.')}
                  useOneTap={false}
                  theme="outline"
                  size="large"
                  text="continue_with"
                  shape="rectangular"
                  width="280"
                />
              </div>

              <button
                className="link"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setNotice('');
                }}
              >
                {authMode === 'login'
                  ? 'Create a new account'
                  : 'Already registered? Sign in'}
              </button>
            </>
          ) : (
            <>
              <h3>Verify your email</h3>

              <p className="muted">
                Enter the six-digit OTP sent to {pendingEmail}.
              </p>

              <form onSubmit={verifyEmailOtp}>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Enter 6-digit OTP"
                  value={otp}
                  onChange={e =>
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  minLength="6"
                  maxLength="6"
                  required
                />

                <button
                  className="primary full"
                  disabled={busy || otp.length !== 6}
                >
                  {busy ? 'Verifying...' : 'Verify Email'}
                </button>
              </form>

              <button
                className="link"
                onClick={resendOtp}
                disabled={busy}
              >
                Resend OTP
              </button>

              <button
                className="link"
                onClick={() => {
                  setAuthStage('form');
                  setAuthMode('login');
                  setOtp('');
                  setNotice('');
                }}
              >
                Back to sign in
              </button>
            </>
          )}

          {notice && <p className="error">{notice}</p>}
        </div>

        <section className="about-public">
          <div className="about-public-inner">
            <div className="about-public-heading">
              <p className="eyebrow">DISCOVER THE YODHA WORKSPACE</p>
              <h2>Everything you need to <span>review your trading.</span></h2>
              <p className="about-lead">YODHA is a personal trading journal and performance-review workspace for traders who want to understand not only how much they made or lost, but also how they traded. Built with Indian market participants in mind, including NIFTY, BANKNIFTY and SENSEX traders.</p>
            </div>
            <div className="about-public-feature-grid">
              <article><span>01</span><h3>Performance Dashboard</h3><p>Get an at-a-glance view of net P&amp;L, win rate, profit factor, total trades, open positions, equity curve and key trading averages.</p></article>
              <article><span>02</span><h3>Trade Journal</h3><p>Add, search and review trades. Record instrument, direction, entry and exit prices, quantity, dates, charges, stop-loss, target, setup, mood and notes.</p></article>
              <article><span>03</span><h3>Trading Analytics</h3><p>Study realised P&amp;L, performance trends, equity curves, expectancy, profit factor and patterns in your trading history.</p></article>
              <article><span>04</span><h3>Mistake Tracker</h3><p>Identify recurring behaviours such as FOMO, revenge trading, overtrading, poor exits and risk-limit breaches. Track what needs to improve.</p></article>
              <article><span>05</span><h3>CSV Import</h3><p>Import supported CSV trade records to reduce manual entry. Review mapped fields and verify imported values before relying on them.</p></article>
              <article><span>06</span><h3>Futures &amp; Options Records</h3><p>Record option type, strike, expiry, lot size, index, side and trading costs alongside your trade details and notes.</p></article>
              <article><span>07</span><h3>Secure Account Access</h3><p>Register with email and password and verify your email. Google sign-in is available when the service is correctly configured.</p></article>
              <article><span>08</span><h3>AI Trading Coach <em className="about-coming-soon">COMING SOON</em></h3><p>AI-powered trade reviews, behavioural insights and personalised improvement suggestions are planned for a future update.</p></article>
              <article><span>09</span><h3>Groww Integration <em className="about-coming-soon">COMING SOON</em></h3><p>Groww order-history integration is planned for a future update, subject to broker API access and integration testing.</p></article>
            </div>
            <div className="about-public-how">
              <div><p className="eyebrow">THE YODHA PROCESS</p><h3>Record. Review. Improve.</h3><p>Build a repeatable process using your own trading data.</p></div>
              <ol><li><b>Record every trade</b><span>Capture your plan, risk, execution and outcome.</span></li><li><b>Review the evidence</b><span>Use your journal, analytics and mistake history to identify patterns.</span></li><li><b>Improve your process</b><span>Turn each review into a practical lesson for your next session.</span></li></ol>
            </div>
            <p className="about-public-disclaimer"><b>Risk disclaimer:</b> YODHA is a record-keeping, analytics and educational review tool. It is not a broker, does not place trades, does not guarantee profits and does not provide personalised investment advice or guaranteed buy/sell calls. Markets involve risk. Users are responsible for their own trading decisions, and imported broker data should be manually checked.</p>
          </div>
        </section>
      </div>
    );
  }

  // ================= MAIN APPLICATION =================

  const nav = [
    ['Dashboard', LayoutDashboard],
    ['Trade Log', BookOpen],
    ['Trade Plan', ClipboardList],
    ['Analytics', ChartNoAxesCombined],
    ['Mistake Tracker', Brain],
    ['AI Coach', Activity],
    ['Settings', Settings],
    ['About YODHA', Info]
  ];

  const money = n =>
    `₹${Number(n || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2
    })}`;

  return (
    <div className="app">
      <aside>
        <div className="logo">
          <img className="brandmark small sidebar-logo" src="/yodha-logo.webp" alt="YODHA Trading Journal logo" />
          <div>
            <b>YODHA</b>
            <small>TRADING JOURNAL</small>
          </div>
        </div>

        <div className="navlabel">WORKSPACE</div>

        {nav.map(([n, I]) => (
          <button
            key={n}
            className={`nav ${page === n ? 'active' : ''}`}
            onClick={() => setPage(n)}
          >
            <I size={18} />
            {n}
          </button>
        ))}

        <div className="sidebottom">
          <div className="secure">
            <ShieldCheck size={17} />
            <span>
              Private workspace
              <br />
              <small>Encrypted transport</small>
            </span>
          </div>

          <button className="nav" onClick={logout}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <main>
        <header>
          <div>
            <p className="eyebrow">TRADING PERFORMANCE SYSTEM</p>
            <h2>{page}</h2>
          </div>

          <div className="headright">
            <span className="live">
              <i /> JOURNAL ACTIVE
            </span>
            <span className="userpill">{user}</span>
          </div>
        </header>

        {notice && (
          <div className="notice" onClick={() => setNotice('')}>
            {notice} <b>×</b>
          </div>
        )}

        {/* ================= DASHBOARD ================= */}

        {page === 'Dashboard' && (
          <>
            <div className="welcome">
              <div>
                <p className="eyebrow">THE MARKET REWARDS DISCIPLINE</p>
                <h1>
                  Trade with a plan.
                  <br />
                  <em>Review like a pro.</em>
                </h1>
                <p>Every trade is data. Every review is progress.</p>
              </div>

              <button className="primary" onClick={() => setModal(true)}>
                <Plus size={18} /> Log a trade
              </button>
            </div>

            <div className="stats">
              {[
                ['Net P&L', money(stats.net), 'Since journal start'],
                ['Win rate', `${(stats.winRate || 0).toFixed(1)}%`, `${stats.closed || 0} closed trades`],
                ['Profit factor', stats.profitFactor == null ? '∞' : Number(stats.profitFactor || 0).toFixed(2), 'Gross profit / loss'],
                ['Total trades', stats.total || 0, `${stats.open || 0} open positions`]
              ].map(([a, b, c]) => (
                <div className="stat" key={a}>
                  <span>{a}</span>
                  <strong>{b}</strong>
                  <small>{c}</small>
                </div>
              ))}
            </div>

            <div className="grid2">
              <section className="panel">
                <div className="panelhead">
                  <div>
                    <h3>Equity curve</h3>
                    <p>Realised P&L by closed trade</p>
                  </div>
                </div>

                <div className="chart">
                  {stats.series?.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={stats.series.reduce((a, x) => {
                          const prev = a.length
                            ? a[a.length - 1].equity
                            : 0;

                          a.push({ ...x, equity: prev + x.pnl });
                          return a;
                        }, [])}
                      >
                        <defs>
                          <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#a3e635" stopOpacity={0.3} />
                            <stop offset="100%" stopColor="#a3e635" stopOpacity={0} />
                          </linearGradient>
                        </defs>

                        <XAxis dataKey="date" hide />
                        <YAxis stroke="#68768d" />
                        <Tooltip
                          contentStyle={{
                            background: '#111c2d',
                            border: '1px solid #28364b',
                            borderRadius: 10
                          }}
                        />
                        <Area dataKey="equity" stroke="#a3e635" fill="url(#g)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="empty">
                      Your equity curve will appear after closing trades.
                    </div>
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panelhead">
                  <div>
                    <h3>Trading snapshot</h3>
                    <p>Key performance indicators</p>
                  </div>
                </div>

                <div className="snapshot">
                  {[
                    ['Average winner', money(stats.avgWin)],
                    ['Average loser', money(stats.avgLoss)],
                    ['Expectancy / trade', money(stats.expectancy)],
                    ['Open positions', stats.open || 0]
                  ].map(([a, b]) => (
                    <div key={a}>
                      <span>{a}</span>
                      <b>{b}</b>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="panel">
              <div className="panelhead">
                <div>
                  <h3>Recent trades</h3>
                  <p>Your latest activity</p>
                </div>

                <button className="ghost" onClick={() => setPage('Trade Log')}>
                  View all →
                </button>
              </div>

              <TradeTable
                trades={trades.slice(0, 5)}
                money={money}
                del={del}
                review={runReview}
              />
            </section>
          </>
        )}

        {/* ================= TRADE LOG ================= */}

        {page === 'Trade Log' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h3>Trade history</h3>
                <p>Manage, import and review your executions</p>
              </div>

              <div className="actions">
                <label className="ghost upload">
                  <Upload size={16} /> Import Excel / CSV
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                    onChange={importCSV}
                  />
                </label>

                <button className="primary" onClick={() => setModal(true)}>
                  <Plus size={17} /> Add trade
                </button>
              </div>
            </div>

            <div className="search">
              <Search size={16} />
              <input
                placeholder="Search instrument, setup or mistake..."
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>

            {filtered.length > 0 && (
              <div className="actions" style={{ justifyContent: 'space-between', margin: '14px 0' }}>
                <label className="muted" style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every(t => selectedTradeIds.includes(String(t.id)))}
                    onChange={e => toggleAllVisibleTrades(e.target.checked)}
                  />
                  Select all visible ({filtered.length})
                </label>
                <button
                  className="danger"
                  disabled={!selectedTradeIds.length || busy}
                  onClick={deleteSelectedTrades}
                  style={{ opacity: selectedTradeIds.length && !busy ? 1 : 0.5, cursor: selectedTradeIds.length && !busy ? 'pointer' : 'not-allowed' }}
                >
                  <Trash2 size={16} /> Delete selected ({selectedTradeIds.length})
                </button>
              </div>
            )}

            <TradeTable
              trades={filtered}
              money={money}
              del={del}
              review={runReview}
              selectedIds={selectedTradeIds}
              onSelect={toggleTradeSelection}
            />
          </section>
        )}

        {/* ================= ANALYTICS ================= */}

        {page === 'Analytics' && (
          <>
            <div className="stats">
              {[
                ['Gross profit', money(stats.avgWin * (stats.winRate || 0) / 100 * stats.closed || 0)],
                ['Profit factor', stats.profitFactor == null ? '∞' : Number(stats.profitFactor || 0).toFixed(2)],
                ['Expectancy', money(stats.expectancy)],
                ['Closed trades', stats.closed || 0]
              ].map(([a, b]) => (
                <div className="stat" key={a}>
                  <span>{a}</span>
                  <strong>{b}</strong>
                </div>
              ))}
            </div>

            <section className="panel">
              <h3>Performance curve</h3>

              <div className="chart tall">
                {stats.series?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.series}>
                      <XAxis dataKey="date" hide />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="pnl" fill="#a3e635" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="empty">
                    Add closed trades to see analytics.
                  </div>
                )}
              </div>
            </section>

            <section className="panel">
              <h3>Most recorded mistakes</h3>

              {(stats.mistakes || []).length ? (
                (stats.mistakes || []).map(x => (
                  <div className="mistakebar" key={x.name}>
                    <span>{x.name}</span>
                    <div>
                      <i
                        style={{
                          width: `${Math.min(
                            100,
                            x.count / Math.max(...stats.mistakes.map(y => y.count)) * 100
                          )}%`
                        }}
                      />
                    </div>
                    <b>{x.count}</b>
                  </div>
                ))
              ) : (
                <p className="muted">
                  No mistakes tagged yet. Tag trades honestly to reveal patterns.
                </p>
              )}
            </section>
          </>
        )}

        {/* ================= MISTAKE TRACKER ================= */}

        {page === 'Mistake Tracker' && (
          <section className="panel">
            <h3>Complete mistake library</h3>

            <p className="muted">
              Tag every trade consistently. Counts are calculated from your journal entries.
            </p>

            <div className="mistakegrid">
              {mistakes.map(m => (
                <div className="mistakeitem" key={m}>
                  <span>{m}</span>
                  <b>
                    {trades.filter(t =>
                      (t.mistakeTags || t.mistakes || [t.mistake]).includes(m)
                    ).length}
                  </b>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================= TRADE PLAN & REVIEW ================= */}

        {page === 'Trade Plan' && (
          <>
            <section className="panel">
              <div className="panelhead">
                <div>
                  <h3>Trade Plan &amp; Review</h3>
                  <p>Plan the risk before entry. Review the process after exit.</p>
                </div>
                <span className="plan-count">{plans.length} saved plans</span>
              </div>
              <div className="callout">
                Record only market data you have personally verified. YODHA does not fetch live prices, option-chain data, OI, IV or India VIX here. Leave unknown fields blank; never treat estimates as live market facts.
              </div>
              <form className="plan-form" onSubmit={savePlan}>
                <div className="plan-section-title">01 · Market context</div>
                <div className="formgrid">
                  <label>Trade date<input type="date" required value={planForm.tradeDate} onChange={e => setPlanForm({...planForm, tradeDate:e.target.value})} /></label>
                  <label>Index / instrument<select value={planForm.instrument} onChange={e => setPlanForm({...planForm, instrument:e.target.value})}><option>NIFTY</option><option>BANKNIFTY</option><option>SENSEX</option><option>OTHER</option></select></label>
                  <label>Market bias<select value={planForm.marketBias} onChange={e => setPlanForm({...planForm, marketBias:e.target.value})}><option>Bullish</option><option>Bearish</option><option>Sideways</option><option>Unclear / No trade</option></select></label>
                  <label>Trend / structure<input value={planForm.marketTrend} placeholder="e.g. Higher highs, range-bound" onChange={e => setPlanForm({...planForm, marketTrend:e.target.value})} /></label>
                  <label>EMA context<input value={planForm.emaContext} placeholder="e.g. Above 20/50 EMA" onChange={e => setPlanForm({...planForm, emaContext:e.target.value})} /></label>
                  <label>VWAP context<input value={planForm.vwapContext} placeholder="Above / below / retest" onChange={e => setPlanForm({...planForm, vwapContext:e.target.value})} /></label>
                  <label>Support<input value={planForm.support} placeholder="Verified level" onChange={e => setPlanForm({...planForm, support:e.target.value})} /></label>
                  <label>Resistance<input value={planForm.resistance} placeholder="Verified level" onChange={e => setPlanForm({...planForm, resistance:e.target.value})} /></label>
                  <label>India VIX<input type="number" step="any" value={planForm.indiaVix} onChange={e => setPlanForm({...planForm, indiaVix:e.target.value})} /></label>
                  <label>Implied volatility (IV)<input value={planForm.impliedVolatility} placeholder="Value / source / timestamp" onChange={e => setPlanForm({...planForm, impliedVolatility:e.target.value})} /></label>
                  <label>PCR<input value={planForm.pcr} onChange={e => setPlanForm({...planForm, pcr:e.target.value})} /></label>
                  <label>Call OI wall<input value={planForm.callOiWall} onChange={e => setPlanForm({...planForm, callOiWall:e.target.value})} /></label>
                  <label>Put OI wall<input value={planForm.putOiWall} onChange={e => setPlanForm({...planForm, putOiWall:e.target.value})} /></label>
                  <label className="wide">OI / derivatives signal<input value={planForm.oiSignal} placeholder="Addition, unwinding, max pain context; note source/time" onChange={e => setPlanForm({...planForm, oiSignal:e.target.value})} /></label>
                </div>

                <div className="plan-section-title">02 · Strategy &amp; execution levels</div>
                <div className="formgrid">
                  <label>Strategy<select value={planForm.strategy} onChange={e => setPlanForm({...planForm, strategy:e.target.value})}><option>Directional - Defined Risk</option><option>Debit Spread</option><option>Credit Spread</option><option>Iron Condor</option><option>Iron Fly</option><option>Hedged Futures</option><option>Other</option><option>No Trade</option></select></label>
                  <label>Option type<select value={planForm.optionType} onChange={e => setPlanForm({...planForm, optionType:e.target.value})}><option>CE</option><option>PE</option><option>N/A</option></select></label>
                  <label>Strike / legs<input value={planForm.strike} placeholder="Strike or multi-leg details" onChange={e => setPlanForm({...planForm, strike:e.target.value})} /></label>
                  <label>Expiry<input type="date" value={planForm.expiry} onChange={e => setPlanForm({...planForm, expiry:e.target.value})} /></label>
                  <label>Planned entry<input type="number" step="any" value={planForm.entry} onChange={e => setPlanForm({...planForm, entry:e.target.value})} /></label>
                  <label>Stop loss<input type="number" step="any" value={planForm.stopLoss} onChange={e => setPlanForm({...planForm, stopLoss:e.target.value})} /></label>
                  <label>Target 1<input type="number" step="any" value={planForm.target1} onChange={e => setPlanForm({...planForm, target1:e.target.value})} /></label>
                  <label>Target 2<input type="number" step="any" value={planForm.target2} onChange={e => setPlanForm({...planForm, target2:e.target.value})} /></label>
                  <label>Quantity / lots<input type="number" min="0" step="any" value={planForm.quantity} onChange={e => setPlanForm({...planForm, quantity:e.target.value})} /></label>
                  <label>Maximum planned risk (₹)<input type="number" min="0" step="any" value={planForm.maxRisk} onChange={e => setPlanForm({...planForm, maxRisk:e.target.value})} /></label>
                  <label>Planned risk : reward<input value={planForm.riskReward} placeholder="e.g. 1:2" onChange={e => setPlanForm({...planForm, riskReward:e.target.value})} /></label>
                  <label className="wide">Adjustment plan<textarea rows="2" value={planForm.adjustmentPlan} placeholder="When and why will you adjust, hedge or reduce?" onChange={e => setPlanForm({...planForm, adjustmentPlan:e.target.value})} /></label>
                  <label className="wide">Exit plan<textarea rows="2" value={planForm.exitPlan} placeholder="Stop, targets, time-based exit and invalidation conditions" onChange={e => setPlanForm({...planForm, exitPlan:e.target.value})} /></label>
                </div>

                <div className="plan-section-title">03 · Discipline &amp; post-trade review</div>
                <div className="formgrid">
                  <label>Mindset<select value={planForm.psychology} onChange={e => setPlanForm({...planForm, psychology:e.target.value})}><option>Calm</option><option>Confident</option><option>Hesitant</option><option>FOMO</option><option>Frustrated</option><option>Revenge mode</option><option>Fatigued</option></select></label>
                  <label>Plan status<select value={planForm.status} onChange={e => setPlanForm({...planForm, status:e.target.value})}><option>PLANNED</option><option>TAKEN</option><option>SKIPPED</option><option>COMPLETED</option></select></label>
                  <label>Outcome<select value={planForm.outcome} onChange={e => setPlanForm({...planForm, outcome:e.target.value})}><option value="">Not reviewed</option><option>Win</option><option>Loss</option><option>Breakeven</option><option>No trade</option></select></label>
                  <label>Actual P&amp;L (₹)<input type="number" step="any" value={planForm.actualPnl} onChange={e => setPlanForm({...planForm, actualPnl:e.target.value})} /></label>
                  <label className="wide">Pre-trade thesis / notes<textarea rows="3" value={planForm.notes} placeholder="Why is this setup valid? What would invalidate it?" onChange={e => setPlanForm({...planForm, notes:e.target.value})} /></label>
                  <label className="wide">Post-trade review<textarea rows="3" value={planForm.reviewNotes} placeholder="Did you follow the plan? What worked, what did not, and what will change next time?" onChange={e => setPlanForm({...planForm, reviewNotes:e.target.value})} /></label>
                </div>
                <div className="plan-actions">
                  <button className="primary" disabled={planBusy}>{planBusy ? 'Saving plan…' : 'Save trade plan'}</button>
                  <button type="button" className="ghost" onClick={() => setPlanForm({...planForm, notes:'', reviewNotes:'', status:'PLANNED', outcome:'', actualPnl:''})}>Clear notes &amp; review</button>
                </div>
              </form>
            </section>

            <section className="panel">
              <div className="panelhead"><div><h3>Saved plans</h3><p>Your plans are private to your signed-in account.</p></div><button className="ghost" onClick={loadPlans}>Refresh</button></div>
              {plans.length ? (
                <div className="plan-list">
                  {plans.map(p => (
                    <article className="plan-card" key={p.id}>
                      <div className="plan-card-head">
                        <div><span className="eyebrow">{new Date(p.tradeDate || p.createdAt).toLocaleDateString('en-IN')}</span><h3>{p.instrument} · {p.marketBias}</h3><p>{p.strategy} · {p.optionType || 'N/A'} {p.strike || ''}</p></div>
                        <span className={`plan-status ${String(p.status || 'PLANNED').toLowerCase()}`}>{p.status || 'PLANNED'}</span>
                      </div>
                      <div className="plan-metrics">
                        <span>Entry <b>{p.entry ?? '—'}</b></span><span>SL <b>{p.stopLoss ?? '—'}</b></span><span>Target <b>{p.target1 ?? '—'}</b></span><span>Max risk <b>{p.maxRisk == null ? '—' : money(p.maxRisk)}</b></span><span>R:R <b>{p.riskReward || '—'}</b></span>
                      </div>
                      {p.notes && <p className="plan-notes">{p.notes}</p>}
                      {p.reviewNotes && <p className="plan-notes"><b>Review:</b> {p.reviewNotes}</p>}
                      <div className="plan-card-actions">
                        <label>Status <select value={p.status || 'PLANNED'} onChange={e => updatePlan(p.id, {status:e.target.value})}><option>PLANNED</option><option>TAKEN</option><option>SKIPPED</option><option>COMPLETED</option></select></label>
                        <button className="iconbtn danger" onClick={() => deletePlan(p.id)}><Trash2 size={16}/> Delete</button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <div className="empty plan-empty">No trade plans yet. Create your first plan above.</div>}
            </section>
          </>
        )}

        {/* ================= AI COACH ================= */}

        {page === 'AI Coach' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h3>YODHA Smart Review</h3>
                <p>Evidence-based trade review, not buy/sell signals.</p>
              </div>
            </div>

            <div className="callout">
              AI review is enabled when an OpenAI key is configured on your server.
              Otherwise, the app uses transparent rule-based screening.
              Select a trade below to review it.
            </div>

            <TradeTable
              trades={trades}
              money={money}
              del={del}
              review={runReview}
            />

            {review && (
              <div className="review">
                <h3>Review: {review.trade.instrument}</h3>
                <p>{review.notice}</p>

                {review.ruleFlags?.map(x => (
                  <div className="flag" key={x}>
                    Possible issue · {x}
                  </div>
                ))}

                {review.ai && (
                  <>
                    <h4>{review.ai.summary}</h4>
                    <p>{review.ai.improvement}</p>
                    <p>
                      <b>Questions to consider:</b>{' '}
                      {(review.ai.questions || []).join(' · ')}
                    </p>
                  </>
                )}

                {!review.ruleFlags?.length && !review.ai && (
                  <p>
                    No obvious issue detected from the limited journal fields.
                    This does not prove the trade was well executed.
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* ================= ABOUT YODHA ================= */}

        {page === 'About YODHA' && (
          <section className="about-page">
            <div className="about-hero panel">
              <img
                className="about-hero-logo"
                src="/yodha-logo.webp"
                alt="YODHA Trading Journal warrior emblem"
              />
              <p className="eyebrow">YOUR EDGE. YOUR DISCIPLINE.</p>
              <h1>YODHA <em>Trading Journal</em></h1>
              <p>Turn every trade into useful data. Build a process you can review, measure and improve.</p>
            </div>
            <div className="about-intro panel">
              <h3>What is YODHA?</h3>
              <p>YODHA is a personal trading journal and performance-review workspace for traders who want to understand not only how much they made or lost, but also how they traded. It brings trade records, performance analytics, mistake tracking and structured trade reviews together in one place.</p>
              <p>It is designed with Indian market participants in mind, including NIFTY, BANKNIFTY and SENSEX traders, and supports recording equity, futures and options trade details.</p>
            </div>
            <div className="about-feature-grid about-app-grid">
              <article><span>01</span><h3>Dashboard</h3><p>At-a-glance net P&amp;L, win rate, profit factor, total trades, open positions, equity curve and trading snapshot.</p></article>
              <article><span>02</span><h3>Trade Log</h3><p>Add, search, review and delete trade records. Capture instrument, direction, prices, quantity, dates, charges, stop-loss, target, setup, mood and notes.</p></article>
              <article><span>03</span><h3>Analytics</h3><p>Study realised P&amp;L, performance curves, expectancy, profit factor and most-recorded mistakes.</p></article>
              <article><span>04</span><h3>Mistake Tracker</h3><p>Use a detailed mistake library to identify repeated execution and behavioural issues, then monitor their frequency.</p></article>
              <article><span>05</span><h3>AI Trading Coach <em className="about-coming-soon">COMING SOON</em></h3><p>AI-powered trade reviews, behavioural insights and improvement suggestions are planned for a future update. This will be an analysis tool, not a signal service.</p></article>
              <article><span>06</span><h3>CSV Import</h3><p>Import supported CSV trade rows to reduce manual entry. Always verify mapped fields and imported values.</p></article>
              <article><span>07</span><h3>Groww Integration <em className="about-coming-soon">COMING SOON</em></h3><p>Groww order-history import is in development and planned for an upcoming update, subject to broker API access and integration testing.</p></article>
              <article><span>08</span><h3>Futures &amp; Options Fields</h3><p>Record option type, strike, expiry, lot size, index, side and trading costs alongside your trade notes.</p></article>
              <article><span>09</span><h3>Account &amp; Security</h3><p>Email/password registration with email verification, Google sign-in when configured, and authenticated access to personal journal data.</p></article>
            </div>
            <div className="about-roadmap"><b>What is coming next?</b><p>AI-powered trade insights and Groww integration are in development and will be introduced in upcoming updates after testing.</p></div>
            <div className="about-how panel"><p className="eyebrow">THE YODHA PROCESS</p><h3>Record. Review. Improve.</h3><ol><li><b>Record every trade</b><span>Capture the plan, risk, execution and outcome.</span></li><li><b>Review the evidence</b><span>Use your journal, analytics and mistake history to see what is happening.</span></li><li><b>Improve your process</b><span>Set a specific lesson for the next session and measure whether your behaviour changes.</span></li></ol></div>
            <div className="about-disclaimer"><b>Risk disclaimer:</b> YODHA is a record-keeping, analytics and educational review tool. It is not a broker, does not place trades, does not guarantee profits and does not provide personalised investment advice or guaranteed buy/sell calls. Markets involve risk, and users are responsible for their trading decisions. Imported broker data may require manual reconciliation.</div>
          </section>
        )}

        {/* ================= SETTINGS ================= */}

        {page === 'Settings' && (
          <>
            <section className="panel">
              <h3>Groww integration</h3>

              <p className="muted">
                Read-only order-history import. Your Groww token must be stored
                as a server environment variable, never in this browser.
              </p>

              <div className="callout">
                Configure GROWW_ACCESS_TOKEN in server environment after
                activating Groww API. This starter sync imports completed
                orders as open journal records. You must reconcile partial
                fills and exits before relying on realised P&L.
              </div>

              <button className="primary" onClick={sync}>
                <RefreshCw size={16} /> Sync Groww now
              </button>

              <p className="smallnote">
                Groww API token expires daily at 6:00 AM according to its
                documentation. Renew it securely on the server.
              </p>
            </section>

            <section className="panel">
              <h3>Security & configuration</h3>
              <p>• Passwords are hashed using bcrypt.</p>
              <p>• API routes require a signed session token.</p>
              <p>• Broker credentials and AI keys are server-side environment variables.</p>
              <p>• Database: MongoDB. Configure MONGODB_URI on the server before deployment.</p>
              <p>• AI review is optional; no AI key is required for basic journal use.</p>
              <p>• New accounts require email OTP verification.</p>
            </section>
          </>
        )}
      </main>

      {/* ================= ADD TRADE MODAL ================= */}

      {modal && (
        <div className="overlay">
          <form className="modal" onSubmit={saveTrade}>
            <div className="panelhead">
              <div>
                <h3>Record a trade</h3>
                <p>Capture the execution, not just the outcome.</p>
              </div>

              <button
                type="button"
                className="x"
                onClick={() => setModal(false)}
              >
                ×
              </button>
            </div>

            <div className="formgrid">
              <label>
                Underlying / Index
                <select
                  value={form.instrument}
                  onChange={e =>
                    setForm({
                      ...form,
                      instrument: e.target.value,
                      indexName: e.target.value
                    })
                  }
                >
                  <option>NIFTY</option>
                  <option>BANKNIFTY</option>
                  <option>SENSEX</option>
                  <option value="OTHER">Other (enter name)</option>
                </select>
              </label>

              {form.instrument === 'OTHER' && (
                <label>
                  Other instrument name
                  <input
                    required
                    placeholder="Enter index / stock name"
                    value={form.customInstrument}
                    onChange={e =>
                      setForm({ ...form, customInstrument: e.target.value })
                    }
                  />
                </label>
              )}

              <label>
                Contract type
                <select
                  value={form.instrumentType}
                  onChange={e =>
                    setForm({ ...form, instrumentType: e.target.value })
                  }
                >
                  <option value="OPTIONS">Options</option>
                  <option value="FUTURES">Futures</option>
                  <option value="EQUITY">Equity</option>
                </select>
              </label>

              {form.instrumentType === 'OPTIONS' && (
                <>
                  <label>
                    Option type
                    <select
                      value={form.optionType}
                      onChange={e =>
                        setForm({ ...form, optionType: e.target.value })
                      }
                    >
                      <option>CE</option>
                      <option>PE</option>
                    </select>
                  </label>

                  <label>
                    Strike price
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 25000"
                      value={form.strikePrice}
                      onChange={e =>
                        setForm({ ...form, strikePrice: e.target.value })
                      }
                    />
                  </label>
                </>
              )}

              <label>
                Expiry date
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={e =>
                    setForm({ ...form, expiryDate: e.target.value })
                  }
                />
              </label>

              <label>
                Side
                <select
                  value={form.side}
                  onChange={e => setForm({ ...form, side: e.target.value })}
                >
                  <option>BUY</option>
                  <option>SELL</option>
                </select>
              </label>

              <label>
                Entry price
                <input
                  type="number"
                  step="0.05"
                  required
                  value={form.entryPrice}
                  onChange={e =>
                    setForm({ ...form, entryPrice: e.target.value })
                  }
                />
              </label>

              <label>
                Exit price
                <input
                  type="number"
                  step="0.05"
                  value={form.exitPrice}
                  onChange={e =>
                    setForm({ ...form, exitPrice: e.target.value })
                  }
                />
              </label>

              <label>
                Quantity (units)
                <input
                  type="number"
                  min="1"
                  required
                  value={form.quantity}
                  onChange={e =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                />
              </label>

              <label>
                Lot size
                <input
                  type="number"
                  min="1"
                  placeholder="Optional"
                  value={form.lotSize}
                  onChange={e =>
                    setForm({ ...form, lotSize: e.target.value })
                  }
                />
              </label>

              <label>
                Entry time
                <input
                  type="datetime-local"
                  value={form.entryAt}
                  onChange={e =>
                    setForm({ ...form, entryAt: e.target.value })
                  }
                />
              </label>

              <label>
                Stop loss
                <input
                  type="number"
                  step="0.05"
                  value={form.stopLoss}
                  onChange={e =>
                    setForm({ ...form, stopLoss: e.target.value })
                  }
                />
              </label>

              <label>
                Target
                <input
                  type="number"
                  step="0.05"
                  value={form.target}
                  onChange={e =>
                    setForm({ ...form, target: e.target.value })
                  }
                />
              </label>

              <label>
                Setup
                <input
                  placeholder="Breakout, reversal..."
                  value={form.setup}
                  onChange={e =>
                    setForm({ ...form, setup: e.target.value })
                  }
                />
              </label>

              <label>
                Mood
                <select
                  value={form.mood}
                  onChange={e =>
                    setForm({ ...form, mood: e.target.value })
                  }
                >
                  {[
                    'Focused', 'Calm', 'Confident', 'Anxious',
                    'Fearful', 'Greedy', 'Frustrated', 'Tired',
                    'Distracted'
                  ].map(x => <option key={x}>{x}</option>)}
                </select>
              </label>

              {/* CHARGES */}

              <div className="wide chargebox">
                <h4>Charges breakdown (₹)</h4>

                <p className="muted">
                  Enter the charges from your broker contract note.
                  Total charges are calculated automatically.
                </p>

                <div className="formgrid">
                  {[
                    ['Brokerage', 'brokerage'],
                    ['STT', 'stt'],
                    ['Exchange charges', 'exchangeCharges'],
                    ['GST', 'gst'],
                    ['Stamp duty', 'stampDuty'],
                    ['SEBI charges', 'sebiCharges'],
                    ['Other charges', 'otherCharges']
                  ].map(([label, key]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form[key]}
                        onChange={e => {
                          const v = { ...form, [key]: e.target.value };

                          v.charges = [
                            'brokerage',
                            'stt',
                            'exchangeCharges',
                            'gst',
                            'stampDuty',
                            'sebiCharges',
                            'otherCharges'
                          ].reduce((n, k) => n + Number(v[k] || 0), 0).toFixed(2);

                          setForm(v);
                        }}
                      />
                    </label>
                  ))}
                </div>

                <strong>
                  Total charges: ₹{Number(form.charges || 0).toFixed(2)}
                </strong>
              </div>

              {/* MISTAKES */}

              <div className="wide">
                <label>
                  Trading mistakes
                  <small style={{ color: '#8190a5' }}>
                    Select all that apply — multiple mistakes can be tagged on one trade.
                  </small>
                </label>

                <div className="mistakegrid pickmistakes">
                  {mistakes.filter(x => x !== 'Clean').map(x => (
                    <label className="mistakecheck" key={x}>
                      <input
                        type="checkbox"
                        checked={(form.mistakes || []).includes(x)}
                        onChange={e =>
                          setForm({
                            ...form,
                            mistakes: e.target.checked
                              ? [
                                  ...(form.mistakes || []).filter(v => v !== 'Clean'),
                                  x
                                ]
                              : (form.mistakes || []).filter(v => v !== x)
                          })
                        }
                      />
                      <span>{x}</span>
                    </label>
                  ))}
                </div>

                <label className="cleancheck">
                  <input
                    type="checkbox"
                    checked={(form.mistakes || []).includes('Clean')}
                    onChange={e =>
                      setForm({
                        ...form,
                        mistakes: e.target.checked
                          ? ['Clean']
                          : (form.mistakes || []).filter(v => v !== 'Clean')
                      })
                    }
                  />
                  Clean trade (no mistakes)
                </label>
              </div>

              <label className="wide">
                Notes
                <textarea
                  rows="3"
                  value={form.notes}
                  onChange={e =>
                    setForm({ ...form, notes: e.target.value })
                  }
                  placeholder="Why did you enter? Did you follow your plan?"
                />
              </label>
            </div>

            <button className="primary full">Save trade</button>
          </form>
        </div>
      )}
    </div>
  );
}

// ================= TRADE TABLE =================

function TradeTable({ trades, money, del, review, selectedIds, onSelect }) {
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            {onSelect && <th aria-label="Select trade" />}
            <th>Instrument</th>
            <th>Side</th>
            <th>Entry</th>
            <th>Exit</th>
            <th>Qty</th>
            <th>P&L</th>
            <th>Mistake</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          {trades.map(t => (
            <tr key={t.id}>
              {onSelect && (
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Select ${t.instrument} trade`}
                    checked={(selectedIds || []).includes(String(t.id))}
                    onChange={e => onSelect(t.id, e.target.checked)}
                  />
                </td>
              )}
              <td>
                <b>
                  {t.instrument}{' '}
                  {t.instrumentType === 'OPTIONS' && t.strikePrice
                    ? `${t.strikePrice} ${t.optionType || ''}`
                    : ''}
                </b>

                <small>
                  {t.instrumentType || '—'} ·
                  {t.expiryDate
                    ? new Date(t.expiryDate).toLocaleDateString('en-IN') + ' · '
                    : ''}
                  {new Date(t.entryAt).toLocaleDateString('en-IN')} · {t.source}
                </small>
              </td>

              <td>
                <span className={`side ${t.side === 'BUY' ? 'buy' : 'sell'}`}>
                  {t.side}
                </span>
              </td>

              <td>{money(t.entryPrice)}</td>
              <td>{t.exitPrice ? money(t.exitPrice) : '—'}</td>
              <td>{t.quantity}</td>

              <td className={t.pnl >= 0 ? 'positive' : 'negative'}>
                {t.exitPrice ? money(t.pnl) : 'Open'}
              </td>

              <td>
                {(t.mistakeTags || t.mistakes || [t.mistake])
                  .filter(Boolean)
                  .filter(x => x !== 'Clean')
                  .join(', ') || 'Clean'}
              </td>

              <td>
                <button
                  className="iconbtn"
                  title="Review"
                  onClick={() => review(t)}
                >
                  <Brain size={16} />
                </button>

                <button
                  className="iconbtn danger"
                  title="Delete"
                  onClick={() => del(t.id)}
                >
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!trades.length && (
        <div className="empty">
          No trades yet. Add your first trade to get started.
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
    <App />
  </GoogleOAuthProvider>
);