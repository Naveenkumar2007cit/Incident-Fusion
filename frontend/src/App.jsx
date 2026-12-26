import React, { useState, useEffect, Suspense, lazy } from "react";
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Radio,
  FileText,
  Check,
  X,
  RefreshCw,
  Play,
  PhoneCall,
  History,
  MapPin,
  LayoutDashboard,
  PlusCircle,
} from "lucide-react";

const IncidentMap = lazy(() => import("./components/IncidentMap"));
import { MorphingCursor } from "./components/effects/morphing-cursor";
import { HalftoneTide } from "./components/effects/halftone-tide";
import { MeteorShower } from "./components/effects/meteor-shower";
const API_BASE = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api`;

const STATUS_BADGE = {
  Supported: "badge bg-success-subtle text-success fw-semibold",
  Disputed: "badge bg-danger-subtle text-danger fw-semibold",
  Unverified: "badge bg-warning-subtle text-warning fw-semibold",
  "Responder-confirmed": "badge bg-primary-subtle text-primary fw-semibold",
};

const EVOLUTION_BADGE = {
  New: "badge bg-secondary-subtle text-secondary",
  Updated: "badge bg-info-subtle text-info",
  Escalated: "badge bg-danger text-white",
  Resolved: "badge bg-success text-white",
};

export default function App() {
  const [summary, setSummary] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showNewReport, setShowNewReport] = useState(false);
  const [newReport, setNewReport] = useState({
    source_id: "CALLER_NEW",
    source_type: "eyewitness",
    source_channel: "112_voice_call",
    original_language: "en",
    original_text: "",
    latitude: 12.7852,
    longitude: 79.9851,
    transcription_confidence: 0.92,
    forwarded_from: "",
  });
  const [respCat, setRespCat] = useState("vehicle_type");
  const [respVal, setRespVal] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [screen, setScreen] = useState("dashboard"); // dashboard | evidence | audit | comparison
  const [is3dMap, setIs3dMap] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fetchAll = async (keepSelected = true) => {
    try {
      const [sumRes, incRes, revRes] = await Promise.all([
        fetch(`${API_BASE}/dashboard/summary`),
        fetch(`${API_BASE}/incidents`),
        fetch(`${API_BASE}/reports/review-queue`),
      ]);
      const sumData = await sumRes.json();
      const incData = await incRes.json();
      const revData = await revRes.json();

      setSummary(sumData);
      setIncidents(incData);
      setReviewQueue(revData);

      const targetId =
        keepSelected && selectedId && incData.some((i) => i.id === selectedId)
          ? selectedId
          : incData[0]?.id || null;
      setSelectedId(targetId);

      if (targetId) {
        const detRes = await fetch(`${API_BASE}/incidents/${targetId}`);
        setDetail(await detRes.json());
      } else {
        setDetail(null);
      }
      setError("");
    } catch {
      setError("Backend not reachable on http://127.0.0.1:8000. Start FastAPI first.");
    }
  };

  useEffect(() => {
    const initLoad = async () => {
      try {
        const res = await fetch(`${API_BASE}/incidents`);
        const data = await res.json();
        if (Array.isArray(data) && data.length === 0) {
          await fetch(`${API_BASE}/demo/load`, { method: "POST" });
        }
      } catch {
        // handled by fetchAll
      }
      fetchAll(false);
    };
    initLoad();
  }, []);

  const selectIncident = async (id) => {
    setSelectedId(id);
    const res = await fetch(`${API_BASE}/incidents/${id}`);
    setDetail(await res.json());
  };

  const handleLoadDemo = async () => {
    setLoading(true);
    await fetch(`${API_BASE}/demo/load`, { method: "POST" });
    await fetchAll(false);
    setLoading(false);
  };

  const handleReset = async () => {
    setLoading(true);
    await fetch(`${API_BASE}/demo/reset`, { method: "POST" });
    await fetchAll(false);
    setLoading(false);
  };

  const handleAdvisoryDecision = async (advId, decision) => {
    await fetch(`${API_BASE}/advisories/${advId}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        approved_by: "DISPATCHER_01",
        decision_note:
          decision === "approved"
            ? "Authorized by dispatcher after evidence review."
            : "Rejected by dispatcher.",
      }),
    });
    await fetchAll(true);
    showToast(`Advisory ${decision} by DISPATCHER_01`);
  };

  const handleResponderConfirm = async (category, confirmedValue) => {
    if (!selectedId) return;
    await fetch(`${API_BASE}/incidents/${selectedId}/responder-confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responder_id: "RESPONDER_UNIT_12",
        category,
        confirmed_value: confirmedValue,
        note: `On-scene unit confirmed ${category} = ${confirmedValue}.`,
      }),
    });
    await fetchAll(true);
    showToast(`Advisory ${decision} by DISPATCHER_01`);
  };

  const handleSubmitNewReport = async (e) => {
    e.preventDefault();
    if (!newReport.original_text.trim()) return;
    setLoading(true);
    await fetch(`${API_BASE}/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newReport,
        forwarded_from: newReport.forwarded_from.trim() || null,
      }),
    });
    setNewReport({ ...newReport, original_text: "", forwarded_from: "" });
    setShowNewReport(false);
    await fetchAll(true);
    setLoading(false);
    showToast("New report ingested & analyzed");
  };

  return (
    <div
      className="page-wrapper"
      id="main-wrapper"
      data-layout="vertical"
      data-navbarbg="skin6"
      data-sidebartype="full"
      data-sidebar-position="fixed"
      data-header-position="fixed"
    >
      <a
        href="#main-content"
        className="visually-hidden-focusable btn btn-primary position-absolute m-2"
      >
        Skip to main content
      </a>
      {/* Modernize Left Sidebar */}
      <aside className="left-sidebar">
        <div>
          <div className="brand-logo d-flex align-items-center justify-content-between px-4 py-3 border-bottom">
            <div className="d-flex align-items-center gap-2">
              <ShieldAlert className="text-primary" size={26} />
              <span className="fw-bolder fs-5 text-dark">
                Incident <span className="text-primary">Fusion</span>
              </span>
            </div>
          </div>

          <nav className="sidebar-nav scroll-sidebar p-3" data-simplebar="">
            <ul id="sidebarnav" className="list-unstyled">
              <li className="nav-small-cap text-uppercase text-muted fs-2 fw-semibold mb-2">
                Command Center
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => { setScreen("dashboard"); setActiveTab("overview"); }}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "dashboard" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <LayoutDashboard size={18} />
                  <span>Operations Dashboard</span>
                </button>
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => setScreen("map")}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "map" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <MapPin size={18} />
                  <span>Live Map &amp; GIS</span>
                </button>
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => setScreen("evidence")}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "evidence" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <Radio size={18} />
                  <span>Evidence &amp; Reports</span>
                </button>
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => setScreen("advisories")}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "advisories" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <AlertTriangle size={18} />
                  <span>Resource Advisories</span>
                </button>
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => setScreen("audit")}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "audit" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <History size={18} />
                  <span>Audit &amp; Review Queue</span>
                </button>
              </li>
              <li className="sidebar-item mb-1">
                <button
                  onClick={() => { setScreen("comparison"); setActiveTab("comparison"); }}
                  className={`sidebar-link w-100 border-0 d-flex align-items-center gap-2 px-3 py-2 rounded text-start ${
                    screen === "comparison" ? "bg-primary text-white" : "bg-transparent text-dark"
                  }`}
                >
                  <FileText size={18} />
                  <span>LLM vs IncidentFusion</span>
                </button>
              </li>
              <li className="sidebar-item mb-3">
                <button
                  onClick={() => setShowNewReport(!showNewReport)}
                  className="btn btn-outline-primary w-100 d-flex align-items-center gap-2 justify-content-center mt-2"
                >
                  <PlusCircle size={16} />
                  <span>Submit Live Report</span>
                </button>
              </li>

              <li className="nav-small-cap text-uppercase text-muted fs-2 fw-semibold mt-3 mb-2">
                Active Incidents ({incidents.length})
              </li>
              {incidents.map((inc) => (
                <li key={inc.id} className="sidebar-item mb-2">
                  <button
                    onClick={() => selectIncident(inc.id)}
                    className={`w-100 text-start p-2 rounded border ${
                      selectedId === inc.id
                        ? "bg-primary-subtle border-primary text-primary fw-semibold"
                        : "bg-light border-light-subtle text-dark"
                    }`}
                  >
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="fs-3">{inc.id}</span>
                      <span className="badge bg-dark text-white">{inc.report_count}</span>
                    </div>
                    <div className="fs-2 text-muted text-truncate">{inc.location}</div>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </aside>

      {/* Main Body Wrapper */}
      <div className="body-wrapper">
        {/* Main Content */}
        <MeteorShower count={14} speed={0.6} tail={140} size={1.5} color="var(--gis-primary, #176B5B)" headColor="var(--gis-info, #2B6CB0)" className="min-h-screen">
        <MorphingCursor color="var(--gis-primary, #176B5B)" labelColor="#FFFFFF" size={38} lag={0.12} labelSize={96}>
        <main id="main-content" className="container-fluid py-4">
          {/* Colored Top Banner (in-flow, never hides KPI numbers) */}
          <div
            className="rounded-3 p-4 mb-4 text-white d-flex flex-wrap justify-content-between align-items-center gap-3"
            style={{ background: "linear-gradient(135deg, #176B5B 0%, #0E473C 100%)" }}
          >
            <div>
              <h4 className="mb-1 fw-bold text-white">
                Incident Fusion — Road Incident Intelligence
              </h4>
              <p className="mb-0 fs-3" style={{ color: "#E2F1EE" }}>
                From Conflicting Reports to Clearer Emergency Decisions • Synthetic Prototype
              </p>
            </div>
            <div className="d-flex gap-2 align-items-center flex-wrap">
              <button
                onClick={() => setCmdOpen(true)}
                className="btn btn-light btn-sm d-flex align-items-center gap-2"
                title="Open Command Palette (Ctrl+K)"
              >
                <span>Command</span>
                <kbd className="if-kbd">Ctrl+K</kbd>
              </button>
              <button
                onClick={handleLoadDemo}
                disabled={loading}
                className="btn btn-light btn-sm fw-semibold d-flex align-items-center gap-2"
              >
                <Play size={15} />
                Load 15-Report Demo
              </button>
              <button
                onClick={handleReset}
                disabled={loading}
                className="btn btn-outline-light btn-sm d-flex align-items-center gap-2"
              >
                <RefreshCw size={15} />
                Reset
              </button>
            </div>
          </div>
          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          {/* Live Report Ingestion Form */}
          {showNewReport && (
            <div className="card border-primary mb-4">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="card-title fw-bold mb-0 text-primary">
                    Ingest New Incident Report (Live Pipeline)
                  </h5>
                  <button
                    type="button"
                    onClick={() => setShowNewReport(false)}
                    className="btn btn-sm btn-light"
                  >
                    Close
                  </button>
                </div>
                <form onSubmit={handleSubmitNewReport} className="row g-3">
                  <div className="col-md-3">
                    <input
                      className="form-control form-control-sm"
                      placeholder="Source ID (e.g. CALLER_401)"
                      value={newReport.source_id}
                      onChange={(e) => setNewReport({ ...newReport, source_id: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <select
                      aria-label="Source Type"
                      className="form-select form-select-sm"
                      value={newReport.source_type}
                      onChange={(e) => setNewReport({ ...newReport, source_type: e.target.value })}
                    >
                      <option value="eyewitness">Eyewitness</option>
                      <option value="passing_motorist">Passing Motorist</option>
                      <option value="stopped_witness">Stopped Witness</option>
                      <option value="secondary_source">Secondary / Forwarded</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <select
                      aria-label="Language"
                      className="form-select form-select-sm"
                      value={newReport.original_language}
                      onChange={(e) => setNewReport({ ...newReport, original_language: e.target.value })}
                    >
                      <option value="en">English (en)</option>
                      <option value="ta">Tamil (ta)</option>
                      <option value="hi">Hindi (hi)</option>
                      <option value="ta-en">Code-mixed (ta-en)</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="1"
                      className="form-control form-control-sm"
                      placeholder="Confidence (0-1)"
                      value={newReport.transcription_confidence}
                      onChange={(e) =>
                        setNewReport({
                          ...newReport,
                          transcription_confidence: parseFloat(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <textarea
                      rows={2}
                      required
                      className="form-control form-control-sm"
                      placeholder="Enter report text (e.g., 'Overturned truck 400m north of toll plaza, 2 people trapped, engine smoke visible')"
                      value={newReport.original_text}
                      onChange={(e) => setNewReport({ ...newReport, original_text: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <input
                      type="number"
                      step="0.0001"
                      className="form-control form-control-sm"
                      placeholder="Latitude"
                      value={newReport.latitude}
                      onChange={(e) =>
                        setNewReport({ ...newReport, latitude: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </div>
                  <div className="col-md-3">
                    <input
                      type="number"
                      step="0.0001"
                      className="form-control form-control-sm"
                      placeholder="Longitude"
                      value={newReport.longitude}
                      onChange={(e) =>
                        setNewReport({ ...newReport, longitude: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </div>
                  <div className="col-md-4">
                    <input
                      className="form-control form-control-sm"
                      placeholder="Forwarded From Report ID (optional)"
                      value={newReport.forwarded_from}
                      onChange={(e) => setNewReport({ ...newReport, forwarded_from: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <button type="submit" disabled={loading} className="btn btn-success btn-sm w-100">
                      Ingest & Analyze
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* KPI Summary Row */}
          {summary && (
            <div className="row g-3 mb-4">
              <KpiCard title="Total Reports" value={summary.total_reports} color="primary" />
              <KpiCard title="Active Incidents" value={summary.active_incidents} color="info" />
              <KpiCard title="Disputed Claims" value={summary.disputed_claims} color="danger" />
              <KpiCard title="Emerging Hazards" value={summary.emerging_hazards} color="warning" />
              <KpiCard title="Flagged Spam" value={summary.flagged_spam} color="secondary" />
              <KpiCard title="Awaiting Audio" value={summary.awaiting_audio_verification} color="dark" />
            </div>
          )}

          {/* Tabbed Intelligence Workspace (my-library: 08-tabs & 13-comparison-table) */}
          <ul className="nav nav-pills mb-4 gap-2">
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === "overview" ? "active" : "bg-white border text-dark"}`}
                onClick={() => setActiveTab("overview")}
              >
                Overview & Live Map
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === "comparison" ? "active" : "bg-white border text-dark"}`}
                onClick={() => setActiveTab("comparison")}
              >
                Plain LLM vs IncidentFusion
              </button>
            </li>
          </ul>

          {activeTab === "comparison" && (
            <div className="card mb-4 if-fade-in">
              <div className="card-body">
                <h5 className="card-title fw-bold mb-3">
                  Why IncidentFusion? — Summarization Hides Contradictions, IncidentFusion Exposes Them
                </h5>
                <div className="table-responsive">
                  <table className="table table-bordered align-middle mb-0 fs-3">
                    <thead className="table-light">
                      <tr>
                        <th>Dimension</th>
                        <th>Plain LLM Summarizer</th>
                        <th className="text-primary">IncidentFusion 3.0</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-semibold">Conflicting Injury Counts (2 vs 5)</td>
                        <td className="text-danger">Averages to "3–4 injured", hiding low-confidence transcript</td>
                        <td className="text-success fw-semibold">Preserves both 2 and 5, marks Unverified, shows 42% ASR confidence</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Vehicle Disagreement (Truck vs Bus)</td>
                        <td className="text-danger">Picks one vehicle arbitrarily</td>
                        <td className="text-success fw-semibold">Flags as Disputed between comparable independent witnesses</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Forwarded WhatsApp / Repeated Calls</td>
                        <td className="text-danger">Counts 3 reports as 3 independent confirmations</td>
                        <td className="text-success fw-semibold">Marks R05 & R06 as Dependent on R01</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Emerging Engine Smoke</td>
                        <td className="text-danger">Confuses earlier "no fire" with later "smoke"</td>
                        <td className="text-success fw-semibold">Tracks Evolution = Escalated while Evidence = Unverified</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Screen: Live Map & GIS */}
          {screen === "map" && (
            <div className="card if-fade-in">
              <div className="card-body">
                <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                  <MapPin className="text-danger" size={18} />
                  Full-Screen Spatio-Temporal GIS Map (350m Cluster Radii)
                </h5>
                <Suspense fallback={<div className="p-5 text-center text-muted">Loading map...</div>}>
                  <IncidentMap incidents={incidents} selectedId={selectedId} onSelect={selectIncident} height="520px" />
                </Suspense>
              </div>
            </div>
          )}

          {/* Screen: Resource Advisories */}
          {screen === "advisories" && detail && (
            <div className="card if-fade-in">
              <div className="card-body">
                <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                  <AlertTriangle className="text-warning" size={18} />
                  Human-in-the-Loop Resource Advisories — {detail.incident.title}
                </h5>
                <div className="row g-3">
                  {detail.advisories.map((adv) => (
                    <div key={adv.id} className="col-md-6">
                      <div className="p-3 rounded border bg-light-subtle">
                        <div className="d-flex justify-content-between align-items-center">
                          <span className="fw-bold text-uppercase">{adv.advisory_type.replace(/_/g, " ")}</span>
                          <span className={`badge ${adv.approval_status === "approved" ? "bg-success" : adv.approval_status === "rejected" ? "bg-danger" : "bg-warning text-dark"}`}>
                            {adv.approval_status}
                          </span>
                        </div>
                        <p className="text-muted mt-2 mb-3">{adv.explanation}</p>
                        {adv.approval_status === "pending" && (
                          <div className="d-flex gap-2">
                            <button onClick={() => handleAdvisoryDecision(adv.id, "approved")} className="btn btn-success btn-sm flex-fill">Approve</button>
                            <button onClick={() => handleAdvisoryDecision(adv.id, "rejected")} className="btn btn-danger btn-sm flex-fill">Reject</button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Screen 2: Evidence & Reports */}
          {screen === "evidence" && detail && (
            <div className="row g-4 if-fade-in">
              <div className="col-12">
                <div className="card">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                      <Radio className="text-info" size={18} />
                      Evidence &amp; Source Independence — {detail.incident.title} ({detail.reports.length} reports)
                    </h5>
                    <div className="d-flex flex-column gap-2">
                      {detail.reports.map((r) => (
                        <div key={r.id} className="p-3 rounded border bg-white fs-2">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                              <span className="fw-bold text-primary">{r.id}</span>
                              <span className="text-muted">{r.source_id}</span>
                              <span className="badge bg-light text-dark border">{r.original_language.toUpperCase()}</span>
                              <span className="badge bg-light text-dark border">{r.source_channel}</span>
                            </div>
                            <span className={`fw-semibold ${r.independence_status === "Independent" ? "text-success" : r.independence_status === "Dependent" ? "text-danger" : "text-warning"}`}>
                              {r.independence_status} ({r.source_relationship})
                            </span>
                          </div>
                          <p className="mb-1 mt-2 text-dark">{r.translated_text}</p>
                          {r.original_text !== r.translated_text && (
                            <small className="text-muted fst-italic">Orig: {r.original_text}</small>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Screen 3: Audit & Review Queue */}
          {screen === "audit" && detail && (
            <div className="row g-4 if-fade-in">
              <div className="col-lg-6">
                <div className="card h-100">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                      <History className="text-secondary" size={18} />
                      Audit Timeline ({detail.audit_events.length})
                    </h5>
                    <div className="d-flex flex-column gap-2">
                      {detail.audit_events.map((au) => (
                        <div key={au.id} className="p-2 rounded border bg-light-subtle fs-2">
                          <div className="d-flex justify-content-between text-primary fw-semibold">
                            <span>{au.event_type}</span>
                            <span className="text-muted">{au.actor}</span>
                          </div>
                          <p className="mb-0 mt-1 text-dark">{au.explanation}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-lg-6">
                <div className="card h-100">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-3">
                      Human Review Queue ({reviewQueue.length})
                    </h5>
                    <div className="d-flex flex-column gap-2">
                      {reviewQueue.map((r) => (
                        <div key={r.id} className="p-3 rounded border bg-light-subtle d-flex justify-content-between align-items-start gap-2 fs-2">
                          <div>
                            <span className="fw-bold text-primary">{r.id}</span>{" "}
                            <span className="text-muted">({r.source_channel})</span>
                            <p className="mb-0 mt-1 text-dark">{r.original_text}</p>
                          </div>
                          <span className="badge bg-warning text-dark">{r.processing_status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Main Incident Detail Grid */}
          {screen === "dashboard" && activeTab === "overview" && detail ? (
            <div className="row g-4">
              {/* Left 8 Columns: Map, Claim-Level Evidence, Reports */}
              <div className="col-lg-8">
                <div className="card mb-4">
                  <div className="card-body">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h5 className="card-title fw-bold mb-0 d-flex align-items-center gap-2">
                        <MapPin className="text-danger" size={18} />
                        Live Spatio-Temporal Incident Map
                      </h5>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          onClick={() => setIs3dMap(!is3dMap)}
                          className={`btn btn-sm ${is3dMap ? "btn-primary" : "btn-outline-dark"}`}
                        >
                          {is3dMap ? "3D GIS View: ON" : "2D Flat View"}
                        </button>
                      </div>
                    </div>
                    <div className={is3dMap ? "gis-3d-map rounded" : ""}>
                      <Suspense
                        fallback={
                          <div className="p-5 text-center text-muted bg-light rounded">
                            Loading interactive map...
                          </div>
                        }
                      >
                        <IncidentMap
                          incidents={incidents}
                          selectedId={selectedId}
                          onSelect={selectIncident}
                        />
                      </Suspense>
                    </div>
                  </div>
                </div>

                {/* Claim-Level Evidence */}
                <div className="card mb-4">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                      <FileText className="text-primary" size={18} />
                      Claim-Level Evidence Assessment — {detail.incident.title}
                    </h5>
                    <div className="d-flex flex-column gap-3">
                      {detail.claim_summaries.map((cs) => (
                        <div key={cs.category} className="p-3 rounded border bg-light-subtle">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <span className="fw-bold text-uppercase fs-3 text-dark">
                              {cs.category.replace(/_/g, " ")}
                            </span>
                            <div className="d-flex gap-2">
                              <span className={STATUS_BADGE[cs.evidence_status] || "badge bg-secondary"}>
                                {cs.evidence_status}
                              </span>
                              <span className={EVOLUTION_BADGE[cs.evolution_state] || "badge bg-secondary"}>
                                {cs.evolution_state}
                              </span>
                            </div>
                          </div>
                          <p className="text-muted fs-3 mt-2 mb-2">{cs.explanation}</p>
                          <div className="d-flex flex-column gap-1">
                            {cs.preserved_values.map((pv) => (
                              <div
                                key={pv.claim_id}
                                className="d-flex justify-content-between align-items-center px-3 py-2 rounded bg-white border fs-2"
                              >
                                <div>
                                  <span className="fw-bold text-primary">{pv.report_id}</span>{" "}
                                  <span className="text-muted">({pv.source_id})</span>:{" "}
                                  <span className="fw-semibold text-dark">{pv.normalized_value}</span>
                                </div>
                                <div className="text-muted">
                                  Ind:{" "}
                                  <strong
                                    className={
                                      pv.independence_status === "Independent"
                                        ? "text-success"
                                        : pv.independence_status === "Dependent"
                                        ? "text-danger"
                                        : "text-warning"
                                    }
                                  >
                                    {pv.independence_status}
                                  </strong>{" "}
                                  • Conf: {Math.round(pv.confidence * 100)}%
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Linked Reports */}
                <div className="card">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                      <Radio className="text-info" size={18} />
                      Linked Reports & Source Independence ({detail.reports.length})
                    </h5>
                    <div className="d-flex flex-column gap-2" style={{ maxHeight: "340px", overflowY: "auto" }}>
                      {detail.reports.map((r) => (
                        <div key={r.id} className="p-3 rounded border bg-white fs-2">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                              <span className="fw-bold text-primary">{r.id}</span>
                              <span className="text-muted">{r.source_id}</span>
                              <span className="badge bg-light text-dark border">
                                {r.original_language.toUpperCase()}
                              </span>
                              <span className="badge bg-light text-dark border">{r.source_channel}</span>
                            </div>
                            <span
                              className={`fw-semibold ${
                                r.independence_status === "Independent"
                                  ? "text-success"
                                  : r.independence_status === "Dependent"
                                  ? "text-danger"
                                  : "text-warning"
                              }`}
                            >
                              {r.independence_status} ({r.source_relationship})
                            </span>
                          </div>
                          <p className="mb-1 mt-2 text-dark">{r.translated_text}</p>
                          {r.original_text !== r.translated_text && (
                            <small className="text-muted fst-italic">Orig: {r.original_text}</small>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 4 Columns: Callbacks, Advisories, Responder Confirm, Audit */}
              <div className="col-lg-4">
                {detail.callback_prompts.length > 0 && (
                  <div className="card border-warning mb-4">
                    <div className="card-body">
                      <h6 className="card-title fw-bold text-warning d-flex align-items-center gap-2">
                        <PhoneCall size={16} />
                        Targeted Callback Questions
                      </h6>
                      <ul className="list-unstyled mb-0 d-flex flex-column gap-2 fs-2">
                        {detail.callback_prompts.map((q, idx) => (
                          <li key={idx} className="p-2 rounded bg-warning-subtle text-dark">
                            "{q}"
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Resource Advisories */}
                <div className="card mb-4">
                  <div className="card-body">
                    <h5 className="card-title fw-bold mb-1 d-flex align-items-center gap-2">
                      <AlertTriangle className="text-warning" size={18} />
                      Resource Advisories
                    </h5>
                    <p className="text-muted fs-2 mb-3">
                      Suggestions only. Authorized dispatcher approval required.
                    </p>
                    <div className="d-flex flex-column gap-3">
                      {detail.advisories.map((adv) => (
                        <div key={adv.id} className="p-3 rounded border bg-light-subtle fs-2">
                          <div className="d-flex justify-content-between align-items-center">
                            <span className="fw-bold text-uppercase">
                              {adv.advisory_type.replace(/_/g, " ")}
                            </span>
                            <span
                              className={`badge ${
                                adv.approval_status === "approved"
                                  ? "bg-success"
                                  : adv.approval_status === "rejected"
                                  ? "bg-danger"
                                  : "bg-warning text-dark"
                              }`}
                            >
                              {adv.approval_status}
                            </span>
                          </div>
                          <p className="text-muted mt-2 mb-2">{adv.explanation}</p>
                          {adv.approval_status === "pending" && (
                            <div className="d-flex gap-2">
                              <button
                                onClick={() => handleAdvisoryDecision(adv.id, "approved")}
                                className="btn btn-success btn-sm flex-fill d-flex align-items-center justify-content-center gap-1"
                              >
                                <Check size={14} /> Approve
                              </button>
                              <button
                                onClick={() => handleAdvisoryDecision(adv.id, "rejected")}
                                className="btn btn-danger btn-sm flex-fill d-flex align-items-center justify-content-center gap-1"
                              >
                                <X size={14} /> Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Authorized Responder Confirmation */}
                <div className="card mb-4">
                  <div className="card-body">
                    <h6 className="card-title fw-bold mb-1 d-flex align-items-center gap-2">
                      <CheckCircle2 className="text-primary" size={16} />
                      Authorized Responder Confirmation
                    </h6>
                    <p className="text-muted fs-2 mb-3">
                      Updates status to Responder-confirmed while preserving prior reports.
                    </p>
                    <div className="d-flex flex-column gap-2">
                      <label htmlFor="responder-category" className="visually-hidden">
                        Claim Category
                      </label>
                      <select
                        id="responder-category"
                        aria-label="Claim Category"
                        className="form-select form-select-sm"
                        value={respCat}
                        onChange={(e) => setRespCat(e.target.value)}
                      >
                        <option value="vehicle_type">Vehicle Type</option>
                        <option value="injury_count">Injury Count</option>
                        <option value="fire_smoke_risk">Fire / Smoke Risk</option>
                        <option value="trapped_persons">Trapped Persons</option>
                        <option value="location_direction">Location & Direction</option>
                      </select>
                      <input
                        aria-label="Confirmed value"
                        className="form-control form-control-sm"
                        placeholder="Confirmed value (e.g. bus, 3, engine_smoke)"
                        value={respVal}
                        onChange={(e) => setRespVal(e.target.value)}
                      />
                      <button
                        onClick={() => {
                          if (respVal.trim()) {
                            handleResponderConfirm(respCat, respVal.trim());
                            setRespVal("");
                          }
                        }}
                        className="btn btn-primary btn-sm w-100"
                      >
                        Submit Responder Confirmation
                      </button>
                    </div>
                  </div>
                </div>

                {/* Audit Timeline */}
                <div className="card">
                  <div className="card-body">
                    <h6 className="card-title fw-bold mb-3 d-flex align-items-center gap-2">
                      <History className="text-secondary" size={16} />
                      Audit Timeline
                    </h6>
                    <div className="d-flex flex-column gap-2" style={{ maxHeight: "240px", overflowY: "auto" }}>
                      {detail.audit_events.map((au) => (
                        <div key={au.id} className="p-2 rounded border bg-light-subtle fs-2">
                          <div className="d-flex justify-content-between text-primary fw-semibold">
                            <span>{au.event_type}</span>
                            <span className="text-muted">{au.actor}</span>
                          </div>
                          <p className="mb-0 mt-1 text-dark">{au.explanation}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : screen === "dashboard" && activeTab === "overview" ? (
            <div className="card" style={{ minHeight: "220px" }}>
              <div className="card-body text-center py-5 d-flex align-items-center justify-content-center">
                <p className="text-muted mb-0">
                  No incidents loaded yet. Click <strong>"Load 15-Report Demo"</strong> above or{" "}
                  <strong>"Submit Live Report"</strong> in the sidebar.
                </p>
              </div>
            </div>
          ) : null}

          {/* Human Review Queue */}
          {reviewQueue.length > 0 && (
            <div className="card mt-4">
              <div className="card-body">
                <h5 className="card-title fw-bold mb-3">
                  Human Review Queue (Spam / Unusable & Awaiting Audio Verification)
                </h5>
                <div className="row g-3">
                  {reviewQueue.map((r) => (
                    <div key={r.id} className="col-md-6">
                      <div className="p-3 rounded border bg-light-subtle d-flex justify-content-between align-items-start gap-2 fs-2">
                        <div>
                          <span className="fw-bold text-primary">{r.id}</span>{" "}
                          <span className="text-muted">({r.source_channel})</span>
                          <p className="mb-0 mt-1 text-dark">{r.original_text}</p>
                        </div>
                        <span className="badge bg-warning text-dark">{r.processing_status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
        </MorphingCursor>
        </MeteorShower>
      </div>

      {/* Command Palette Modal (my-library: 04-command-palette) */}
      {cmdOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-start justify-content-center pt-5"
          style={{ background: "rgba(15, 23, 42, 0.65)", zIndex: 1050 }}
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="card shadow-lg w-100 mx-3 if-fade-in"
            style={{ maxWidth: "520px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-body p-3">
              <input
                autoFocus
                className="form-control mb-3"
                placeholder="Type a command (e.g., demo, report, comparison, INC-001)..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
              />
              <div className="d-flex flex-column gap-1">
                {[
                  { label: "Load 15-Report Demo", action: handleLoadDemo },
                  { label: "Submit Live Report", action: () => setShowNewReport(true) },
                  { label: "View Plain LLM vs IncidentFusion Comparison", action: () => setActiveTab("comparison") },
                  { label: "View Overview & Live Map", action: () => setActiveTab("overview") },
                  ...incidents.map((i) => ({
                    label: `Inspect ${i.id} (${i.report_count} reports)`,
                    action: () => {
                      setActiveTab("overview");
                      selectIncident(i.id);
                    },
                  })),
                ]
                  .filter((item) => item.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                  .map((item, idx) => (
                    <button
                      key={idx}
                      className="btn btn-light text-start d-flex justify-content-between align-items-center"
                      onClick={() => {
                        item.action();
                        setCmdOpen(false);
                        setCmdQuery("");
                      }}
                    >
                      <span>{item.label}</span>
                      <kbd className="if-kbd">Enter</kbd>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification (my-library: 07-toast) */}
      {toast && (
        <div
          className="position-fixed bottom-0 end-0 m-4 p-3 rounded shadow-lg text-white fw-semibold if-fade-in"
          style={{
            background: toast.type === "success" ? "var(--color-primary-600, #008540)" : "#1863dc",
            zIndex: 1060,
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function KpiCard({ title, value, color }) {
  return (
    <div className="col-6 col-md-2">
      <div className="card h-100 mb-0">
        <div className="card-body p-3">
          <div className="text-muted fs-2 fw-semibold">{title}</div>
          <div className={`fs-6 fw-bolder text-${color} mt-1`}>{value}</div>
        </div>
      </div>
    </div>
  );
}
