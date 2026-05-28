import { useScanner } from './useScanner';
import { useState, useEffect, useMemo } from 'react';
import logoUrl from './assets/logo.png';

const ROWS_PER_PAGE = 12;

const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  html, body, #root {
    height: 100vh;
    overflow: hidden;
    background: #080d18;
    font-family: 'Outfit', sans-serif;
    color: #dde4f0;
    -webkit-font-smoothing: antialiased;
    user-select: none;
  }

  @keyframes spin      { to { transform: rotate(360deg); } }
  @keyframes fadeUp    { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
  @keyframes blink     { 0%,100%{opacity:1} 50%{opacity:0} }
  @keyframes sweep     { 0% { left:-60%; } 100% { left:110%; } }
  @keyframes pop       { from{opacity:0;transform:scale(0.92)} to{opacity:1;transform:scale(1)} }
  @keyframes pulseAlert { 0%, 100% { box-shadow: 0 0 0 0 rgba(239,68,68,0.3); } 50% { box-shadow: 0 0 0 4px rgba(239,68,68,0); } }

  .row-in  { animation: fadeUp 0.18s ease both; }
  .pkg-row { transition: background 0.1s; }
  .pkg-row:hover { background: rgba(245,166,35,0.04) !important; }

  .scan-btn { transition: all 0.15s; }
  .scan-btn:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: 0 6px 20px rgba(245,166,35,0.28);
    filter: brightness(1.06);
  }
  .scan-btn:not(:disabled):active { transform: translateY(0); }

  .eco-chip { transition: all 0.1s; cursor: pointer; }
  .eco-chip:hover { border-color: rgba(245,166,35,0.4) !important; color: #f5a623 !important; }

  .col-sort { transition: color 0.1s; cursor: pointer; }
  .col-sort:hover { color: #f5a623 !important; }

  .pg-btn { transition: all 0.1s; }
  .pg-btn:not(:disabled):hover { background: #0f1a2e !important; border-color: #1e2d47 !important; color: #c8d3e6 !important; }
  .pg-btn:not(:disabled):active { transform: scale(0.96); }

  .stat-card { transition: transform 0.15s, box-shadow 0.15s; animation: pop 0.3s ease both; }
  .stat-card:hover { transform: translateY(-2px); box-shadow: 0 10px 28px rgba(0,0,0,0.45); }

  input:focus { outline: none; border-color: rgba(245,166,35,0.4) !important; }
  input::placeholder { color: #253347; }
  input { user-select: text; }

  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #1a2639; border-radius: 4px; }
  ::-webkit-scrollbar-thumb:hover { background: #2a3d57; }
`;

type SortField = 'ecosystem' | 'package_name' | 'version' | 'confidence' | 'project_path';
type SortDir   = 'asc' | 'desc';
const CONF_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };

const ECO: Record<string, [string, string]> = {
  npm:     ['rgba(248,113,50,0.13)',  '#f87132'],
  cargo:   ['rgba(228,114,32,0.13)',  '#e47220'],
  pip:     ['rgba(59,186,120,0.13)',  '#3bba78'],
  python:  ['rgba(59,186,120,0.13)',  '#3bba78'],
  go:      ['rgba(0,173,216,0.13)',   '#00add8'],
  maven:   ['rgba(220,60,60,0.13)',   '#dc3c3c'],
  gem:     ['rgba(180,80,200,0.13)',  '#b450c8'],
  brew:    ['rgba(220,160,30,0.13)',  '#dca01e'],
  apt:     ['rgba(59,130,246,0.13)',  '#3b82f6'],
  default: ['rgba(100,116,139,0.13)', '#64748b'],
};
const ecoColor = (e?: string): [string, string] => ECO[e?.toLowerCase() ?? ''] ?? ECO.default;

function EcoPill({ ecosystem }: { ecosystem?: string }) {
  const [bg, dot] = ecoColor(ecosystem);
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:5,
      padding:'3px 9px', borderRadius:5,
      background:bg, color:dot,
      fontSize:11, fontWeight:500, letterSpacing:'0.04em',
      fontFamily:"'JetBrains Mono',monospace",
    }}>
      <span style={{ width:4, height:4, borderRadius:'50%', background:dot, flexShrink:0 }}/>
      {(ecosystem ?? 'unknown').toLowerCase()}
    </span>
  );
}

function ConfPill({ confidence }: { confidence?: string }) {
  const map: Record<string, [string, string]> = {
    high:   ['rgba(52,211,153,0.12)', '#34d399'],
    medium: ['rgba(251,191,36,0.12)', '#fbbf24'],
    low:    ['rgba(248,113,113,0.12)','#f87171'],
  };
  const [bg, color] = map[confidence ?? ''] ?? ['rgba(100,116,139,0.1)','#475569'];
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:4,
      padding:'3px 9px', borderRadius:5,
      background:bg, color,
      fontSize:10, fontWeight:600,
      fontFamily:"'JetBrains Mono',monospace", letterSpacing:'0.08em',
    }}>
      <span style={{ width:4, height:4, borderRadius:'50%', background:color }}/>
      {(confidence ?? '???').toUpperCase()}
    </span>
  );
}

function StatCard({ label, value, accent, glow, icon, delay=0, sub, isAlert=false }: {
  label:string; value:number; accent:string; glow:string; icon:React.ReactNode; delay?:number; sub?:string; isAlert?:boolean;
}) {
  return (
    <div className="stat-card" style={{
      flex:'1 1 0', minWidth:0,
      background: isAlert && value > 0 ? 'linear-gradient(150deg,rgba(127,29,29,0.4) 0%,#0a1120 100%)' : 'linear-gradient(150deg,#0e1829 0%,#0a1120 100%)',
      border: isAlert && value > 0 ? '1px solid #7f1d1d' : '1px solid #111d30', 
      borderRadius:12,
      padding:'16px 20px 14px',
      position:'relative', overflow:'hidden',
      animationDelay:`${delay}ms`,
      ...(isAlert && value > 0 ? { animation: 'pulseAlert 2s infinite' } : {})
    }}>
      <div style={{
        position:'absolute', top:-20, right:-20,
        width:60, height:60, borderRadius:'50%',
        background:glow, filter:'blur(22px)', opacity:0.45,
        pointerEvents:'none',
      }}/>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
        <span style={{ fontSize:10, fontWeight:600, color: isAlert && value > 0 ? '#fca5a5' : '#2a3d57', letterSpacing:'0.1em', textTransform:'uppercase' }}>
          {label}
        </span>
        <span style={{ color:accent, opacity:0.65 }}>{icon}</span>
      </div>
      <div style={{
        fontSize:38, fontWeight:700, lineHeight:1,
        color: isAlert && value > 0 ? '#ef4444' : '#e2e8f5', letterSpacing:'-0.03em',
        fontVariantNumeric:'tabular-nums',
      }}>
        {value.toLocaleString()}
      </div>
      {sub && <div style={{ fontSize:11, color: isAlert && value > 0 ? '#f87171' : '#253347', marginTop:5 }}>{sub}</div>}
      <div style={{
        position:'absolute', bottom:0, left:0, right:0, height:2,
        background:`linear-gradient(90deg,${accent}66 0%,transparent 80%)`,
      }}/>
    </div>
  );
}

// ── Icons ───────────────────────────────────────────────────────────────
function IconShieldAlert() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>; }
function IconPkg() { return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="1" y="1" width="6" height="6" rx="1.5" fill="currentColor"/><rect x="9" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity=".5"/><rect x="1" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".35"/><rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".15"/></svg>; }
function IconGlobe() { return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3"/><ellipse cx="8" cy="8" rx="2.8" ry="6.5" stroke="currentColor" strokeWidth="1.3"/><line x1="1.5" y1="8" x2="14.5" y2="8" stroke="currentColor" strokeWidth="1.3"/></svg>; }
function IconStar() { return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2l1.6 4h4l-3.2 2.4 1.2 4L8 10l-3.6 2.4 1.2-4L2.4 6h4z" fill="currentColor"/></svg>; }
function IconWarn() { return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2l6.5 11H1.5L8 2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/><path d="M8 7.5v2.5M8 11.5v.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }

// ── New Threat Card Component ──────────────────────────────────────────
function ThreatCard({ finding }: { finding: any }) {
  return (
    <div className="row-in" style={{
      background: 'linear-gradient(135deg, rgba(127,29,29,0.2) 0%, rgba(69,10,10,0.5) 100%)',
      border: '1px solid #991b1b',
      borderRadius: 10,
      padding: '12px 16px',
      display: 'flex', flexDirection: 'column', gap: 6
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
           <EcoPill ecosystem={finding.ecosystem} />
           <span style={{ color: '#fca5a5', fontWeight: 600, fontSize: 14, fontFamily: "'JetBrains Mono', monospace" }}>
             {finding.package_name} <span style={{ color: '#f87171', fontSize: 12 }}>v{finding.version}</span>
           </span>
        </div>
        <span style={{ padding: '2px 6px', background: '#7f1d1d', color: '#fecaca', fontSize: 10, borderRadius: 4, fontWeight: 'bold', letterSpacing: '0.05em' }}>
          MALICIOUS
        </span>
      </div>
      <div style={{ color: '#f87171', fontSize: 13 }}>
        {finding.message || finding.summary || "Known vulnerability matching Threat Feed."}
      </div>
      <div style={{ color: '#ef4444', opacity: 0.8, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", wordBreak: 'break-all', marginTop: 4 }}>
        Path: {finding.project_path}
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function App() {
  const { records, isScanning, error, startScan } = useScanner();

  const [search,    setSearch]    = useState('');
  const [ecoFilter, setEcoFilter] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('ecosystem');
  const [sortDir,   setSortDir]   = useState<SortDir>('asc');
  const [page,      setPage]      = useState(1);
  const [elapsed,   setElapsed]   = useState<number | null>(null);
  const startTs = useMemo(() => ({ t: 0 }), []);

  useEffect(() => {
    const tag = document.createElement('style');
    tag.textContent = STYLES;
    document.head.prepend(tag);
    return () => tag.remove();
  }, []);

  useEffect(() => {
    if (isScanning) { startTs.t = Date.now(); setElapsed(null); }
    else if (startTs.t > 0) setElapsed(+(((Date.now() - startTs.t) / 1000).toFixed(1)));
  }, [isScanning]);

  useEffect(() => { setPage(1); }, [search, ecoFilter, sortField, sortDir]);

  // 1. SPLIT THE DATA STREAM
  const packages = useMemo(() => records.filter(r => r.record_type === 'package'), [records]);
  const findings = useMemo(() => records.filter(r => r.record_type === 'finding'), [records]);

  const ecosystems = useMemo(() => {
    const s = new Set(packages.map(p => p.ecosystem?.toLowerCase()).filter(Boolean));
    return Array.from(s).sort() as string[];
  }, [packages]);
  
  const conf = useMemo(() => ({
    high:   packages.filter(p => p.confidence === 'high').length,
    medium: packages.filter(p => p.confidence === 'medium').length,
    // We repurpose the 'low' stats calculation to ensure the UI stays clean if we want to add more later
  }), [packages]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return [...packages]
      .filter(p =>
        (!q || [p.package_name, p.ecosystem, p.version, p.project_path].some(v => v?.toLowerCase().includes(q))) &&
        (!ecoFilter || p.ecosystem?.toLowerCase() === ecoFilter)
      )
      .sort((a, b) => {
        const av = sortField === 'confidence' ? CONF_RANK[a.confidence ?? ''] ?? 0 : (a[sortField] ?? '').toLowerCase();
        const bv = sortField === 'confidence' ? CONF_RANK[b.confidence ?? ''] ?? 0 : (b[sortField] ?? '').toLowerCase();
        return av < bv ? (sortDir==='asc' ? -1:1) : av > bv ? (sortDir==='asc' ? 1:-1) : 0;
      });
  }, [packages, search, ecoFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));
  const pageRows   = filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);
  const emptyRows  = ROWS_PER_PAGE - pageRows.length;

  function doSort(f: SortField) {
    setSortField(f);
    setSortDir(d => sortField === f ? (d==='asc'?'desc':'asc') : 'asc');
  }

  function SortArrow({ f }: { f: SortField }) {
    if (sortField !== f) return <span style={{ color:'#1a2840', marginLeft:4, fontSize:10 }}>⇅</span>;
    return <span style={{ color:'#f5a623', marginLeft:4, fontSize:10 }}>{sortDir==='asc'?'↑':'↓'}</span>;
  }

  const hasData = packages.length > 0;
  const COL = '140px 1fr 110px 120px minmax(0,1.2fr)';

  return (
    <div style={{
      height:'100vh', overflow:'hidden',
      display:'flex', flexDirection:'column',
      background:'#080d18', position:'relative',
    }}>
      <div style={{
        position:'fixed', inset:0, pointerEvents:'none', zIndex:0,
        background:`
          radial-gradient(ellipse 55% 35% at 85% 0%, rgba(245,166,35,0.055) 0%, transparent 60%),
          radial-gradient(ellipse 40% 40% at 15% 100%, rgba(59,130,246,0.04) 0%, transparent 60%)
        `,
      }}/>

      {/* ── Header ─────────────────────────────────────────────── */}
      <header style={{
        flexShrink:0, zIndex:50, height:56, background:'rgba(8,13,24,0.9)', backdropFilter:'blur(10px)',
        borderBottom:'1px solid #0e1828', display:'flex', alignItems:'center', padding:'0 32px', gap:16,
      }}>
          {/* <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="2"  width="9" height="9" rx="2.5" fill="#f5a623"/>
            <rect x="13" y="2" width="9" height="9" rx="2.5" fill="#f5a623" opacity=".5"/>
            <rect x="2" y="13" width="9" height="9" rx="2.5" fill="#f5a623" opacity=".3"/>
            <rect x="13" y="13" width="9" height="9" rx="2.5" fill="#f5a623" opacity=".12"/>
          </svg> */}
        {/* Use image .png file from assets folder */}
        <div style={{ display:'flex', alignItems:'center', gap:9, marginRight:24 }}>
          <img src={logoUrl} alt="Logo" style={{ width:24, height:24 }}/>
          <span style={{ fontWeight:700, fontSize:18, letterSpacing:'-0.02em', color:'#e8edf6' }}>
            pkg<span style={{ color:'#f5a623' }}>watch</span>
          </span>
        </div>

        {[['Packages', true], ['Vulnerabilities', findings.length > 0], ['History', false], ['Settings', false]].map(([lbl, active]) => (
          <button key={String(lbl)} style={{
            padding:'5px 13px', borderRadius:7,
            background: active ? 'rgba(245,166,35,0.1)' : 'transparent',
            border: active ? '1px solid rgba(245,166,35,0.2)' : '1px solid transparent',
            color: active ? '#f5a623' : '#2a3d57',
            fontSize:12, fontWeight:500, cursor:'pointer',
          }}>{String(lbl)}</button>
        ))}

        <div style={{ flex:1 }}/>

        {isScanning && (
          <div style={{ display:'flex', alignItems:'center', gap:7 }}>
            <span style={{ width:7, height:7, borderRadius:'50%', background:'#3b82f6', boxShadow:'0 0 6px #3b82f6', animation:'blink 0.9s ease-in-out infinite', display:'inline-block' }}/>
            <span style={{ fontSize:11, color:'#3b82f6', fontFamily:"'JetBrains Mono',monospace" }}>
              scanning<span style={{ animation:'blink 1s step-end infinite' }}>_</span>
            </span>
          </div>
        )}
        {!isScanning && elapsed !== null && (
          <span style={{ fontSize:11, color:'#1e2d47', fontFamily:"'JetBrains Mono',monospace" }}>✓ completed in {elapsed}s</span>
        )}

        <button className="scan-btn" onClick={startScan} disabled={isScanning} style={{
          display:'flex', alignItems:'center', gap:7, padding:'8px 20px', borderRadius:9,
          background: isScanning ? '#0c1221' : 'linear-gradient(135deg,#f5a623 0%,#e28f0e 100%)',
          border: isScanning ? '1px solid #111d30' : 'none', color: isScanning ? '#2a3d57' : '#1a0e00',
          fontSize:12, fontWeight:700, cursor: isScanning ? 'not-allowed' : 'pointer',
        }}>
          {isScanning ? (
            <><span style={{ width:12, height:12, borderRadius:'50%', border:'2px solid #1a2a3f', borderTopColor:'#2a3d57', animation:'spin 0.8s linear infinite', display:'inline-block' }}/>Scanning…</>
          ) : (
            <><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.5 1.8"/><circle cx="6" cy="6" r="1.8" fill="currentColor"/></svg>Run Scan</>
          )}
        </button>
      </header>

      {/* ── Main ───────────────────────────────────────────────── */}
      <div style={{ flex:1, overflowY: 'hidden', display:'flex', flexDirection:'column', padding:'24px 32px 20px', gap:16, zIndex:1 }}>

        {error && (
          <div style={{ flexShrink:0, padding:'10px 16px', background:'rgba(248,113,113,0.07)', border:'1px solid rgba(248,113,113,0.2)', borderLeft:'2px solid #f87171', borderRadius:8, color:'#f87171', fontSize:12, fontFamily:"'JetBrains Mono',monospace" }}>✗ {error}</div>
        )}

        {/* ── Stat cards ────────────────────────────────────────── */}
        <div style={{ flexShrink:0, display:'flex', gap:12 }}>
          {/* New Threats Card */}
          <StatCard label="Active Threats" value={findings.length} accent="#ef4444" glow="rgba(239,68,68,0.7)" icon={<IconShieldAlert/>} delay={0} sub="from threat feed" isAlert={true} />
          
          <StatCard label="Packages"        value={packages.length}   accent="#f5a623" glow="rgba(245,166,35,0.7)"  icon={<IconPkg/>}   delay={50}   sub="discovered" />
          <StatCard label="Ecosystems"      value={ecosystems.length} accent="#3b82f6" glow="rgba(59,130,246,0.7)"  icon={<IconGlobe/>} delay={100}  sub="registries" />
          <StatCard label="Suspicious (High)" value={conf.high}         accent="#34d399" glow="rgba(52,211,153,0.7)"  icon={<IconStar/>}  delay={150} />
          <StatCard label="Suspicious (Med)"  value={conf.medium}       accent="#fbbf24" glow="rgba(251,191,36,0.7)"  icon={<IconWarn/>} delay={200} />
        </div>

        {/* ── NEW: Threat Alerts Panel ───────────────────────────── */}
        {findings.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8, marginBottom: 8, flexShrink: 0 }}>
             <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#ef4444', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
               <IconShieldAlert /> Critical Findings ({findings.length})
             </div>
             <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))' }}>
                {findings.map((finding, idx) => (
                  <ThreatCard key={idx} finding={finding} />
                ))}
             </div>
          </div>
        )}

        {/* ── Ecosystem filter chips ────────────────────────────── */}
        {hasData && ecosystems.length > 0 && (
          <div style={{ flexShrink:0, display:'flex', alignItems:'center', gap:7, flexWrap:'nowrap', overflow:'hidden' }}>
            <span style={{ fontSize:10, color:'#1e2d47', textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:600, flexShrink:0 }}>Filter</span>
            {ecosystems.map(e => {
              const count = packages.filter(p => p.ecosystem?.toLowerCase() === e).length;
              const [, dot] = ecoColor(e);
              const active  = ecoFilter === e;
              return (
                <button key={e} className="eco-chip" onClick={() => setEcoFilter(active ? null : e)} style={{
                  display:'inline-flex', alignItems:'center', gap:5, padding:'4px 10px', borderRadius:6,
                  background: active ? `${dot}18` : '#0b1120', border:`1px solid ${active ? dot+'44' : '#111d30'}`, color: active ? dot : '#2a3d57',
                  fontSize:11, fontWeight:500, fontFamily:"'JetBrains Mono',monospace", flexShrink:0,
                }}>
                  <span style={{ width:4, height:4, borderRadius:'50%', background:dot }}/>
                  {e}
                  <span style={{ background: active ? `${dot}22` : '#0e1828', color: active ? dot : '#1e2d47', borderRadius:3, padding:'0 4px', fontSize:10 }}>{count}</span>
                </button>
              );
            })}
            {ecoFilter && (
              <button onClick={() => setEcoFilter(null)} className="eco-chip" style={{
                padding:'4px 9px', borderRadius:6, background:'transparent', border:'1px solid #111d30', color:'#1e2d47', fontSize:11,
                fontFamily:"'JetBrains Mono',monospace", cursor:'pointer', flexShrink:0,
              }}>✕ clear</button>
            )}
          </div>
        )}

        {/* ── Table panel ──────────────────────────────────────── */}
        <div style={{ flex:1, minHeight: 400, display:'flex', flexDirection:'column', background:'linear-gradient(170deg,#0c1525 0%,#09101e 100%)', border:'1px solid #0f1a2e', borderRadius:14, overflow:'hidden' }}>
          
          <div style={{ flexShrink:0, display:'flex', alignItems:'center', gap:12, padding:'13px 20px', borderBottom:'1px solid #0d1828', background:'rgba(8,13,24,0.6)' }}>
            <div style={{ position:'relative', width:280 }}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none" style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)' }}>
                <circle cx="5.5" cy="5.5" r="4" stroke="#1e2d47" strokeWidth="1.3"/>
                <path d="M8.5 8.5L11 11" stroke="#1e2d47" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
              <input type="text" placeholder="Search packages, versions, paths…" value={search}
                onChange={e => setSearch(e.target.value)} style={{
                  width:'100%', padding:'7px 10px 7px 30px', background:'#080d18', border:'1px solid #0f1a2e',
                  borderRadius:7, color:'#c8d3e6', fontSize:12, fontFamily:"'Outfit',sans-serif",
                }}/>
            </div>
            <div style={{ flex:1 }}/>
            <span style={{ fontSize:11, color:'#1e2d47', fontFamily:"'JetBrains Mono',monospace" }}>
              {filtered.length > 0 ? `${filtered.length.toLocaleString()} packages` : hasData ? 'no results' : 'awaiting scan'}
            </span>
          </div>

          {isScanning && (
            <div style={{ flexShrink:0, height:2, background:'#080d18', position:'relative', overflow:'hidden' }}>
              <div style={{ position:'absolute', top:0, width:'55%', height:'100%', background:'linear-gradient(90deg,transparent,rgba(59,130,246,0.6),transparent)', animation:'sweep 1.5s ease-in-out infinite' }}/>
            </div>
          )}

          <div style={{ flexShrink:0, display:'grid', gridTemplateColumns:COL, background:'#080d18', borderBottom:'1px solid #0d1828' }}>
            {([['ecosystem', 'Ecosystem'], ['package_name', 'Package Name'], ['version', 'Version'], ['confidence', 'Confidence'], ['project_path', 'Path']] as [SortField, string][]).map(([f, lbl]) => (
              <div key={f} className="col-sort" onClick={() => doSort(f)} style={{
                padding:'10px 18px', fontSize:10, fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase',
                color: sortField===f ? '#f5a623' : '#1e2d47', display:'flex', alignItems:'center',
              }}>
                {lbl}<SortArrow f={f}/>
              </div>
            ))}
          </div>

          <div style={{ flex:1, minHeight:0, overflowY:'auto', overflowX:'hidden', paddingRight: 4 }}>
            {pageRows.length === 0 && !isScanning ? (
              <div style={{ height:'100%', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:10 }}>
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none" style={{ opacity:0.1 }}><circle cx="19" cy="19" r="12" stroke="#dde4f0" strokeWidth="1.8"/><path d="M28 28l8 8" stroke="#dde4f0" strokeWidth="1.8" strokeLinecap="round"/><path d="M14 19h10M19 14v10" stroke="#dde4f0" strokeWidth="1.8" strokeLinecap="round"/></svg>
                <span style={{ fontSize:14, fontWeight:600, color:'#111d30' }}>{search || ecoFilter ? 'No matching packages' : 'No scan data'}</span>
                <span style={{ fontSize:12, color:'#0c1525' }}>{search || ecoFilter ? 'Adjust your filters' : 'Click Run Scan to begin'}</span>
              </div>
            ) : isScanning && pageRows.length === 0 ? (
              <div style={{ height:'100%', display:'flex', alignItems:'center', justifyContent:'center', gap:12 }}>
                <span style={{ width:20, height:20, borderRadius:'50%', border:'2px solid #111d30', borderTopColor:'#3b82f6', animation:'spin 0.9s linear infinite', display:'inline-block' }}/>
                <span style={{ fontSize:12, color:'#1e2d47', fontFamily:"'JetBrains Mono',monospace" }}>collecting results<span style={{ animation:'blink 1s step-end infinite' }}>_</span></span>
              </div>
            ) : (
              <>
                {pageRows.map((pkg, i) => (
                  <div key={i} className={`pkg-row row-in`} style={{
                    display:'grid', gridTemplateColumns:COL, borderBottom:'1px solid #0c1525', background: i % 2 === 0 ? 'transparent' : 'rgba(12,18,37,0.45)', animationDelay:`${i * 16}ms`,
                  }}>
                    <div style={{ padding:'11px 18px', display:'flex', alignItems:'center' }}><EcoPill ecosystem={pkg.ecosystem}/></div>
                    <div style={{ padding:'11px 18px', display:'flex', alignItems:'center' }}><span style={{ fontFamily:"'JetBrains Mono',monospace", fontWeight:500, fontSize:12, color:'#c0cce0' }}>{pkg.package_name ?? '—'}</span></div>
                    <div style={{ padding:'11px 18px', display:'flex', alignItems:'center' }}><span style={{ fontFamily:"'JetBrains Mono',monospace", fontSize:11, color:'#2a3d57' }}>{pkg.version ? `v${pkg.version.replace(/^v/,'')}` : '—'}</span></div>
                    <div style={{ padding:'11px 18px', display:'flex', alignItems:'center' }}><ConfPill confidence={pkg.confidence}/></div>
                    <div style={{ padding:'11px 18px', display:'flex', alignItems:'center', overflow:'hidden' }}><span title={pkg.project_path ?? ''} style={{ fontFamily:"'JetBrains Mono',monospace", fontSize:10, color:'#1e2d47', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{pkg.project_path ?? '—'}</span></div>
                  </div>
                ))}
                {Array.from({ length: emptyRows }).map((_, i) => <div key={`ghost-${i}`} style={{ display:'grid', gridTemplateColumns:COL, borderBottom:'1px solid #0c1525', height:48 }}/>)}
              </>
            )}
          </div>

          <div style={{ flexShrink:0, display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 20px', borderTop:'1px solid #0d1828', background:'rgba(8,13,24,0.7)' }}>
            <span style={{ fontSize:11, color:'#1e2d47', fontFamily:"'JetBrains Mono',monospace" }}>
              {filtered.length > 0 ? `${((page-1)*ROWS_PER_PAGE+1).toLocaleString()}–${Math.min(page*ROWS_PER_PAGE,filtered.length).toLocaleString()} of ${filtered.length.toLocaleString()}` : '—'}
            </span>
            <div style={{ display:'flex', alignItems:'center', gap:4 }}>
              <button className="pg-btn" onClick={() => setPage(p => Math.max(1,p-1))} disabled={page===1} style={{ width:30, height:28, borderRadius:6, background:'transparent', border:'1px solid #0f1a2e', color: page===1 ? '#0f1a2e' : '#2a3d57', fontSize:13, cursor: page===1 ? 'not-allowed' : 'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>‹</button>
              {(() => {
                const range: (number|'…')[] = [];
                if (totalPages <= 7) { for (let i=1;i<=totalPages;i++) range.push(i); } 
                else {
                  range.push(1); if (page > 3) range.push('…');
                  for (let i=Math.max(2,page-1);i<=Math.min(totalPages-1,page+1);i++) range.push(i);
                  if (page < totalPages-2) range.push('…'); range.push(totalPages);
                }
                return range.map((r, i) => r === '…' ? (
                  <span key={`e${i}`} style={{ width:30, textAlign:'center', color:'#1e2d47', fontSize:12 }}>…</span>
                ) : (
                  <button key={r} className="pg-btn" onClick={() => setPage(Number(r))} style={{ width:30, height:28, borderRadius:6, background: page===r ? 'rgba(245,166,35,0.12)' : 'transparent', border:`1px solid ${page===r ? 'rgba(245,166,35,0.3)' : '#0f1a2e'}`, color: page===r ? '#f5a623' : '#2a3d57', fontSize:12, fontWeight: page===r ? 600 : 400, cursor:'pointer', fontFamily:"'JetBrains Mono',monospace" }}>{r}</button>
                ));
              })()}
              <button className="pg-btn" onClick={() => setPage(p => Math.min(totalPages,p+1))} disabled={page===totalPages} style={{ width:30, height:28, borderRadius:6, background:'transparent', border:'1px solid #0f1a2e', color: page===totalPages ? '#0f1a2e' : '#2a3d57', fontSize:13, cursor: page===totalPages ? 'not-allowed' : 'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>›</button>
            </div>
            <span style={{ fontSize:11, color:'#1e2d47', fontFamily:"'JetBrains Mono',monospace" }}>page {page} of {totalPages}</span>
          </div>
        </div>
      </div>
    </div>
  );
}