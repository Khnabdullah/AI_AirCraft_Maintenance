import { useCallback, useEffect, useMemo, useState } from 'react';
import { getMaintenanceRecommendation, healthCheck, uploadAnalyticsFile } from './api/client';
import PanelCard from './components/PanelCard';
import OverviewPage from './pages/OverviewPage';

const FALLBACK_DECISION_MESSAGE =
  'Maintenance recommendation warning or error occurred — check backend logs or retry.';

function extractText(val) {
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return val.map(extractText).filter(Boolean).join(', ');
  if (typeof val === 'object') {
    const candidate =
      val.message ||
      val.detail ||
      val.reason ||
      val.error ||
      val.ui_statement ||
      val.summary ||
      val.description;
    if (candidate) return extractText(candidate);
    const entries = Object.entries(val).filter(([, v]) => v !== null && v !== undefined && v !== '');
    return entries.length > 0 ? JSON.stringify(val) : '';
  }
  return '';
}

function normalizeFlightDecision(rawDecision, safeForNextFlight, summaryError) {
  if (summaryError) {
    return {
      canFlyNow: false,
      title: 'RECOMMENDATION ERROR',
      subtitle: '',
      statement: extractText(summaryError) || FALLBACK_DECISION_MESSAGE,
      rationale: '',
    };
  }

  if (rawDecision === undefined || rawDecision === null) {
    if (typeof safeForNextFlight === 'boolean') {
      return {
        canFlyNow: safeForNextFlight,
        title: safeForNextFlight ? 'SAFE FOR NEXT FLIGHT' : 'GROUND AIRCRAFT',
        subtitle: '',
        statement: safeForNextFlight
          ? 'Aircraft cleared for next flight.'
          : FALLBACK_DECISION_MESSAGE,
        rationale: '',
      };
    }
    return null;
  }

  if (typeof rawDecision === 'string') {
    const canFlyNow = typeof safeForNextFlight === 'boolean' ? safeForNextFlight : false;
    return {
      canFlyNow,
      title: canFlyNow ? 'SAFE FOR NEXT FLIGHT' : 'GROUND AIRCRAFT',
      subtitle: '',
      statement: rawDecision.trim() || FALLBACK_DECISION_MESSAGE,
      rationale: '',
    };
  }

  if (typeof rawDecision === 'object') {
    if (Object.keys(rawDecision).length === 0 && typeof safeForNextFlight !== 'boolean') {
      return null;
    }
    const canFlyNow =
      typeof rawDecision.can_fly_now === 'boolean'
        ? rawDecision.can_fly_now
        : typeof safeForNextFlight === 'boolean'
          ? safeForNextFlight
          : false;
    const rawTitle =
      rawDecision.decision ||
      rawDecision.status ||
      rawDecision.title ||
      (canFlyNow ? 'SAFE FOR NEXT FLIGHT' : 'GROUND AIRCRAFT');
    const subtitle = extractText(
      rawDecision.required_before_next_flight || rawDecision.action_required || rawDecision.requirement
    );
    const statement =
      extractText(
        rawDecision.ui_statement ||
          rawDecision.message ||
          rawDecision.detail ||
          rawDecision.reason ||
          rawDecision.summary ||
          rawDecision.error ||
          rawDecision
      ) || FALLBACK_DECISION_MESSAGE;
    const rationale = extractText(rawDecision.decision_rationale || rawDecision.rationale);

    return {
      canFlyNow,
      title: String(rawTitle).replace(/_/g, ' ').trim(),
      subtitle,
      statement,
      rationale,
    };
  }

  return null;
}

function normalizeConfidence(rawConfidence) {
  if (!rawConfidence) return { display: 'N/A', pct: 0, rationale: '', missing: [] };
  if (typeof rawConfidence === 'string') {
    const upper = rawConfidence.trim().toUpperCase();
    const pct = upper === 'HIGH' ? 90 : upper === 'MEDIUM' ? 65 : upper === 'LOW' ? 35 : 0;
    return { display: rawConfidence.trim(), pct, rationale: '', missing: [] };
  }
  if (typeof rawConfidence === 'number') {
    const pct = rawConfidence <= 1 ? Math.round(rawConfidence * 100) : Math.round(rawConfidence);
    return { display: `${pct}%`, pct, rationale: '', missing: [] };
  }
  const score = rawConfidence.score;
  const pct = typeof score === 'number' ? Math.round(score <= 1 ? score * 100 : score) : 0;
  return {
    display: typeof score === 'number' ? `${pct}%` : extractText(rawConfidence.level || rawConfidence) || 'N/A',
    pct,
    rationale: extractText(rawConfidence.rationale),
    missing: Array.isArray(rawConfidence.missing_information) ? rawConfidence.missing_information : [],
  };
}

function normalizeRoute(pathname) {
  return pathname === '/workspace' ? '/workspace' : '/';
}

function App() {
  const [route, setRoute] = useState(() => normalizeRoute(window.location.pathname));
  const [excelFile, setExcelFile] = useState(null);
  const [manualFile, setManualFile] = useState(null);
  const [status, setStatus] = useState('Checking backend connection...');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState('');
  const [analyticsResult, setAnalyticsResult] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((targetPath) => {
    const nextRoute = normalizeRoute(targetPath);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const pingBackend = async () => {
      try {
        const result = await healthCheck();
        setStatus(`Backend online · ${result.service || 'API ready'}`);
      } catch (err) {
        setStatus('Backend offline. Start FastAPI on port 8000.');
        setError(err.message);
      }
    };

    pingBackend();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!excelFile) {
      setError('Please upload an Excel file first.');
      return;
    }

    setIsLoading(true);
    setLoadingPhase('analytics');
    setError('');
    setRecommendation(null);

    try {
      const response = await uploadAnalyticsFile(excelFile);
      const normalizedAnalytics = response?.summary
        ? response
        : {
          aircraft_id: response?.aircraft_id,
          summary: response,
        };
      setAnalyticsResult(normalizedAnalytics);
      setStatus(`Analytics ready for ${normalizedAnalytics.aircraft_id || 'selected aircraft'}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
      setLoadingPhase('');
    }
  };

  const handleRecommendation = async () => {
    if (!analyticsResult) {
      setError('Generate analytics first.');
      return;
    }

    setIsLoading(true);
    setLoadingPhase('ai');
    setError('');

    try {
      const payloadToSend = analyticsResult?.summary ?? analyticsResult;
      const response = await getMaintenanceRecommendation(payloadToSend);
      const normalizedReport = response?.report ?? response;
      setRecommendation({ ...response, report: normalizedReport });
      setStatus('AI maintenance recommendation generated');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
      setLoadingPhase('');
    }
  };

  const currentRecord = analyticsResult?.summary?.current_record;
  const historicalAnalysis = analyticsResult?.summary?.historical_analysis || [];

  const metrics = useMemo(() => {
    if (!analyticsResult?.summary) return [];

    const summary = analyticsResult.summary;
    const analysis = summary.historical_analysis || [];
    const riskSignal = analysis.find((item) => item.column === 'Risk_Score');
    const vibrationSignal = analysis.find((item) => item.column === 'Engine_Vibration');
    const rulSignal = analysis.find((item) => item.column === 'Remaining_Useful_Life');
    const record = summary.current_record || {};

    return [
      {
        icon: '✈',
        label: 'Aircraft',
        value: analyticsResult.aircraft_id || 'N/A',
        sub: record.Aircraft_Model || 'Unknown model',
        accent: 'cyan',
      },
      {
        icon: '⚙',
        label: 'Engine',
        value: record.Engine_Model || 'N/A',
        sub: `Airport: ${record.Airport_Code || 'N/A'}`,
        accent: 'blue',
      },
      {
        icon: '🔄',
        label: 'Flight Cycle',
        value: summary.latest_flight_cycle || 'N/A',
        sub: `${record.Flight_Hours || 0} flight hours logged`,
        accent: 'sky',
      },
      {
        icon: '🔧',
        label: 'Since Overhaul',
        value: record.Cycles_Since_Overhaul || 'N/A',
        sub: `Last maintenance: ${record.Last_Maintenance_Date || 'N/A'}`,
        accent: 'teal',
      },
      {
        icon: '⚠',
        label: 'Risk Score',
        value: riskSignal ? riskSignal.latest_value : 'N/A',
        sub: riskSignal ? `${riskSignal.change_percent > 0 ? '+' : ''}${riskSignal.change_percent.toFixed(1)}% vs history` : '',
        accent: riskSignal && riskSignal.latest_value > 70 ? 'red' : riskSignal && riskSignal.latest_value > 50 ? 'amber' : 'green',
      },
      {
        icon: '🛡',
        label: 'Remaining Life',
        value: rulSignal ? `${rulSignal.latest_value} cycles` : 'N/A',
        sub: rulSignal ? `${rulSignal.change_percent > 0 ? '+' : ''}${rulSignal.change_percent.toFixed(1)}% vs avg` : '',
        accent: rulSignal && rulSignal.latest_value < 30 ? 'red' : rulSignal && rulSignal.latest_value < 50 ? 'amber' : 'green',
      },
      {
        icon: '📳',
        label: 'Vibration',
        value: vibrationSignal ? `${vibrationSignal.latest_value} mm/s` : 'N/A',
        sub: vibrationSignal ? vibrationSignal.trend_direction : '',
        accent: vibrationSignal && vibrationSignal.trend_direction === 'INCREASING' ? 'orange' : 'teal',
      },
      {
        icon: '📊',
        label: 'Signals',
        value: historicalAnalysis.length,
        sub: `Window: ${analyticsResult.summary.historical_window_size || 10} cycles`,
        accent: 'violet',
      },
      {
        icon: '🌡',
        label: 'Ambient',
        value: `${currentRecord?.Ambient_Temperature?.toFixed(1) || 'N/A'}°C`,
        sub: `Humidity: ${currentRecord?.Humidity || 'N/A'}%`,
        accent: 'sky',
      },
    ];
  }, [analyticsResult, currentRecord, historicalAnalysis.length]);

  const engineGauges = useMemo(() => {
    if (!currentRecord) return [];
    return [
      { label: 'Engine Temp', value: currentRecord.Engine_Temperature, unit: '°C', max: 900, warn: 750 },
      { label: 'EGT', value: currentRecord.Exhaust_Gas_Temperature, unit: '°C', max: 850, warn: 700 },
      { label: 'Oil Temp', value: currentRecord.Oil_Temperature, unit: '°C', max: 150, warn: 110 },
      { label: 'Oil Pressure', value: currentRecord.Oil_Pressure, unit: 'psi', max: 65, warn: 45 },
      { label: 'Engine RPM', value: currentRecord.Engine_RPM, unit: 'RPM', max: 12000, warn: 10500 },
      { label: 'Fuel Flow', value: currentRecord.Fuel_Flow, unit: 'kg/h', max: 3200, warn: 2800 },
      { label: 'Compressor', value: currentRecord.Compressor_Pressure, unit: 'psi', max: 55, warn: 48 },
      { label: 'Hydraulic', value: currentRecord.Hydraulic_Pressure, unit: 'psi', max: 3500, warn: 3200 },
    ];
  }, [currentRecord]);

  const recommendationSummary = recommendation?.report || null;
  const flightDecisionBanner = useMemo(
    () =>
      recommendationSummary
        ? normalizeFlightDecision(
            recommendationSummary.final_flight_decision,
            recommendationSummary.safe_for_next_flight,
            recommendationSummary.error || recommendationSummary.detail
          )
        : null,
    [recommendationSummary]
  );
  const confidenceInfo = useMemo(
    () => normalizeConfidence(recommendationSummary?.confidence),
    [recommendationSummary]
  );

  const getGaugeLevel = (value, warn, max) => {
    const pct = (value / max) * 100;
    if (value >= warn) return 'level-warn';
    if (pct > 85) return 'level-danger';
    return 'level-ok';
  };

  const getTrendArrow = (direction) => {
    switch (direction) {
      case 'INCREASING': return '↑';
      case 'DECREASING': return '↓';
      case 'STABLE': return '→';
      default: return '·';
    }
  };

  const getHealthBadgeClass = (statusValue) => {
    const upper = statusValue?.toUpperCase() || '';
    if (upper.includes('CRITICAL') || upper.includes('ALERT')) return 'critical';
    if (upper.includes('OK') || upper.includes('NORMAL')) return 'ok';
    return 'monitor';
  };

  const getRiskBadgeClass = (level) => {
    const upper = level?.toUpperCase() || '';
    if (upper.includes('HIGH') || upper.includes('CRITICAL')) return 'risk-high';
    if (upper.includes('LOW')) return 'risk-low';
    return 'risk-medium';
  };

  const isOffline = status.toLowerCase().includes('offline');

  return (
    <div className="app-shell">
      {/* ─── Pill-Style Navigation Header (ref_image_1 & ref_image_2) ─── */}
      <header className="topbar">
        <a
          href="/"
          className="brand-block"
          onClick={(event) => {
            event.preventDefault();
            navigate('/');
          }}
        >
          <div className="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="32" height="32">
              <circle cx="18" cy="18" r="16" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.5" />
              <path d="M18 8 L21.5 16.5 L29 19.5 L21.5 21.5 L19.5 28 L18 24.5 L16.5 28 L14.5 21.5 L7 19.5 L14.5 16.5 Z" fill="#041b4d" />
            </svg>
          </div>
          <div className="brand-copy">
            <span className="title-aero">Aero</span>
            <span className="title-care">Care</span>
          </div>
        </a>

        <nav className="pill-nav" aria-label="Primary navigation">
          <a
            href="/"
            className={`pill-nav-link ${route === '/' ? 'is-active' : ''}`}
            aria-current={route === '/' ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault();
              navigate('/');
            }}
          >
            Overview
          </a>
          <a
            href="/workspace"
            className={`pill-nav-link ${route === '/workspace' ? 'is-active' : ''}`}
            aria-current={route === '/workspace' ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault();
              navigate('/workspace');
            }}
          >
            Maintenance Workspace
          </a>
        </nav>

        <div className={`status-pill ${isOffline ? 'is-offline' : 'is-online'}`}>
          <span className="status-dot" />
          <span>{status}</span>
        </div>
      </header>

      {route === '/' ? (
        <OverviewPage
          onNavigate={navigate}
          status={status}
          isOffline={isOffline}
          analyticsReady={Boolean(analyticsResult)}
        />
      ) : (
        <div className="workspace-page">
          <div className="workspace-banner">
            <div>
              <span className="hero-kicker dark">MAINTENANCE WORKSPACE</span>
              <h2>Post-Landing Telemetry &amp; AI Inspection</h2>
            </div>
            <button type="button" className="secondary-cta-btn" onClick={() => navigate('/')}>
              ← Back to Overview
            </button>
          </div>

          <section className="mission-control-grid">
            <PanelCard
              title="1. Flight Data Upload"
              subtitle="Upload the landed-flight telemetry export and begin engineering review."
              accent="cyan"
            >
              <form onSubmit={handleSubmit} className="upload-form">
                <label className="file-field">
                  <span className="field-label">Engineering Excel (.xlsx)</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={(event) => setExcelFile(event.target.files?.[0] || null)}
                  />
                  {excelFile ? <span className="file-chip">{excelFile.name}</span> : null}
                </label>

                <p className="helper-text compact">
                  Compares the latest landed-flight telemetry with the historical baseline to reveal current aircraft condition.
                </p>

                <button type="submit" className="primary-btn" disabled={isLoading}>
                  {isLoading && loadingPhase === 'analytics' ? 'Analyzing telemetry...' : 'Generate Engineering Analytics'}
                </button>
              </form>
            </PanelCard>

            <PanelCard
              title="2. Maintenance Guidance"
              subtitle="Use the analytics output and aviation manual for AI action guidance."
              accent="ai"
            >
              <div className="upload-form">
                <label className="file-field">
                  <span className="field-label">Maintenance PDF (.pdf)</span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(event) => setManualFile(event.target.files?.[0] || null)}
                  />
                </label>

                <p className="helper-text compact">
                  {manualFile ? `Manual loaded: ${manualFile.name}` : 'The PDF enriches the AI recommendation with manual-specific guidance.'}
                </p>

                <button
                  className="primary-btn wide ai-btn"
                  onClick={handleRecommendation}
                  disabled={isLoading || !analyticsResult}
                >
                  {isLoading && loadingPhase === 'ai' ? 'AI is analyzing...' : 'Generate AI Recommendation'}
                </button>
              </div>
            </PanelCard>
          </section>

          {error ? <div className="error-box" role="alert">⚠ {error}</div> : null}

          {metrics.length > 0 ? (
            <section className="metric-row" aria-label="Aircraft telemetry summary">
              {metrics.map((metric) => (
                <div className={`metric-card ${metric.accent}`} key={metric.label}>
                  <div className="metric-top">
                    <span className="metric-label">{metric.label}</span>
                    <span className="metric-icon">{metric.icon}</span>
                  </div>
                  <strong className="metric-value">{metric.value}</strong>
                  <small className="metric-sub">{metric.sub}</small>
                </div>
              ))}
            </section>
          ) : null}

          <main className="main-content">
            <div className="split-view">
              {/* ─── Engineering Analytics ─── */}
              <PanelCard
                title="Engineering Analytics"
                subtitle="Operational health derived from the uploaded aircraft dataset"
                accent="cyan"
                badge={analyticsResult ? <span className="panel-badge">{historicalAnalysis.length} Signals</span> : null}
              >
                {isLoading && loadingPhase === 'analytics' ? (
                  <div className="loading-overlay">
                    <div className="loading-spinner" />
                    <span className="loading-text">Processing telemetry data...</span>
                  </div>
                ) : analyticsResult ? (
                  <div className="analytics-panel">
                    <div className="aircraft-header">
                      <div className="aircraft-avatar">✈</div>
                      <div className="aircraft-info">
                        <h4>{analyticsResult.aircraft_id} — {currentRecord?.Aircraft_Model || 'Unknown'}</h4>
                        <div className="aircraft-meta">
                          <span>Engine: {currentRecord?.Engine_Model || 'N/A'}</span>
                          <span>Station: {currentRecord?.Airport_Code || 'N/A'}</span>
                          <span>Cycle: {analyticsResult.summary.latest_flight_cycle}</span>
                        </div>
                      </div>
                    </div>

                    <div className="gauge-grid">
                      {engineGauges.map((gauge) => {
                        const pct = Math.min(((gauge.value || 0) / gauge.max) * 100, 100);
                        const level = getGaugeLevel(gauge.value || 0, gauge.warn, gauge.max);
                        return (
                          <div className="gauge-card" key={gauge.label}>
                            <div className="gauge-head">
                              <span className="gauge-label">{gauge.label}</span>
                              <span className="gauge-pct">{Math.round(pct)}%</span>
                            </div>
                            <div className="gauge-value-row">
                              <span className="gauge-value">{gauge.value?.toLocaleString() || 'N/A'}</span>
                              <span className="gauge-unit">{gauge.unit}</span>
                            </div>
                            <div className="gauge-bar-track">
                              <div className={`gauge-bar-fill ${level}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="signal-list">
                      <div className="signal-list-header">
                        <h4>Signal Trends</h4>
                        <span className="signal-count">{historicalAnalysis.length} parameters</span>
                      </div>
                      <div className="signal-row signal-head-row">
                        <span>Parameter</span>
                        <span className="num-col">Current</span>
                        <span className="num-col">Change</span>
                        <span>Trend</span>
                      </div>
                      {historicalAnalysis.map((item) => (
                        <div key={item.column} className="signal-row">
                          <span className="signal-name">{item.column.replace(/_/g, ' ')}</span>
                          <span className="signal-value num-col">{item.latest_value.toLocaleString()}</span>
                          <span className={`signal-change num-col ${item.change_percent >= 0 ? 'positive' : 'negative'}`}>
                            {item.change_percent > 0 ? '+' : ''}{item.change_percent.toFixed(1)}%
                          </span>
                          <span className={`trend-badge ${item.trend_direction.toLowerCase()}`}>
                            <span className="trend-arrow">{getTrendArrow(item.trend_direction)}</span>
                            {item.trend_direction}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="empty-state">
                    <span className="empty-state-icon">📊</span>
                    <p>Upload the Excel file and generate engineering analytics to view the aircraft health dashboard.</p>
                  </div>
                )}
              </PanelCard>

              {/* ─── AI Maintenance Recommendation ─── */}
              <PanelCard
                title="AI Maintenance Recommendation"
                subtitle="Intelligent guidance generated from analytics & maintenance manual"
                accent="ai"
                badge={<span className="panel-badge ai-badge">AI Powered</span>}
              >
                {isLoading && loadingPhase === 'ai' ? (
                  <div className="loading-overlay">
                    <div className="loading-spinner" />
                    <span className="loading-text">AI is analyzing aircraft health...</span>
                  </div>
                ) : recommendationSummary ? (
                  <div className="recommendation-panel">
                    <div className="ai-header">
                      <div className="ai-brain-icon">⚙</div>
                      <div className="ai-header-copy">
                        <span className="ai-label">AI Analysis</span>
                        <span className="ai-sub">
                          {[recommendationSummary.aircraft, recommendationSummary.aircraft_model || recommendationSummary.model]
                            .filter(Boolean)
                            .join(' · ') || 'Aircraft Assessment'}
                        </span>
                      </div>
                    </div>

                    {(recommendationSummary.health_status ||
                      recommendationSummary.risk_level ||
                      typeof recommendationSummary.safe_for_next_flight === 'boolean') && (
                      <div className="status-banner">
                        {recommendationSummary.health_status ? (
                          <span className={`status-badge ${getHealthBadgeClass(recommendationSummary.health_status)}`}>
                            <span className="badge-dot" />
                            {recommendationSummary.health_status}
                          </span>
                        ) : null}
                        {recommendationSummary.risk_level ? (
                          <span className={`status-badge ${getRiskBadgeClass(recommendationSummary.risk_level)}`}>
                            <span className="badge-dot" />
                            {recommendationSummary.risk_level} RISK
                          </span>
                        ) : null}
                        {typeof recommendationSummary.safe_for_next_flight === 'boolean' ? (
                          <span className={`status-badge ${recommendationSummary.safe_for_next_flight ? 'ok' : 'critical'}`}>
                            <span className="badge-dot" />
                            {recommendationSummary.safe_for_next_flight ? 'SAFE FOR FLIGHT' : 'GROUND AIRCRAFT'}
                          </span>
                        ) : null}
                      </div>
                    )}

                    {recommendationSummary.overall_summary && (
                      <div className="overall-summary">
                        <p>{extractText(recommendationSummary.overall_summary)}</p>
                      </div>
                    )}

                    {flightDecisionBanner && (
                      <div className={`flight-decision ${flightDecisionBanner.canFlyNow ? 'is-fly' : 'is-ground'}`}>
                        <div className="decision-header">
                          <div className={`decision-icon ${flightDecisionBanner.canFlyNow ? 'fly' : 'ground'}`}>
                            {flightDecisionBanner.canFlyNow ? '✓' : '✕'}
                          </div>
                          <div>
                            <div className="decision-title">{flightDecisionBanner.title}</div>
                            {flightDecisionBanner.subtitle ? (
                              <div className="decision-subtitle">{flightDecisionBanner.subtitle}</div>
                            ) : null}
                          </div>
                        </div>
                        <div className="decision-statement">{flightDecisionBanner.statement}</div>
                        {flightDecisionBanner.rationale ? (
                          <div className="decision-rationale">
                            <strong>Rationale:</strong> {flightDecisionBanner.rationale}
                          </div>
                        ) : null}
                      </div>
                    )}

                    {Array.isArray(recommendationSummary.threshold_violations) &&
                      recommendationSummary.threshold_violations.length > 0 && (
                        <div className="violations-section">
                          <h4>Threshold Violations</h4>
                          {recommendationSummary.threshold_violations.map((v, i) => {
                            const observed = extractText(v.observed_value ?? v.recorded_value ?? v.value);
                            const threshold = extractText(
                              v.manual_threshold ?? v.critical_band ?? v.warning_band ?? v.normal_band ?? v.threshold ?? v.limit
                            );
                            const severity = extractText(v.severity ?? v.status);
                            const explanation = extractText(v.explanation ?? v.detail ?? v.message);
                            return (
                              <div className="violation-card" key={i}>
                                <div className="violation-header">
                                  <span className="violation-param">{(v.parameter || 'Parameter').replace(/_/g, ' ')}</span>
                                  {severity ? <span className="violation-severity">{severity}</span> : null}
                                </div>
                                {(observed || threshold) && (
                                  <div className="violation-values">
                                    {observed ? (
                                      <div className="violation-val">
                                        <label>Observed</label>
                                        <span className="val-danger">{observed}</span>
                                      </div>
                                    ) : null}
                                    {threshold ? (
                                      <div className="violation-val">
                                        <label>Threshold</label>
                                        <span>{threshold}</span>
                                      </div>
                                    ) : null}
                                  </div>
                                )}
                                {explanation ? <div className="violation-explanation">{explanation}</div> : null}
                                {v.manual_reference ? <span className="manual-ref">Manual Ref: {v.manual_reference}</span> : null}
                              </div>
                            );
                          })}
                        </div>
                      )}

                    {recommendationSummary.root_cause && (
                      <div className="root-cause-card">
                        <h4>Root Cause Analysis</h4>
                        {typeof recommendationSummary.root_cause === 'string' ? (
                          <div className="cause-title">{recommendationSummary.root_cause}</div>
                        ) : (
                          <>
                            <div className="cause-title">
                              {extractText(recommendationSummary.root_cause.most_likely_cause || recommendationSummary.root_cause)}
                            </div>
                            {Array.isArray(recommendationSummary.root_cause.supporting_evidence) &&
                              recommendationSummary.root_cause.supporting_evidence.length > 0 && (
                                <ul className="evidence-list">
                                  {recommendationSummary.root_cause.supporting_evidence.map((e, i) => (
                                    <li key={i}>{extractText(e)}</li>
                                  ))}
                                </ul>
                              )}
                            {recommendationSummary.root_cause.manual_reference ? (
                              <span className="manual-ref">Manual Ref: {recommendationSummary.root_cause.manual_reference}</span>
                            ) : null}
                          </>
                        )}
                      </div>
                    )}

                    {Array.isArray(recommendationSummary.maintenance_actions) &&
                      recommendationSummary.maintenance_actions.length > 0 && (
                        <div className="actions-list">
                          <h4>Maintenance Actions</h4>
                          {recommendationSummary.maintenance_actions.map((action, i) => {
                            const isObj = action && typeof action === 'object';
                            const priority = isObj && action.priority != null ? `P${action.priority}` : `${i + 1}`;
                            const actionText = isObj ? extractText(action.action || action.task || action) : extractText(action);
                            const actionReason = isObj ? extractText(action.reason || action.detail) : '';
                            return (
                              <div className="action-item" key={i}>
                                <div className="action-priority">{priority}</div>
                                <div className="action-content">
                                  <div className="action-text">{actionText}</div>
                                  {actionReason ? <div className="action-reason">{actionReason}</div> : null}
                                  {isObj && action.manual_reference ? (
                                    <span className="manual-ref">Manual Ref: {action.manual_reference}</span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                    {Array.isArray(recommendationSummary.inspection_checklist) &&
                      recommendationSummary.inspection_checklist.length > 0 && (
                        <div className="checklist-section">
                          <h4>Inspection Checklist</h4>
                          {recommendationSummary.inspection_checklist.map((item, i) => {
                            const isObj = item && typeof item === 'object';
                            const step = isObj && item.step != null ? item.step : i + 1;
                            const title = isObj ? extractText(item.inspection_item || item.item || item) : extractText(item);
                            const criteria = isObj ? extractText(item.acceptance_criteria || item.criteria) : '';
                            return (
                              <div className="checklist-item" key={i}>
                                <div className="checklist-step">{step}</div>
                                <div className="checklist-content">
                                  <div className="check-title">{title}</div>
                                  {criteria ? <div className="check-criteria">✓ {criteria}</div> : null}
                                  {isObj && item.manual_reference ? (
                                    <span className="manual-ref">Manual Ref: {item.manual_reference}</span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                    <div className="info-row">
                      <div className="info-card">
                        <span className="info-label">AI Confidence</span>
                        <span className="info-value confidence-value">{confidenceInfo.display}</span>
                        <div className="confidence-bar-track">
                          <div className="confidence-bar-fill" style={{ width: `${confidenceInfo.pct}%` }} />
                        </div>
                        {confidenceInfo.rationale ? <span className="info-sub">{confidenceInfo.rationale}</span> : null}
                      </div>
                      <div className="info-card">
                        <span className="info-label">Work Order Type</span>
                        <span className="info-value workorder-value">
                          {recommendationSummary.work_order?.work_order_type ||
                            recommendationSummary.work_order?.Inspection_Type ||
                            'N/A'}
                        </span>
                        <span className="info-sub">
                          {recommendationSummary.work_order?.priority
                            ? `Priority: ${recommendationSummary.work_order.priority}`
                            : recommendationSummary.work_order?.Maintenance_Code || ''}
                        </span>
                        <span className="info-sub">
                          {recommendationSummary.work_order?.estimated_maintenance_category || ''}
                        </span>
                      </div>
                    </div>

                    {recommendationSummary.work_order && typeof recommendationSummary.work_order === 'object' && (
                      <div className="work-order-card">
                        <h4>
                          Work Order
                          {recommendationSummary.work_order.title || recommendationSummary.work_order.Inspection_Type
                            ? ` — ${recommendationSummary.work_order.title || recommendationSummary.work_order.Inspection_Type}`
                            : ''}
                        </h4>
                        <div className="wo-meta">
                          <div className="wo-meta-item">
                            <label>Aircraft</label>
                            <span>
                              {recommendationSummary.work_order.aircraft_id || recommendationSummary.aircraft || 'N/A'}
                            </span>
                          </div>
                          <div className="wo-meta-item">
                            <label>Category / Code</label>
                            <span>
                              {recommendationSummary.work_order.estimated_maintenance_category ||
                                recommendationSummary.work_order.Maintenance_Code ||
                                'N/A'}
                            </span>
                          </div>
                        </div>

                        {Array.isArray(recommendationSummary.work_order.tasks) &&
                          recommendationSummary.work_order.tasks.length > 0 && (
                            <ul className="wo-tasks">
                              {recommendationSummary.work_order.tasks.map((task, i) => (
                                <li key={i}>{extractText(task)}</li>
                              ))}
                            </ul>
                          )}

                        {(recommendationSummary.work_order.required_parts_or_tools ||
                          recommendationSummary.work_order.Required_Sign_Offs)?.length > 0 && (
                          <div className="wo-parts">
                            {(
                              recommendationSummary.work_order.required_parts_or_tools ||
                              recommendationSummary.work_order.Required_Sign_Offs
                            ).map((part, i) => (
                              <span className="wo-part-tag" key={i}>{extractText(part)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {confidenceInfo.missing.length > 0 && (
                      <div className="missing-info-box">
                        <h4>Missing Information</h4>
                        <ul>
                          {confidenceInfo.missing.map((info, i) => (
                            <li key={i}>{extractText(info)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="empty-state">
                    <span className="empty-state-icon">🧠</span>
                    <p>Generate the AI recommendation to view the intelligent maintenance decision board.</p>
                  </div>
                )}
              </PanelCard>
            </div>
          </main>
        </div>
      )}
    </div>
  );
}

export default App;
