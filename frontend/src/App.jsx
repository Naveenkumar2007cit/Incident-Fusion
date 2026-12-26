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
const API_BASE = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api`;

const STATUS_BADGE = {
  Supported: "bg-[#E6F4ED] text-[#184E36] border border-[#287A55]/30",
  Disputed: "bg-[#FCEAEA] text-[#8B2222] border border-[#C43D3D]/30",
  Unverified: "bg-[#FDF3E3] text-[#7A4F10] border border-[#B7791F]/30",
  "Responder-confirmed": "bg-[#EBF4FF] text-[#1E4E8C] border border-[#2B6CB0]/30",
};

const EVOLUTION_BADGE = {
  New: "bg-[#EEF1EF] text-[#54615C]",
  Updated: "bg-[#EBF4FF] text-[#1E4E8C]",
  Escalated: "bg-[#C43D3D] text-white",
  Resolved: "bg-[#287A55] text-white",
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
  const [screen, setScreen] = useState("dashboard");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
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
      setError("Backend not reachable. Start FastAPI or check Render status.");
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
    showToast("15-report demo loaded");
  };

  const handleReset = async () => {
    setLoading(true);
    await fetch(`${API_BASE}/demo/reset`, { method: "POST" });
    await fetchAll(false);
    setLoading(false);
    showToast("Workspace reset");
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
    showToast(`Advisory ${decision}`);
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
    showToast(`Responder confirmed ${category} = ${confirmedValue}`);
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

  const navItems = [
    { id: "dashboard", label: "Operations Dashboard", icon: LayoutDashboard },
    { id: "map", label: "Live Map & GIS", icon: MapPin },
    { id: "evidence", label: "Evidence & Reports", icon: Radio },
    { id: "advisories", label: "Resource Advisories", icon: AlertTriangle },
    { id: "audit", label: "Audit & Review Queue", icon: History },
    { id: "comparison", label: "LLM vs Incident Fusion", icon: FileText },
  ];

  return (
    <div className="min-h-screen bg-[#F5F6F4] text-[#202A27] flex flex-col lg:flex-row antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-[#176B5B] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Clean Grey-Green Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#DDE3DF] bg-[#EEF1EF] p-4 flex flex-col gap-5">
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <ShieldAlert className="h-6 w-6 text-[#176B5B]" />
          <span className="text-lg font-bold tracking-tight">
            Incident <span className="text-[#176B5B]">Fusion</span>
          </span>
        </div>

        <button
          onClick={() => setShowNewReport(!showNewReport)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#176B5B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0E473C] cursor-pointer"
        >
          <PlusCircle className="h-4 w-4" />
          Submit Live Report
        </button>

        <nav className="space-y-1">
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#54615C]">
            Workspace
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setScreen(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-left transition cursor-pointer ${
                  active
                    ? "bg-[#176B5B] text-white"
                    : "text-[#202A27] hover:bg-[#DDE3DF]/60"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#54615C]">
            Active Incidents ({incidents.length})
          </p>
          {incidents.map((inc) => (
            <button
              key={inc.id}
              onClick={() => selectIncident(inc.id)}
              className={`w-full rounded-md border p-2.5 text-left transition cursor-pointer ${
                selectedId === inc.id
                  ? "border-[#176B5B] bg-white shadow-xs"
                  : "border-[#DDE3DF] bg-white/60 hover:bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#176B5B]">{inc.id}</span>
                <span className="rounded bg-[#202A27] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {inc.report_count}
                </span>
              </div>
              <p className="mt-1 truncate text-[11px] text-[#54615C]">{inc.location}</p>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <main id="main-content" className="flex-1 p-5 lg:p-7 space-y-6 max-w-7xl">
        {/* Top Banner (in-flow, never overlaps KPIs) */}
        <div className="rounded-lg border border-[#176B5B]/20 bg-[#176B5B] p-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              Incident Fusion — Road Incident Intelligence
            </h1>
            <p className="text-xs text-[#E2F1EE] mt-0.5">
              From Conflicting Reports to Clearer Emergency Decisions • Synthetic Prototype
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-2 rounded-md bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
            >
              <span>Command</span>
              <kbd className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-mono">Ctrl+K</kbd>
            </button>
            <button
              onClick={handleLoadDemo}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3.5 py-1.5 text-xs font-semibold text-[#176B5B] hover:bg-[#E2F1EE] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Load 15-Report Demo
            </button>
            <button
              onClick={handleReset}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/40 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#C43D3D]/40 bg-[#FCEAEA] p-3 text-xs text-[#8B2222]">
            {error}
          </div>
        )}

        {/* Live Report Ingestion Form */}
        {showNewReport && (
          <form
            onSubmit={handleSubmitNewReport}
            className="rounded-lg border border-[#176B5B] bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#176B5B]">
                Ingest New Incident Report (Live Pipeline)
              </h2>
              <button
                type="button"
                onClick={() => setShowNewReport(false)}
                className="text-xs text-[#54615C] hover:text-[#202A27] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                className="rounded-md border border-[#DDE3DF] px-3 py-2"
                placeholder="Source ID (e.g. CALLER_401)"
                value={newReport.source_id}
                onChange={(e) => setNewReport({ ...newReport, source_id: e.target.value })}
              />
              <select
                aria-label="Source Type"
                className="rounded-md border border-[#DDE3DF] px-3 py-2 bg-white"
                value={newReport.source_type}
                onChange={(e) => setNewReport({ ...newReport, source_type: e.target.value })}
              >
                <option value="eyewitness">Eyewitness</option>
                <option value="passing_motorist">Passing Motorist</option>
                <option value="stopped_witness">Stopped Witness</option>
                <option value="secondary_source">Secondary / Forwarded</option>
                <option value="unknown">Unknown</option>
              </select>
              <select
                aria-label="Language"
                className="rounded-md border border-[#DDE3DF] px-3 py-2 bg-white"
                value={newReport.original_language}
                onChange={(e) => setNewReport({ ...newReport, original_language: e.target.value })}
              >
                <option value="en">English (en)</option>
                <option value="ta">Tamil (ta)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="ta-en">Code-mixed (ta-en)</option>
              </select>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                className="rounded-md border border-[#DDE3DF] px-3 py-2"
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
            <textarea
              rows={2}
              required
              className="w-full rounded-md border border-[#DDE3DF] px-3 py-2 text-xs"
              placeholder="Enter report text (e.g., 'Overturned truck 400m north of toll plaza, 2 people trapped, engine smoke visible')"
              value={newReport.original_text}
              onChange={(e) => setNewReport({ ...newReport, original_text: e.target.value })}
            />
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input
                type="number"
                step="0.0001"
                className="w-32 rounded-md border border-[#DDE3DF] px-3 py-2"
                placeholder="Latitude"
                value={newReport.latitude}
                onChange={(e) =>
                  setNewReport({ ...newReport, latitude: parseFloat(e.target.value) || 0 })
                }
              />
              <input
                type="number"
                step="0.0001"
                className="w-32 rounded-md border border-[#DDE3DF] px-3 py-2"
                placeholder="Longitude"
                value={newReport.longitude}
                onChange={(e) =>
                  setNewReport({ ...newReport, longitude: parseFloat(e.target.value) || 0 })
                }
              />
              <input
                className="flex-1 rounded-md border border-[#DDE3DF] px-3 py-2"
                placeholder="Forwarded From Report ID (optional)"
                value={newReport.forwarded_from}
                onChange={(e) => setNewReport({ ...newReport, forwarded_from: e.target.value })}
              />
              <button
                type="submit"
                disabled={loading}
                className="rounded-md bg-[#287A55] px-4 py-2 font-semibold text-white hover:bg-[#1E5E41] cursor-pointer"
              >
                Ingest &amp; Analyze
              </button>
            </div>
          </form>
        )}

        {/* KPI Row */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiCard title="Total Reports" value={summary.total_reports} />
            <KpiCard title="Active Incidents" value={summary.active_incidents} accent="text-[#176B5B]" />
            <KpiCard title="Disputed Claims" value={summary.disputed_claims} accent="text-[#C43D3D]" />
            <KpiCard title="Emerging Hazards" value={summary.emerging_hazards} accent="text-[#B7791F]" />
            <KpiCard title="Flagged Spam" value={summary.flagged_spam} />
            <KpiCard title="Awaiting Audio" value={summary.awaiting_audio_verification} accent="text-[#2B6CB0]" />
          </div>
        )}

        {/* Screen: Comparison */}
        {screen === "comparison" && (
          <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
            <h2 className="text-base font-bold mb-4">
              Why Incident Fusion? — Summarization Hides Contradictions, Incident Fusion Exposes Them
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#DDE3DF] bg-[#EEF1EF] text-[#54615C] uppercase">
                  <tr>
                    <th className="p-3">Dimension</th>
                    <th className="p-3">Plain LLM Summarizer</th>
                    <th className="p-3 text-[#176B5B]">Incident Fusion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE3DF]">
                  <tr>
                    <td className="p-3 font-semibold">Conflicting Injury Counts (2 vs 5)</td>
                    <td className="p-3 text-[#C43D3D]">Averages to &ldquo;3–4 injured&rdquo;, hiding low-confidence audio</td>
                    <td className="p-3 font-semibold text-[#287A55]">Preserves both 2 and 5, marks Unverified, shows 42% ASR confidence</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold">Vehicle Disagreement (Truck vs Bus)</td>
                    <td className="p-3 text-[#C43D3D]">Picks one vehicle arbitrarily</td>
                    <td className="p-3 font-semibold text-[#287A55]">Flags as Disputed between comparable independent witnesses</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold">Forwarded WhatsApp / Repeated Calls</td>
                    <td className="p-3 text-[#C43D3D]">Counts 3 reports as 3 independent confirmations</td>
                    <td className="p-3 font-semibold text-[#287A55]">Marks R05 &amp; R06 as Dependent on R01</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold">Emerging Engine Smoke</td>
                    <td className="p-3 text-[#C43D3D]">Confuses earlier &ldquo;no fire&rdquo; with later &ldquo;smoke&rdquo;</td>
                    <td className="p-3 font-semibold text-[#287A55]">Tracks Evolution = Escalated while Evidence = Unverified</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Screen: Live Map & GIS */}
        {screen === "map" && (
          <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
            <h2 className="text-base font-bold mb-3 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#C43D3D]" />
              Full-Screen Spatio-Temporal GIS Map (350m Cluster Radii)
            </h2>
            <Suspense fallback={<div className="p-8 text-center text-xs text-[#54615C]">Loading map...</div>}>
              <IncidentMap incidents={incidents} selectedId={selectedId} onSelect={selectIncident} height="520px" />
            </Suspense>
          </div>
        )}

        {/* Screen: Evidence & Reports */}
        {screen === "evidence" && detail && (
          <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
            <h2 className="text-base font-bold mb-4 flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#2B6CB0]" />
              Evidence &amp; Source Independence — {detail.incident.title} ({detail.reports.length} reports)
            </h2>
            <div className="space-y-2.5">
              {detail.reports.map((r) => (
                <div key={r.id} className="rounded-md border border-[#DDE3DF] bg-[#F5F6F4] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#176B5B]">{r.id}</span>
                      <span className="text-[#54615C]">{r.source_id}</span>
                      <span className="rounded border border-[#DDE3DF] bg-white px-1.5 py-0.5 text-[10px]">
                        {r.original_language.toUpperCase()}
                      </span>
                      <span className="rounded border border-[#DDE3DF] bg-white px-1.5 py-0.5 text-[10px]">
                        {r.source_channel}
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        r.independence_status === "Independent"
                          ? "text-[#287A55]"
                          : r.independence_status === "Dependent"
                          ? "text-[#C43D3D]"
                          : "text-[#B7791F]"
                      }`}
                    >
                      {r.independence_status} ({r.source_relationship})
                    </span>
                  </div>
                  <p className="mt-2 text-[#202A27]">{r.translated_text}</p>
                  {r.original_text !== r.translated_text && (
                    <p className="mt-1 italic text-[#54615C]">Orig: {r.original_text}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Screen: Resource Advisories */}
        {screen === "advisories" && detail && (
          <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
            <h2 className="text-base font-bold mb-4 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#B7791F]" />
              Human-in-the-Loop Resource Advisories — {detail.incident.title}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {detail.advisories.map((adv) => (
                <div key={adv.id} className="rounded-md border border-[#DDE3DF] bg-[#F5F6F4] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase">{adv.advisory_type.replace(/_/g, " ")}</span>
                    <span className="rounded bg-white border border-[#DDE3DF] px-2 py-0.5 font-semibold">
                      {adv.approval_status}
                    </span>
                  </div>
                  <p className="mt-2 text-[#54615C]">{adv.explanation}</p>
                  {adv.approval_status === "pending" && (
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => handleAdvisoryDecision(adv.id, "approved")}
                        className="flex-1 rounded bg-[#287A55] py-1.5 font-semibold text-white hover:bg-[#1E5E41] cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleAdvisoryDecision(adv.id, "rejected")}
                        className="flex-1 rounded bg-[#C43D3D] py-1.5 font-semibold text-white hover:bg-[#9E2B2B] cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Screen: Audit & Review Queue */}
        {screen === "audit" && detail && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
              <h2 className="text-base font-bold mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-[#54615C]" />
                Audit Timeline ({detail.audit_events.length})
              </h2>
              <div className="space-y-2 text-xs">
                {detail.audit_events.map((au) => (
                  <div key={au.id} className="rounded border border-[#DDE3DF] bg-[#F5F6F4] p-2.5">
                    <div className="flex justify-between font-semibold text-[#176B5B]">
                      <span>{au.event_type}</span>
                      <span className="text-[#54615C]">{au.actor}</span>
                    </div>
                    <p className="mt-1 text-[#202A27]">{au.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
              <h2 className="text-base font-bold mb-3">
                Human Review Queue ({reviewQueue.length})
              </h2>
              <div className="space-y-2 text-xs">
                {reviewQueue.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-start justify-between gap-2 rounded border border-[#DDE3DF] bg-[#F5F6F4] p-3"
                  >
                    <div>
                      <span className="font-bold text-[#176B5B]">{r.id}</span>{" "}
                      <span className="text-[#54615C]">({r.source_channel})</span>
                      <p className="mt-1 text-[#202A27]">{r.original_text}</p>
                    </div>
                    <span className="rounded bg-[#FDF3E3] px-2 py-0.5 font-semibold text-[#7A4F10]">
                      {r.processing_status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Screen: Operations Dashboard */}
        {screen === "dashboard" && detail && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-lg border border-[#DDE3DF] bg-white p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#C43D3D]" />
                    Live Spatio-Temporal Incident Map
                  </h2>
                  <span className="text-xs text-[#54615C]">Click a marker to inspect cluster</span>
                </div>
                <Suspense fallback={<div className="p-8 text-center text-xs text-[#54615C]">Loading map...</div>}>
                  <IncidentMap incidents={incidents} selectedId={selectedId} onSelect={selectIncident} />
                </Suspense>
              </div>

              <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
                <h2 className="text-sm font-bold mb-4 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#176B5B]" />
                  Claim-Level Evidence Assessment — {detail.incident.title}
                </h2>
                <div className="space-y-3">
                  {detail.claim_summaries.map((cs) => (
                    <div key={cs.category} className="rounded-md border border-[#DDE3DF] bg-[#F5F6F4] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider">
                          {cs.category.replace(/_/g, " ")}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[cs.evidence_status] || ""}`}>
                            {cs.evidence_status}
                          </span>
                          <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${EVOLUTION_BADGE[cs.evolution_state] || ""}`}>
                            {cs.evolution_state}
                          </span>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-[#54615C]">{cs.explanation}</p>
                      <div className="mt-3 space-y-1.5">
                        {cs.preserved_values.map((pv) => (
                          <div
                            key={pv.claim_id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DDE3DF] bg-white px-3 py-1.5 text-xs"
                          >
                            <div>
                              <span className="font-bold text-[#176B5B]">{pv.report_id}</span>{" "}
                              <span className="text-[#54615C]">({pv.source_id})</span>:{" "}
                              <span className="font-semibold">{pv.normalized_value}</span>
                            </div>
                            <div className="text-[#54615C]">
                              Ind:{" "}
                              <strong
                                className={
                                  pv.independence_status === "Independent"
                                    ? "text-[#287A55]"
                                    : pv.independence_status === "Dependent"
                                    ? "text-[#C43D3D]"
                                    : "text-[#B7791F]"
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

            {/* Right Column */}
            <div className="space-y-6">
              {detail.callback_prompts.length > 0 && (
                <div className="rounded-lg border border-[#B7791F]/40 bg-[#FDF3E3] p-4">
                  <h3 className="text-xs font-bold text-[#7A4F10] flex items-center gap-2 mb-2">
                    <PhoneCall className="h-4 w-4" />
                    Targeted Callback Questions
                  </h3>
                  <ul className="space-y-2 text-xs">
                    {detail.callback_prompts.map((q, idx) => (
                      <li key={idx} className="rounded bg-white/80 p-2 border border-[#B7791F]/20">
                        &ldquo;{q}&rdquo;
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
                <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#B7791F]" />
                  Resource Advisories
                </h2>
                <p className="text-xs text-[#54615C] mb-3">
                  Suggestions only. Authorized dispatcher approval required.
                </p>
                <div className="space-y-3">
                  {detail.advisories.map((adv) => (
                    <div key={adv.id} className="rounded-md border border-[#DDE3DF] bg-[#F5F6F4] p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase">{adv.advisory_type.replace(/_/g, " ")}</span>
                        <span className="rounded bg-white border border-[#DDE3DF] px-2 py-0.5 text-[11px] font-semibold">
                          {adv.approval_status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[#54615C]">{adv.explanation}</p>
                      {adv.approval_status === "pending" && (
                        <div className="mt-2.5 flex gap-2">
                          <button
                            onClick={() => handleAdvisoryDecision(adv.id, "approved")}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-[#287A55] py-1.5 font-semibold text-white hover:bg-[#1E5E41] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => handleAdvisoryDecision(adv.id, "rejected")}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-[#C43D3D] py-1.5 font-semibold text-white hover:bg-[#9E2B2B] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[#DDE3DF] bg-white p-5">
                <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2B6CB0]" />
                  Authorized Responder Confirmation
                </h2>
                <p className="text-xs text-[#54615C] mb-3">
                  Updates status to Responder-confirmed while preserving prior reports.
                </p>
                <div className="space-y-2 text-xs">
                  <label htmlFor="responder-category" className="sr-only">
                    Claim Category
                  </label>
                  <select
                    id="responder-category"
                    aria-label="Claim Category"
                    className="w-full rounded-md border border-[#DDE3DF] bg-white px-3 py-2"
                    value={respCat}
                    onChange={(e) => setRespCat(e.target.value)}
                  >
                    <option value="vehicle_type">Vehicle Type</option>
                    <option value="injury_count">Injury Count</option>
                    <option value="fire_smoke_risk">Fire / Smoke Risk</option>
                    <option value="trapped_persons">Trapped Persons</option>
                    <option value="location_direction">Location &amp; Direction</option>
                  </select>
                  <input
                    aria-label="Confirmed value"
                    className="w-full rounded-md border border-[#DDE3DF] px-3 py-2"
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
                    className="w-full rounded-md bg-[#176B5B] py-2 font-semibold text-white hover:bg-[#0E473C] cursor-pointer"
                  >
                    Submit Responder Confirmation
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Command Palette (Ctrl+K) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-20 px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-[#DDE3DF] bg-white p-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              className="w-full rounded-md border border-[#DDE3DF] px-3 py-2 text-sm mb-3"
              placeholder="Type a command (e.g., demo, report, comparison, INC-001)..."
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
            />
            <div className="space-y-1 text-xs">
              {[
                { label: "Load 15-Report Demo", action: handleLoadDemo },
                { label: "Submit Live Report", action: () => setShowNewReport(true) },
                ...navItems.map((n) => ({ label: `Go to ${n.label}`, action: () => setScreen(n.id) })),
                ...incidents.map((i) => ({
                  label: `Inspect ${i.id} (${i.report_count} reports)`,
                  action: () => {
                    setScreen("dashboard");
                    selectIncident(i.id);
                  },
                })),
              ]
                .filter((item) => item.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                .map((item, idx) => (
                  <button
                    key={idx}
                    className="w-full flex items-center justify-between rounded px-3 py-2 text-left hover:bg-[#EEF1EF] cursor-pointer"
                    onClick={() => {
                      item.action();
                      setCmdOpen(false);
                      setCmdQuery("");
                    }}
                  >
                    <span>{item.label}</span>
                    <kbd className="rounded border border-[#DDE3DF] bg-[#F5F6F4] px-1.5 py-0.5 text-[10px]">
                      Enter
                    </kbd>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-md bg-[#176B5B] px-4 py-2.5 text-xs font-semibold text-white shadow-md">
          {toast}
        </div>
      )}
    </div>
  );
}

function KpiCard({ title, value, accent = "text-[#202A27]" }) {
  return (
    <div className="rounded-lg border border-[#DDE3DF] bg-white p-4">
      <div className="text-xs font-medium text-[#54615C]">{title}</div>
      <div className={`mt-1 text-2xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}
