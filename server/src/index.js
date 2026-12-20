import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import OpenAI from 'openai';

const app = express();
app.use(helmet());
app.use(cors({ origin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim()) }));
app.use(express.json({ limit: '2mb' }));

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) console.warn('WARNING: Set a strong JWT_SECRET (32+ characters) in server/.env');

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
}, { timestamps: true });

const tradeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  instrument: { type: String, required: true }, indexName: String, symbol: String, instrumentType: { type: String, enum: ['OPTIONS','FUTURES','EQUITY'], default: 'OPTIONS' }, optionType: { type: String, enum: ['CE','PE'] }, strikePrice: Number, expiryDate: Date, lotSize: Number,
  side: { type: String, enum: ['BUY', 'SELL'], required: true },
  status: { type: String, default: 'OPEN' }, entryPrice: { type: Number, required: true },
  exitPrice: { type: Number, default: null }, quantity: { type: Number, required: true }, brokerage: { type: Number, default: 0 }, stt: { type: Number, default: 0 }, exchangeCharges: { type: Number, default: 0 }, gst: { type: Number, default: 0 }, stampDuty: { type: Number, default: 0 }, sebiCharges: { type: Number, default: 0 }, otherCharges: { type: Number, default: 0 },
  entryAt: { type: Date, default: Date.now }, exitAt: Date, charges: { type: Number, default: 0 },
  stopLoss: Number, target: Number, setup: String, mood: String, mistake: String, mistakeTags: { type: [String], default: [] }, notes: String,
  source: { type: String, default: 'MANUAL' }, externalId: String,
}, { timestamps: true, toJSON: { virtuals: true } });
tradeSchema.index({ userId: 1, entryAt: -1 });
tradeSchema.index({ userId: 1, externalId: 1 }, { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } });
const User = mongoose.model('User', userSchema);
const Trade = mongoose.model('Trade', tradeSchema);

const pnl = t => ((t.side === 'BUY' ? 1 : -1) * ((t.exitPrice ?? t.entryPrice) - t.entryPrice) * t.quantity - (t.charges || 0));
const asTrade = t => { const o = t.toObject ? t.toObject() : t; return { ...o, id: String(o._id), pnl: pnl(o) }; };

function auth(req, res, next) {
  try { const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, ''); req.user = jwt.verify(token, secret); next(); }
  catch { return res.status(401).json({ error: 'Please sign in again' }); }
}

app.get('/api/health', (_, res) => res.json({ ok: true, service: 'YODHA API', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase(); const password = String(req.body.password || '');
    if (!email || password.length < 8) return res.status(400).json({ error: 'Email and password (8+ characters) required' });
    const u = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
    res.json({ token: jwt.sign({ id: String(u._id), email: u.email }, secret, { expiresIn: '7d' }), user: { email: u.email } });
  } catch (e) { res.status(e.code === 11000 ? 409 : 400).json({ error: 'Account could not be created. Email may already exist.' }); }
});
app.post('/api/auth/login', async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() });
  if (!u || !await bcrypt.compare(req.body.password || '', u.passwordHash)) return res.status(401).json({ error: 'Invalid email or password' });
  res.json({ token: jwt.sign({ id: String(u._id), email: u.email }, secret, { expiresIn: '7d' }), user: { email: u.email } });
});
app.get('/api/me', auth, (req, res) => res.json({ email: req.user.email }));
app.get('/api/trades', auth, async (req, res) => {
  const trades = await Trade.find({ userId: req.user.id }).sort({ entryAt: -1 }).lean();
  res.json(trades.map(t => ({ ...t, id: String(t._id), pnl: pnl(t) })));
});
app.post('/api/trades', auth, async (req, res) => {
  try {
    const b = req.body;
    if (!b.instrument || !['BUY', 'SELL'].includes(b.side) || !(Number(b.entryPrice) > 0) || !(Number(b.quantity) > 0)) return res.status(400).json({ error: 'Instrument, side, entry price and quantity are required' });
    const t = await Trade.create({ userId: req.user.id, instrument: String(b.instrument), indexName: b.indexName || null, symbol: b.symbol || null, instrumentType: b.instrumentType || 'OPTIONS', optionType: b.optionType || null, strikePrice: b.strikePrice ? Number(b.strikePrice) : null, expiryDate: b.expiryDate ? new Date(b.expiryDate) : null, lotSize: b.lotSize ? Number(b.lotSize) : null, side: b.side, status: b.exitPrice != null && b.exitPrice !== '' ? 'CLOSED' : 'OPEN', entryPrice: Number(b.entryPrice), exitPrice: b.exitPrice === '' || b.exitPrice == null ? null : Number(b.exitPrice), quantity: Number(b.quantity), entryAt: b.entryAt ? new Date(b.entryAt) : new Date(), exitAt: b.exitAt ? new Date(b.exitAt) : null, charges: Number(b.charges || 0), brokerage:Number(b.brokerage||0), stt:Number(b.stt||0), exchangeCharges:Number(b.exchangeCharges||0), gst:Number(b.gst||0), stampDuty:Number(b.stampDuty||0), sebiCharges:Number(b.sebiCharges||0), otherCharges:Number(b.otherCharges||0), stopLoss: b.stopLoss ? Number(b.stopLoss) : null, target: b.target ? Number(b.target) : null, setup: b.setup || null, mood: b.mood || null, mistake: Array.isArray(b.mistakes) ? (b.mistakes[0] || null) : (b.mistake || null), mistakeTags: Array.isArray(b.mistakes) ? b.mistakes : (b.mistake ? [b.mistake] : []), notes: b.notes || null, source: 'MANUAL' });
    res.json(asTrade(t));
  } catch { res.status(400).json({ error: 'Could not save trade' }); }
});
app.put('/api/trades/:id', auth, async (req, res) => {
  try {
    const b = req.body; const t = await Trade.findOne({ _id: req.params.id, userId: req.user.id }); if (!t) return res.sendStatus(404);
    const numeric = ['entryPrice', 'exitPrice', 'quantity', 'charges', 'stopLoss', 'target'];
    for (const [k, v] of Object.entries(b)) if (['instrument','indexName','symbol','side','entryAt','exitAt','setup','mood','mistake','mistakeTags','notes','status'].includes(k)) t[k] = v;
    for (const k of numeric) if (Object.hasOwn(b, k)) t[k] = b[k] === '' || b[k] == null ? (k === 'exitPrice' ? null : t[k]) : Number(b[k]);
    if (Object.hasOwn(b, 'exitPrice')) t.status = b.exitPrice == null || b.exitPrice === '' ? 'OPEN' : 'CLOSED';
    await t.save(); res.json(asTrade(t));
  } catch { res.status(400).json({ error: 'Could not update trade' }); }
});
app.delete('/api/trades/:id', auth, async (req, res) => { const r = await Trade.deleteOne({ _id: req.params.id, userId: req.user.id }); res.json({ deleted: r.deletedCount }); });
app.get('/api/analytics', auth, async (req, res) => {
  const ts = await Trade.find({ userId: req.user.id }).lean(); const closed = ts.filter(t => t.exitPrice != null); const values = closed.map(pnl);
  const wins = values.filter(x => x > 0), losses = values.filter(x => x < 0); const grossWin = wins.reduce((a,b)=>a+b,0), grossLoss = Math.abs(losses.reduce((a,b)=>a+b,0));
  res.json({ total: ts.length, closed: closed.length, open: ts.length - closed.length, net: values.reduce((a,b)=>a+b,0), winRate: closed.length ? wins.length / closed.length * 100 : 0, profitFactor: grossLoss ? grossWin / grossLoss : grossWin ? null : 0, avgWin: wins.length ? grossWin / wins.length : 0, avgLoss: losses.length ? grossLoss / losses.length : 0, expectancy: values.length ? values.reduce((a,b)=>a+b,0) / values.length : 0, series: closed.sort((a,b)=>new Date(a.entryAt)-new Date(b.entryAt)).map(t=>({ date:t.entryAt, pnl:pnl(t) })), mistakes: Object.entries(ts.reduce((a,t)=>{ for (const m of (t.mistakeTags?.length ? t.mistakeTags : (t.mistake ? [t.mistake] : []))) if(m && m !== 'Clean') a[m]=(a[m]||0)+1; return a; },{})).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count),
    wins:wins.length, losses:losses.length, breakeven:values.filter(x=>x===0).length, totalCharges:closed.reduce((n,t)=>n+Number(t.charges||0),0),
    byInstrument:Object.entries(closed.reduce((a,t)=>{const k=t.instrument||'Other';a[k]=(a[k]||0)+pnl(t);return a;},{})).map(([name,pnl])=>({name,pnl})).sort((a,b)=>b.pnl-a.pnl),
    bySetup:Object.entries(closed.reduce((a,t)=>{const k=t.setup||'Untagged';a[k]=(a[k]||0)+pnl(t);return a;},{})).map(([name,pnl])=>({name,pnl})).sort((a,b)=>b.pnl-a.pnl)
  });
});
const patterns = [['FOMO / Chasing',/fomo|chase|late entry/i],['Revenge Trading',/revenge|recover loss|make it back/i],['No Stop Loss',/no stop|without stop/i],['Moved / Ignored Stop Loss',/moved stop|ignored stop|removed stop/i],['Overtrading',/too many trades|overtrad/i],['Oversizing',/oversiz|large size|too big/i],['Premature Exit',/early exit|booked early|cut winner/i],['Held Loser Too Long',/held loser|hope|averaging down/i],['Trading Against Trend',/against trend|counter trend/i],['No Setup / Impulsive',/impulsive|no setup|random entry/i],['Emotional Trading',/angry|fear|greed|bored|frustrat|emotional/i],['Ignored Target',/ignored target|target extended/i]];
app.post('/api/review', auth, async (req, res) => {
  const t=req.body; const text=[t.notes,t.setup,t.mistake,...(t.mistakeTags||[])].filter(Boolean).join(' '); let flags=patterns.filter(([,r])=>r.test(text)).map(([name])=>name);
  if(t.stopLoss && t.exitPrice && t.side==='BUY' && t.exitPrice<t.stopLoss) flags.push('Stop-loss execution may need review'); if(t.exitPrice==null) flags.push('Open trade: final outcome cannot be assessed yet');
  let ai=null; if(process.env.OPENAI_API_KEY){try{const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});const out=await client.chat.completions.create({model:process.env.OPENAI_MODEL||'gpt-4o-mini',temperature:.2,messages:[{role:'system',content:'You are a trading journal reviewer, not a signal provider. Identify only evidence-supported process mistakes from this trade. Never invent market context or claim certainty. Return concise JSON with summary, possibleMistakes array, questions array, improvement.'},{role:'user',content:JSON.stringify(t)}],response_format:{type:'json_object'}});ai=JSON.parse(out.choices[0].message.content)}catch{}}
  res.json({ruleFlags:[...new Set(flags)],ai,notice:ai?'AI review generated; verify it against your chart and plan.':'Rule-based screening only. Add OPENAI_API_KEY on the server to enable AI review.'});
});

// Read-only Groww order-history starter. It imports completed orders as OPEN records; reconcile exits/partial fills before using P&L.
async function syncGroww(userId){
  const token=process.env.GROWW_ACCESS_TOKEN; if(!token) throw new Error('Groww API is not configured. Add GROWW_ACCESS_TOKEN to server environment.');
  const seg=process.env.GROWW_SEGMENT||'FNO'; const r=await fetch(`https://api.groww.in/v1/order/list?segment=${seg}&page=0&page_size=100`,{headers:{Accept:'application/json',Authorization:`Bearer ${token}`,'X-API-VERSION':'1.0'}});
  if(!r.ok) throw new Error(`Groww API returned ${r.status}`); const data=await r.json(); const rows=data?.payload?.order_list||[]; let imported=0;
  for(const o of rows){if(!['COMPLETE','COMPLETED','EXECUTED'].includes(String(o.order_status||'').toUpperCase()))continue;const id=String(o.groww_order_id||'');if(!id)continue;const qty=Number(o.filled_quantity||o.quantity||0),price=Number(o.average_price||o.price||0);if(!qty||!price)continue;const exists=await Trade.findOne({userId,externalId:id});if(exists)continue;await Trade.create({userId,instrument:o.trading_symbol||'Unknown',symbol:o.trading_symbol||null,side:String(o.transaction_type||'BUY').toUpperCase(),status:'OPEN',entryPrice:price,quantity:qty,entryAt:o.order_date_time?new Date(o.order_date_time):new Date(),source:'GROWW',externalId:id,notes:'Imported from Groww order history. Reconcile exit/partial fills before relying on P&L.'});imported++;}
  return {fetched:rows.length,imported,segment:seg};
}
app.get('/api/groww/status',auth,(_,res)=>res.json({configured:Boolean(process.env.GROWW_ACCESS_TOKEN),message:process.env.GROWW_ACCESS_TOKEN?'Server token configured.':'Groww API not configured yet.'}));
app.post('/api/groww/sync',auth,async(req,res)=>{try{res.json(await syncGroww(req.user.id));}catch(e){res.status(400).json({error:e.message});}});

const port=Number(process.env.PORT||4000); const mongoUri=process.env.MONGODB_URI;
if(!mongoUri) { console.error('Missing MONGODB_URI in server/.env'); process.exit(1); }
try { await mongoose.connect(mongoUri, { autoIndex: true }); console.log('Connected to MongoDB'); app.listen(port,()=>console.log(`YODHA API running on http://localhost:${port}`)); }
catch(e) { console.error('MongoDB connection failed:',e.message); process.exit(1); }
