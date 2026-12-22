import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import OpenAI from 'openai';
import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';

const app = express();
app.use(helmet());
const allowedOrigins = (
  process.env.CLIENT_ORIGIN || 'http://localhost:5173'
).split(',').map(x => x.trim());

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS'));
  }
}));
app.use(express.json({ limit: '2mb' }));

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  console.warn('WARNING: Set a strong JWT_SECRET (32+ characters) in server/.env');
}

// ================= USER MODEL =================

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: false,
    default: null
  },

  isEmailVerified: { type: Boolean, default: true },
  emailOtpHash: { type: String, default: null },
  emailOtpExpiresAt: { type: Date, default: null },
  emailOtpAttempts: { type: Number, default: 0 },
  emailOtpLastSentAt: { type: Date, default: null }
}, { timestamps: true });

// ================= TRADE MODEL =================

const tradeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  instrument: { type: String, required: true },
  indexName: String,
  symbol: String,

  instrumentType: {
    type: String,
    enum: ['OPTIONS', 'FUTURES', 'EQUITY'],
    default: 'OPTIONS'
  },

  optionType: {
    type: String,
    enum: ['CE', 'PE']
  },

  strikePrice: Number,
  expiryDate: Date,
  lotSize: Number,

  side: {
    type: String,
    enum: ['BUY', 'SELL'],
    required: true
  },

  status: { type: String, default: 'OPEN' },
  entryPrice: { type: Number, required: true },
  exitPrice: { type: Number, default: null },
  quantity: { type: Number, required: true },

  brokerage: { type: Number, default: 0 },
  stt: { type: Number, default: 0 },
  exchangeCharges: { type: Number, default: 0 },
  gst: { type: Number, default: 0 },
  stampDuty: { type: Number, default: 0 },
  sebiCharges: { type: Number, default: 0 },
  otherCharges: { type: Number, default: 0 },

  entryAt: { type: Date, default: Date.now },
  exitAt: Date,
  charges: { type: Number, default: 0 },

  stopLoss: Number,
  target: Number,
  setup: String,
  mood: String,
  mistake: String,
  mistakeTags: { type: [String], default: [] },
  notes: String,

  source: { type: String, default: 'MANUAL' },
  externalId: String

}, { timestamps: true, toJSON: { virtuals: true } });

tradeSchema.index({ userId: 1, entryAt: -1 });

tradeSchema.index(
  { userId: 1, externalId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      externalId: { $type: 'string' }
    }
  }
);

const User = mongoose.model('User', userSchema);
const Trade = mongoose.model('Trade', tradeSchema);

const tradePlanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tradeDate: { type: Date, default: Date.now },
  instrument: { type: String, required: true, maxlength: 40 },
  marketBias: { type: String, default: 'Unclear / No trade', maxlength: 40 },
  marketTrend: { type: String, default: '', maxlength: 500 },
  emaContext: { type: String, default: '', maxlength: 500 },
  vwapContext: { type: String, default: '', maxlength: 500 },
  support: { type: String, default: '', maxlength: 100 },
  resistance: { type: String, default: '', maxlength: 100 },
  indiaVix: Number,
  impliedVolatility: { type: String, default: '', maxlength: 200 },
  pcr: { type: String, default: '', maxlength: 100 },
  callOiWall: { type: String, default: '', maxlength: 100 },
  putOiWall: { type: String, default: '', maxlength: 100 },
  oiSignal: { type: String, default: '', maxlength: 1000 },
  strategy: { type: String, default: '', maxlength: 100 },
  optionType: { type: String, default: '', maxlength: 10 },
  strike: { type: String, default: '', maxlength: 200 },
  expiry: Date,
  entry: Number,
  stopLoss: Number,
  target1: Number,
  target2: Number,
  quantity: Number,
  maxRisk: Number,
  riskReward: { type: String, default: '', maxlength: 30 },
  adjustmentPlan: { type: String, default: '', maxlength: 2000 },
  exitPlan: { type: String, default: '', maxlength: 2000 },
  psychology: { type: String, default: 'Calm', maxlength: 50 },
  notes: { type: String, default: '', maxlength: 3000 },
  status: { type: String, enum: ['PLANNED', 'TAKEN', 'SKIPPED', 'COMPLETED'], default: 'PLANNED' },
  outcome: { type: String, default: '', maxlength: 30 },
  actualPnl: Number,
  reviewNotes: { type: String, default: '', maxlength: 3000 }
}, { timestamps: true });

tradePlanSchema.index({ userId: 1, tradeDate: -1 });
const TradePlan = mongoose.model('TradePlan', tradePlanSchema);


// Google ID tokens are verified on the server; never trust a client-supplied email.
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ================= EMAIL OTP CONFIGURATION =================

function hashOtp(otp) {
  return crypto
    .createHmac('sha256', secret)
    .update(otp)
    .digest('hex');
}

async function sendVerificationOtp(user) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    throw new Error('Resend email configuration is missing. Add RESEND_API_KEY and RESEND_FROM_EMAIL to the server environment.');
  }

  const now = Date.now();

  if (
    user.emailOtpLastSentAt &&
    now - user.emailOtpLastSentAt.getTime() < 60_000
  ) {
    throw new Error('Please wait 60 seconds before requesting another OTP.');
  }

  const otp = crypto.randomInt(100000, 1000000).toString();

  user.emailOtpHash = hashOtp(otp);
  user.emailOtpExpiresAt = new Date(now + 5 * 60_000);
  user.emailOtpAttempts = 0;
  user.emailOtpLastSentAt = new Date(now);

  await user.save();

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL,
        to: [user.email],
        subject: 'YODHA - Verify your email',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#222">
            <h2>Welcome to YODHA Trading Journal</h2>
            <p>Use this one-time password to verify your email address:</p>
            <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px 0">${otp}</div>
            <p>This code expires in 5 minutes. Do not share it with anyone.</p>
          </div>
        `,
        text: `Your YODHA verification OTP is ${otp}. It expires in 5 minutes. Do not share this code.`
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.message || result.error || `Resend API returned HTTP ${response.status}`);
    }

    console.log('Verification email accepted by Resend:', result.id || 'accepted');
  } catch (error) {
    user.emailOtpHash = null;
    user.emailOtpExpiresAt = null;
    await user.save();

    console.error('Resend email failed:', error.message);
    throw new Error('Unable to send verification email. Check Resend API key and verified sender domain.');
  }
}

// ================= COMMON HELPERS =================

const pnl = t =>
  ((t.side === 'BUY' ? 1 : -1) *
    ((t.exitPrice ?? t.entryPrice) - t.entryPrice) *
    t.quantity -
    (t.charges || 0));

const asTrade = t => {
  const o = t.toObject ? t.toObject() : t;
  return { ...o, id: String(o._id), pnl: pnl(o) };
};

function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '')
      .replace(/^Bearer\s+/i, '');

    req.user = jwt.verify(token, secret);
    next();
  } catch {
    return res.status(401).json({
      error: 'Please sign in again'
    });
  }
}

// ================= HEALTH =================

app.get('/api/health', (_, res) => {
  res.json({
    ok: true,
    service: 'YODHA API',
    database: mongoose.connection.readyState === 1
      ? 'connected'
      : 'disconnected'
  });
});

// ================= REGISTER =================

app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || password.length < 8) {
      return res.status(400).json({
        error: 'Email and password (8+ characters) required'
      });
    }

    let user = await User.findOne({ email });

    if (user?.isEmailVerified) {
      return res.status(409).json({
        error: 'Email already registered. Please sign in.'
      });
    }

    if (user) {
      const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
      );

      if (!passwordMatches) {
        return res.status(401).json({
          error: 'An unverified account exists. Use its original password.'
        });
      }
    } else {
      user = await User.create({
        email,
        passwordHash: await bcrypt.hash(password, 12),
        isEmailVerified: false
      });
    }

    await sendVerificationOtp(user);

    res.json({
      verificationRequired: true,
      email: user.email,
      message: 'Verification OTP sent to your email.'
    });

  } catch (e) {
    res.status(400).json({
      error: e.message || 'Account could not be created.'
    });
  }
});

// ================= VERIFY EMAIL =================

app.post('/api/auth/verify-email', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const otp = String(req.body.otp || '');

    const user = await User.findOne({ email });

    if (
      !user ||
      user.isEmailVerified ||
      !user.emailOtpHash ||
      !user.emailOtpExpiresAt
    ) {
      return res.status(400).json({
        error: 'Invalid verification request.'
      });
    }

    if (user.emailOtpExpiresAt < new Date()) {
      return res.status(400).json({
        error: 'OTP expired. Request a new one.'
      });
    }

    if (user.emailOtpAttempts >= 5) {
      return res.status(429).json({
        error: 'Too many attempts. Request a new OTP.'
      });
    }

    user.emailOtpAttempts += 1;

    const validFormat = /^[0-9]{6}$/.test(otp);

    const valid = validFormat &&
      crypto.timingSafeEqual(
        Buffer.from(hashOtp(otp), 'hex'),
        Buffer.from(user.emailOtpHash, 'hex')
      );

    if (!valid) {
      await user.save();

      return res.status(400).json({
        error: 'Incorrect OTP.'
      });
    }

    user.isEmailVerified = true;
    user.emailOtpHash = null;
    user.emailOtpExpiresAt = null;
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = null;

    await user.save();

    const token = jwt.sign(
      { id: String(user._id), email: user.email },
      secret,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { email: user.email }
    });

  } catch {
    res.status(400).json({
      error: 'Email verification failed.'
    });
  }
});

// ================= RESEND OTP =================

app.post('/api/auth/resend-otp', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();

    const user = await User.findOne({ email });

    if (!user || user.isEmailVerified) {
      return res.status(400).json({
        error: 'Unable to resend OTP.'
      });
    }

    await sendVerificationOtp(user);

    res.json({
      message: 'A new OTP has been sent.'
    });

  } catch (e) {
    res.status(400).json({
      error: e.message
    });
  }
});

// ================= GOOGLE SIGN-IN =================

app.post('/api/auth/google', async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(500).json({
        error: 'Google sign-in is not configured on the server.'
      });
    }

    const credential = String(req.body.credential || '');
    if (!credential) {
      return res.status(400).json({ error: 'Google credential is required.' });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });

    const payload = ticket.getPayload();
    const email = String(payload?.email || '').trim().toLowerCase();

    if (!email || payload?.email_verified !== true) {
      return res.status(401).json({
        error: 'Google did not provide a verified email address.'
      });
    }

    let user = await User.findOne({ email });

    // Never let Google sign-in bypass OTP for an existing unverified account.
    if (user && !user.isEmailVerified) {
      return res.status(403).json({
        error: 'This email has a pending verification. Please complete Gmail OTP verification first.'
      });
    }

    if (!user) {
      try {
        user = await User.create({
          email,
          isEmailVerified: true,
          passwordHash: null
        });
      } catch (createError) {
        // Handle a simultaneous registration for the same email.
        if (createError.code !== 11000) throw createError;
        user = await User.findOne({ email });
        if (!user || !user.isEmailVerified) {
          return res.status(403).json({
            error: 'Please complete email verification before signing in.'
          });
        }
      }
    }

    const token = jwt.sign(
      { id: String(user._id), email: user.email },
      secret,
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: { email: user.email }
    });
  } catch (error) {
    console.error('Google sign-in error:', error.message);
    return res.status(401).json({
      error: 'Google sign-in could not be verified. Please try again.'
    });
  }
});

// ================= LOGIN =================

app.post('/api/auth/login', async (req, res) => {
  try {
    const u = await User.findOne({
      email: String(req.body.email || '').trim().toLowerCase()
    });

    if (!u || !u.passwordHash || !await bcrypt.compare(req.body.password || '', u.passwordHash)) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    if (!u.isEmailVerified) {
      return res.status(403).json({
        error: 'Please verify your email before signing in.'
      });
    }

    res.json({
      token: jwt.sign(
        { id: String(u._id), email: u.email },
        secret,
        { expiresIn: '7d' }
      ),
      user: { email: u.email }
    });

  } catch {
    res.status(500).json({
      error: 'Login failed.'
    });
  }
});

// ================= USER =================

app.get('/api/me', auth, (req, res) => {
  res.json({ email: req.user.email });
});

// ================= TRADES =================

app.get('/api/trades', auth, async (req, res) => {
  const trades = await Trade.find({
    userId: req.user.id
  }).sort({ entryAt: -1 }).lean();

  res.json(
    trades.map(t => ({
      ...t,
      id: String(t._id),
      pnl: pnl(t)
    }))
  );
});

app.post('/api/trades', auth, async (req, res) => {
  try {
    const b = req.body;

    if (
      !b.instrument ||
      !['BUY', 'SELL'].includes(b.side) ||
      !(Number(b.entryPrice) > 0) ||
      !(Number(b.quantity) > 0)
    ) {
      return res.status(400).json({
        error: 'Instrument, side, entry price and quantity are required'
      });
    }

    const t = await Trade.create({
      userId: req.user.id,
      instrument: String(b.instrument),
      indexName: b.indexName || null,
      symbol: b.symbol || null,
      instrumentType: b.instrumentType || 'OPTIONS',
      optionType: b.optionType || null,
      strikePrice: b.strikePrice ? Number(b.strikePrice) : null,
      expiryDate: b.expiryDate ? new Date(b.expiryDate) : null,
      lotSize: b.lotSize ? Number(b.lotSize) : null,
      side: b.side,
      status: b.exitPrice != null && b.exitPrice !== ''
        ? 'CLOSED'
        : 'OPEN',
      entryPrice: Number(b.entryPrice),
      exitPrice: b.exitPrice === '' || b.exitPrice == null
        ? null
        : Number(b.exitPrice),
      quantity: Number(b.quantity),
      entryAt: b.entryAt ? new Date(b.entryAt) : new Date(),
      exitAt: b.exitAt ? new Date(b.exitAt) : null,
      charges: Number(b.charges || 0),
      brokerage: Number(b.brokerage || 0),
      stt: Number(b.stt || 0),
      exchangeCharges: Number(b.exchangeCharges || 0),
      gst: Number(b.gst || 0),
      stampDuty: Number(b.stampDuty || 0),
      sebiCharges: Number(b.sebiCharges || 0),
      otherCharges: Number(b.otherCharges || 0),
      stopLoss: b.stopLoss ? Number(b.stopLoss) : null,
      target: b.target ? Number(b.target) : null,
      setup: b.setup || null,
      mood: b.mood || null,
      mistake: Array.isArray(b.mistakes)
        ? (b.mistakes[0] || null)
        : (b.mistake || null),
      mistakeTags: Array.isArray(b.mistakes)
        ? b.mistakes
        : (b.mistake ? [b.mistake] : []),
      notes: b.notes || null,
      source: 'MANUAL'
    });

    res.json(asTrade(t));

  } catch {
    res.status(400).json({
      error: 'Could not save trade'
    });
  }
});

app.put('/api/trades/:id', auth, async (req, res) => {
  try {
    const b = req.body;

    const t = await Trade.findOne({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!t) return res.sendStatus(404);

    const numeric = [
      'entryPrice',
      'exitPrice',
      'quantity',
      'charges',
      'stopLoss',
      'target'
    ];

    for (const [k, v] of Object.entries(b)) {
      if ([
        'instrument',
        'indexName',
        'symbol',
        'side',
        'entryAt',
        'exitAt',
        'setup',
        'mood',
        'mistake',
        'mistakeTags',
        'notes',
        'status'
      ].includes(k)) {
        t[k] = v;
      }
    }

    for (const k of numeric) {
      if (Object.hasOwn(b, k)) {
        t[k] = b[k] === '' || b[k] == null
          ? (k === 'exitPrice' ? null : t[k])
          : Number(b[k]);
      }
    }

    if (Object.hasOwn(b, 'exitPrice')) {
      t.status = b.exitPrice == null || b.exitPrice === ''
        ? 'OPEN'
        : 'CLOSED';
    }

    await t.save();

    res.json(asTrade(t));

  } catch {
    res.status(400).json({
      error: 'Could not update trade'
    });
  }
});

app.delete('/api/trades/:id', auth, async (req, res) => {
  const r = await Trade.deleteOne({
    _id: req.params.id,
    userId: req.user.id
  });

  res.json({ deleted: r.deletedCount });
});

// ================= TRADE PLANS =================

const planTextFields = [
  'instrument', 'marketBias', 'marketTrend', 'emaContext', 'vwapContext',
  'support', 'resistance', 'impliedVolatility', 'pcr', 'callOiWall',
  'putOiWall', 'oiSignal', 'strategy', 'optionType', 'strike',
  'riskReward', 'adjustmentPlan', 'exitPlan', 'psychology', 'notes',
  'status', 'outcome', 'reviewNotes'
];
const planNumberFields = [
  'indiaVix', 'entry', 'stopLoss', 'target1', 'target2',
  'quantity', 'maxRisk', 'actualPnl'
];

function cleanPlanInput(body, isCreate = false) {
  const out = {};
  for (const key of planTextFields) {
    if (Object.hasOwn(body, key)) {
      const value = body[key];
      out[key] = value == null ? '' : String(value).trim();
    }
  }
  for (const key of planNumberFields) {
    if (Object.hasOwn(body, key)) {
      if (body[key] === '' || body[key] == null) out[key] = undefined;
      else {
        const value = Number(body[key]);
        if (!Number.isFinite(value)) throw new Error(`Invalid ${key}`);
        out[key] = value;
      }
    }
  }
  for (const key of ['tradeDate', 'expiry']) {
    if (Object.hasOwn(body, key)) {
      out[key] = body[key] ? new Date(body[key]) : null;
      if (out[key] && Number.isNaN(out[key].getTime())) throw new Error(`Invalid ${key}`);
    }
  }
  if (isCreate && !out.instrument) throw new Error('Instrument is required');
  if (out.status && !['PLANNED', 'TAKEN', 'SKIPPED', 'COMPLETED'].includes(out.status)) {
    throw new Error('Invalid plan status');
  }
  return out;
}

const asPlan = plan => {
  const value = plan.toObject ? plan.toObject() : plan;
  return { ...value, id: String(value._id) };
};

app.get('/api/trade-plans', auth, async (req, res) => {
  try {
    const rows = await TradePlan.find({ userId: req.user.id })
      .sort({ tradeDate: -1, createdAt: -1 }).lean();
    res.json(rows.map(row => ({ ...row, id: String(row._id) })));
  } catch (error) {
    res.status(500).json({ error: 'Could not load trade plans' });
  }
});

app.post('/api/trade-plans', auth, async (req, res) => {
  try {
    const data = cleanPlanInput(req.body || {}, true);
    const plan = await TradePlan.create({ ...data, userId: req.user.id });
    res.status(201).json(asPlan(plan));
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not save trade plan' });
  }
});

app.put('/api/trade-plans/:id', auth, async (req, res) => {
  try {
    const data = cleanPlanInput(req.body || {});
    const plan = await TradePlan.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!plan) return res.sendStatus(404);
    res.json(asPlan(plan));
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not update trade plan' });
  }
});

app.delete('/api/trade-plans/:id', auth, async (req, res) => {
  try {
    const result = await TradePlan.deleteOne({
      _id: req.params.id,
      userId: req.user.id
    });
    res.json({ deleted: result.deletedCount });
  } catch {
    res.status(400).json({ error: 'Could not delete trade plan' });
  }
});

// ================= ANALYTICS =================

app.get('/api/analytics', auth, async (req, res) => {
  const ts = await Trade.find({
    userId: req.user.id
  }).lean();

  const closed = ts.filter(t => t.exitPrice != null);
  const values = closed.map(pnl);

  const wins = values.filter(x => x > 0);
  const losses = values.filter(x => x < 0);

  const grossWin = wins.reduce((a, b) => a + b, 0);
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));

  res.json({
    total: ts.length,
    closed: closed.length,
    open: ts.length - closed.length,

    net: values.reduce((a, b) => a + b, 0),

    winRate: closed.length
      ? wins.length / closed.length * 100
      : 0,

    profitFactor: grossLoss
      ? grossWin / grossLoss
      : grossWin
        ? null
        : 0,

    avgWin: wins.length
      ? grossWin / wins.length
      : 0,

    avgLoss: losses.length
      ? grossLoss / losses.length
      : 0,

    expectancy: values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0,

    series: closed
      .sort((a, b) => new Date(a.entryAt) - new Date(b.entryAt))
      .map(t => ({
        date: t.entryAt,
        pnl: pnl(t)
      })),

    mistakes: Object.entries(
      ts.reduce((a, t) => {
        for (const m of (
          t.mistakeTags?.length
            ? t.mistakeTags
            : (t.mistake ? [t.mistake] : [])
        )) {
          if (m && m !== 'Clean') {
            a[m] = (a[m] || 0) + 1;
          }
        }
        return a;
      }, {})
    )
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),

    wins: wins.length,
    losses: losses.length,
    breakeven: values.filter(x => x === 0).length,

    totalCharges: closed.reduce(
      (n, t) => n + Number(t.charges || 0),
      0
    ),

    byInstrument: Object.entries(
      closed.reduce((a, t) => {
        const k = t.instrument || 'Other';
        a[k] = (a[k] || 0) + pnl(t);
        return a;
      }, {})
    )
      .map(([name, pnl]) => ({ name, pnl }))
      .sort((a, b) => b.pnl - a.pnl),

    bySetup: Object.entries(
      closed.reduce((a, t) => {
        const k = t.setup || 'Untagged';
        a[k] = (a[k] || 0) + pnl(t);
        return a;
      }, {})
    )
      .map(([name, pnl]) => ({ name, pnl }))
      .sort((a, b) => b.pnl - a.pnl)
  });
});

// ================= AI REVIEW =================

const patterns = [
  ['FOMO / Chasing', /fomo|chase|late entry/i],
  ['Revenge Trading', /revenge|recover loss|make it back/i],
  ['No Stop Loss', /no stop|without stop/i],
  ['Moved / Ignored Stop Loss', /moved stop|ignored stop|removed stop/i],
  ['Overtrading', /too many trades|overtrad/i],
  ['Oversizing', /oversiz|large size|too big/i],
  ['Premature Exit', /early exit|booked early|cut winner/i],
  ['Held Loser Too Long', /held loser|hope|averaging down/i],
  ['Trading Against Trend', /against trend|counter trend/i],
  ['No Setup / Impulsive', /impulsive|no setup|random entry/i],
  ['Emotional Trading', /angry|fear|greed|bored|frustrat|emotional/i],
  ['Ignored Target', /ignored target|target extended/i]
];

app.post('/api/review', auth, async (req, res) => {
  const t = req.body;

  const text = [
    t.notes,
    t.setup,
    t.mistake,
    ...(t.mistakeTags || [])
  ].filter(Boolean).join(' ');

  let flags = patterns
    .filter(([, r]) => r.test(text))
    .map(([name]) => name);

  if (
    t.stopLoss &&
    t.exitPrice &&
    t.side === 'BUY' &&
    t.exitPrice < t.stopLoss
  ) {
    flags.push('Stop-loss execution may need review');
  }

  if (t.exitPrice == null) {
    flags.push('Open trade: final outcome cannot be assessed yet');
  }

  let ai = null;

  if (process.env.OPENAI_API_KEY) {
    try {
      const client = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });

      const out = await client.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.2,

        messages: [
          {
            role: 'system',
            content: 'You are a trading journal reviewer, not a signal provider. Identify only evidence-supported process mistakes from this trade. Never invent market context or claim certainty. Return concise JSON with summary, possibleMistakes array, questions array, improvement.'
          },
          {
            role: 'user',
            content: JSON.stringify(t)
          }
        ],

        response_format: {
          type: 'json_object'
        }
      });

      ai = JSON.parse(out.choices[0].message.content);

    } catch (e) {
      console.error('AI review error:', e.message);
    }
  }

  res.json({
    ruleFlags: [...new Set(flags)],
    ai,
    notice: ai
      ? 'AI review generated; verify it against your chart and plan.'
      : 'Rule-based screening only. Add OPENAI_API_KEY on the server to enable AI review.'
  });
});

// ================= GROWW INTEGRATION =================

// Read-only Groww order-history starter.
// Imported orders are OPEN records. Reconcile exits and partial fills.

async function syncGroww(userId) {
  const token = process.env.GROWW_ACCESS_TOKEN;

  if (!token) {
    throw new Error(
      'Groww API is not configured. Add GROWW_ACCESS_TOKEN to server environment.'
    );
  }

  const seg = process.env.GROWW_SEGMENT || 'FNO';

  const r = await fetch(
    `https://api.groww.in/v1/order/list?segment=${seg}&page=0&page_size=100`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'X-API-VERSION': '1.0'
      }
    }
  );

  if (!r.ok) {
    throw new Error(`Groww API returned ${r.status}`);
  }

  const data = await r.json();
  const rows = data?.payload?.order_list || [];

  let imported = 0;

  for (const o of rows) {
    if (!['COMPLETE', 'COMPLETED', 'EXECUTED'].includes(
      String(o.order_status || '').toUpperCase()
    )) {
      continue;
    }

    const id = String(o.groww_order_id || '');

    if (!id) continue;

    const qty = Number(o.filled_quantity || o.quantity || 0);
    const price = Number(o.average_price || o.price || 0);

    if (!qty || !price) continue;

    const exists = await Trade.findOne({
      userId,
      externalId: id
    });

    if (exists) continue;

    await Trade.create({
      userId,
      instrument: o.trading_symbol || 'Unknown',
      symbol: o.trading_symbol || null,
      side: String(o.transaction_type || 'BUY').toUpperCase(),
      status: 'OPEN',
      entryPrice: price,
      quantity: qty,
      entryAt: o.order_date_time
        ? new Date(o.order_date_time)
        : new Date(),
      source: 'GROWW',
      externalId: id,
      notes: 'Imported from Groww order history. Reconcile exit/partial fills before relying on P&L.'
    });

    imported++;
  }

  return {
    fetched: rows.length,
    imported,
    segment: seg
  };
}

app.get('/api/groww/status', auth, (_, res) => {
  res.json({
    configured: Boolean(process.env.GROWW_ACCESS_TOKEN),
    message: process.env.GROWW_ACCESS_TOKEN
      ? 'Server token configured.'
      : 'Groww API not configured yet.'
  });
});

app.post('/api/groww/sync', auth, async (req, res) => {
  try {
    res.json(await syncGroww(req.user.id));
  } catch (e) {
    res.status(400).json({
      error: e.message
    });
  }
});

// ================= SERVER START =================

const port = Number(process.env.PORT || 4000);
const mongoUri = process.env.MONGODB_URI;

if (!secret || secret.length < 32) {
  console.error('Invalid JWT_SECRET. Set at least 32 characters in server/.env');
  process.exit(1);
}

if (!mongoUri) {
  console.error('Missing MONGODB_URI in server/.env');
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri, {
    autoIndex: true
  });

  console.log('Connected to MongoDB');

  app.listen(port, () => {
    console.log(`YODHA API running on http://localhost:${port}`);
  });

} catch (e) {
  console.error('MongoDB connection failed:', e.message);
  process.exit(1);
}