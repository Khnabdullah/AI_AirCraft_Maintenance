export default function OverviewPage({ onNavigate, status, isOffline, analyticsReady }) {
  const overviewCards = [
    {
      tag: '01 · TELEMETRY ENGINE',
      title: 'Multi-Cycle Sensor Analytics',
      description:
        'Ingests post-landing Excel flight logs and compares current readings across 8 engine & hydraulic gauges against rolling historical baselines.',
      meta: 'EGT · Oil Pressure · RPM · Fuel Flow · Vibration',
    },
    {
      tag: '02 · MANUAL GROUNDING',
      title: 'Aviation Manual Cross-Check',
      description:
        'Evaluates detected parameter drift and threshold violations directly against documented AeroTech ATX-200 maintenance limits and procedures.',
      meta: 'Section Citations · Limit Verification · Root Cause',
    },
    {
      tag: '03 · FLIGHT RELEASE',
      title: 'Actionable Work Orders',
      description:
        'Delivers a clear SAFE FOR FLIGHT or GROUND AIRCRAFT determination with prioritized maintenance actions and step-by-step inspection checklists.',
      meta: 'Priority Queue · Parts & Tooling · Confidence Score',
    },
  ];

  const systemSpecs = [
    { label: 'Intake Format', value: 'Excel (.xlsx / .xls) + Manual (.pdf)' },
    { label: 'Monitored Systems', value: 'Propulsion, EGT, Lubrication, Hydraulics' },
    { label: 'Analysis Window', value: 'Rolling 10-Cycle Historical Baseline' },
    { label: 'Output Package', value: 'Release Decision, Root Cause & Work Order' },
  ];

  return (
    <div className="overview-page">
      {/* ─── Sky-to-Navy Aviation Hero (ref_image_1 / ref_image_2 / ref_image_3) ─── */}
      <section className="sky-hero">
        <div className="hero-watermark" aria-hidden="true">AEROCARE</div>

        <div className="hero-capsule-stage" aria-hidden="true">
          <svg viewBox="0 0 760 220" className="hero-aircraft-svg" role="presentation">
            <defs>
              <linearGradient id="skyCapsule" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.45" />
                <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0f295c" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient id="fuselageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="55%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
            </defs>

            {/* Soft sky capsule backdrop */}
            <rect x="130" y="18" width="500" height="170" rx="85" fill="url(#skyCapsule)" />
            {/* Soft clouds */}
            <ellipse cx="230" cy="142" rx="86" ry="20" fill="#ffffff" opacity="0.28" />
            <ellipse cx="525" cy="138" rx="95" ry="22" fill="#ffffff" opacity="0.22" />
            <ellipse cx="385" cy="62" rx="115" ry="18" fill="#ffffff" opacity="0.2" />

            {/* Climbing wide-body aircraft silhouette */}
            <g transform="translate(380, 108) rotate(-8)">
              {/* Far wing */}
              <path d="M-20 -6 L-120 -46 L-100 -48 L12 -10 Z" fill="#cbd5e1" />
              {/* Tail fin */}
              <path d="M-142 -2 L-176 -54 L-152 -54 L-116 -4 Z" fill="#0284c7" />
              <path d="M-158 -24 L-170 -44 L-156 -44 L-146 -24 Z" fill="#38bdf8" opacity="0.7" />
              {/* Horizontal stabilizer */}
              <path d="M-136 2 L-168 14 L-154 16 L-118 5 Z" fill="#94a3b8" />
              {/* Fuselage */}
              <path d="M-148 0 Q-148 -14 -90 -16 L110 -14 Q165 -12 178 2 Q165 14 110 14 L-90 12 Q-148 10 -148 0 Z" fill="url(#fuselageGrad)" />
              {/* Cockpit windows */}
              <path d="M142 -8 L162 -4 L158 1 L138 -3 Z" fill="#0f172a" />
              {/* Cabin stripe & windows */}
              <line x1="-102" y1="-2" x2="120" y2="-2" stroke="#0369a1" strokeWidth="2.5" opacity="0.75" />
              {/* Near wing */}
              <path d="M-6 4 L-105 56 L-82 58 L38 8 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
              {/* Engine nacelles */}
              <rect x="6" y="14" width="34" height="15" rx="7" fill="#475569" />
              <ellipse cx="40" cy="21.5" rx="4" ry="7.5" fill="#0f172a" />
              <rect x="-46" y="28" width="30" height="13" rx="6" fill="#64748b" />
              <ellipse cx="-16" cy="34.5" rx="3.5" ry="6.5" fill="#0f172a" />
            </g>
          </svg>
        </div>

        <div className="sky-hero-content">
          <span className="hero-kicker">POST-LANDING AVIATION INTELLIGENCE</span>
          <h1>KEEP EVERY AIRCRAFT FLIGHT-READY</h1>
          <p>
            From touchdown telemetry intake to manual-grounded AI inspection guidance — review propulsion health,
            threshold drift, and flight-release decisions in one unified workflow.
          </p>
          <div className="hero-actions">
            <button type="button" className="hero-cta-primary" onClick={() => onNavigate('/workspace')}>
              {analyticsReady ? 'Return to Maintenance Workspace' : 'Launch Maintenance Workspace'} →
            </button>
            <span className={`hero-status-note ${isOffline ? 'offline' : 'online'}`}>
              <span className="status-dot" />
              {status}
            </span>
          </div>
        </div>
      </section>

      {/* ─── Floating Quick-Flow Bar (inspired by ref_image_1.jpg) ─── */}
      <section className="floating-summary-bar" aria-label="Maintenance workflow overview">
        <div className="summary-segment">
          <span className="seg-label">STAGE 01</span>
          <strong>Upload Telemetry</strong>
          <span>Landed flight Excel (.xlsx)</span>
        </div>
        <div className="summary-divider" aria-hidden="true">→</div>
        <div className="summary-segment">
          <span className="seg-label">STAGE 02</span>
          <strong>Baseline &amp; Gauges</strong>
          <span>8 engine &amp; system metrics</span>
        </div>
        <div className="summary-divider" aria-hidden="true">→</div>
        <div className="summary-segment">
          <span className="seg-label">STAGE 03</span>
          <strong>AI Release Decision</strong>
          <span>Manual-backed work order</span>
        </div>
        <button
          type="button"
          className="summary-go-btn"
          onClick={() => onNavigate('/workspace')}
          aria-label="Open Maintenance Workspace"
        >
          Open Workspace →
        </button>
      </section>

      {/* ─── Overview Capability Cards ─── */}
      <section className="overview-grid" aria-label="Platform capabilities">
        {overviewCards.map((card) => (
          <article className="overview-card" key={card.title}>
            <span className="overview-card-tag">{card.tag}</span>
            <h3>{card.title}</h3>
            <p>{card.description}</p>
            <div className="overview-card-meta">{card.meta}</div>
          </article>
        ))}
      </section>

      {/* ─── System Details & CTA Footer ─── */}
      <section className="system-details-card">
        <div className="system-details-head">
          <div>
            <span className="overview-card-tag">SYSTEM ARCHITECTURE</span>
            <h2>Operational Specifications</h2>
          </div>
          <button type="button" className="secondary-cta-btn" onClick={() => onNavigate('/workspace')}>
            Go to Workspace (/workspace)
          </button>
        </div>

        <div className="specs-grid">
          {systemSpecs.map((spec) => (
            <div className="spec-item" key={spec.label}>
              <span className="spec-label">{spec.label}</span>
              <strong className="spec-value">{spec.value}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
