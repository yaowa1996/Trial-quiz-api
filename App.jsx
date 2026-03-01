import { useState, useRef, useCallback } from "react";

// ── CHANGE THIS to your deployed API URL after deployment ────────────────────
// e.g. "https://pdf-quiz-api.up.railway.app"  or  "https://pdf-quiz-api.onrender.com"
const API_BASE = "https://web-production-39009.up.railway.app";

const STAGES = {
  UPLOAD: "upload",
  CONFIG: "config",
  QUIZ: "quiz",
  RESULTS: "results",
  REMEDIATION: "remediation",
};

// ── API calls ────────────────────────────────────────────────────────────────

const apiGenerateQuestions = async (file, numQuestions) => {
  const form = new FormData();
  form.append("file", file);
  form.append("num_questions", String(numQuestions));
  const res = await fetch(`${API_BASE}/api/generate-questions`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Server error ${res.status}`);
  }
  return res.json();
};

const apiGenerateRemediation = async (wrongQuestions) => {
  const res = await fetch(`${API_BASE}/api/remediation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      wrong_questions: wrongQuestions.map((q) => ({
        question: q.question,
        correct_answer: q.options[q.correct],
        explanation: q.explanation,
      })),
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Server error ${res.status}`);
  }
  return res.json();
};

// ── Component ────────────────────────────────────────────────────────────────

export default function App() {
  const [stage, setStage] = useState(STAGES.UPLOAD);
  const [pdfFile, setPdfFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const [topicSummary, setTopicSummary] = useState("");
  const [numQuestions, setNumQuestions] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState("");
  const [error, setError] = useState("");
  const [remediationQs, setRemediationQs] = useState([]);
  const [remCurrent, setRemCurrent] = useState(0);
  const [remAnswers, setRemAnswers] = useState({});
  const [remSelected, setRemSelected] = useState(null);
  const [remDone, setRemDone] = useState(false);
  const fileRef = useRef();

  const reset = () => {
    setStage(STAGES.UPLOAD); setPdfFile(null); setFileName(""); setTopicSummary("");
    setQuestions([]); setAnswers({}); setError(""); setRemediationQs([]); setRemDone(false);
  };

  const handleFile = (file) => {
    if (!file || file.type !== "application/pdf") { setError("Please upload a PDF file."); return; }
    setError(""); setPdfFile(file); setFileName(file.name); setStage(STAGES.CONFIG);
  };

  const generateQuestions = async () => {
    setLoading(true); setError("");
    setLoadingMsg("Claude is reading your PDF and writing questions...");
    try {
      const data = await apiGenerateQuestions(pdfFile, numQuestions);
      setQuestions(data.questions); setTopicSummary(data.topic_summary);
      setAnswers({}); setCurrent(0); setSelected(null); setStage(STAGES.QUIZ);
    } catch (err) { setError(err.message || "Failed to generate questions."); }
    setLoading(false);
  };

  const handleAnswer = (idx) => {
    if (selected !== null) return;
    setSelected(idx);
    setAnswers((p) => ({ ...p, [current]: idx }));
  };

  const nextQuestion = () => {
    if (current < questions.length - 1) { setCurrent((c) => c + 1); setSelected(null); }
    else setStage(STAGES.RESULTS);
  };

  const wrongQuestions = questions.filter((q, i) => answers[i] !== q.correct);
  const score = questions.length - wrongQuestions.length;

  const generateRemediation = async () => {
    setLoading(true); setError("");
    setLoadingMsg("Building targeted practice for your missed topics...");
    try {
      const data = await apiGenerateRemediation(wrongQuestions);
      setRemediationQs(data.questions);
      setRemAnswers({}); setRemCurrent(0); setRemSelected(null); setRemDone(false);
      setStage(STAGES.REMEDIATION);
    } catch (err) { setError(err.message || "Failed to generate remediation questions."); }
    setLoading(false);
  };

  const handleRemAnswer = (idx) => {
    if (remSelected !== null) return;
    setRemSelected(idx);
    setRemAnswers((p) => ({ ...p, [remCurrent]: idx }));
  };

  const nextRemQuestion = () => {
    if (remCurrent < remediationQs.length - 1) { setRemCurrent((c) => c + 1); setRemSelected(null); }
    else setRemDone(true);
  };

  const remScore = remediationQs.filter((q, i) => remAnswers[i] === q.correct).length;

  const onDrop = useCallback((e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); }, []);
  const onDragOver = (e) => e.preventDefault();

  // ── Styles ─────────────────────────────────────────────────────────────────

  const gold = "#c8a96e";
  const blue = "#6090c8";

  const card = (extra = {}) => ({
    background: "rgba(255,255,255,0.025)", border: "1px solid #1e1e2e",
    borderRadius: 6, padding: "28px 32px", ...extra,
  });

  const btn = (color, filled) => ({
    width: "100%", padding: 17, cursor: "pointer", borderRadius: 4,
    fontFamily: "Georgia, serif", fontSize: 12, letterSpacing: "0.22em",
    textTransform: "uppercase", transition: "opacity 0.18s",
    background: filled ? `linear-gradient(135deg, ${color}, ${color}bb)` : "transparent",
    border: `1px solid ${color}`,
    color: filled ? "#080810" : color,
    fontWeight: filled ? "bold" : "normal",
  });

  const label = { fontSize: 10, letterSpacing: "0.3em", color: "#5a5a6a", textTransform: "uppercase", marginBottom: 10 };

  const optionStyle = (idx, correctIdx, sel) => {
    const base = { padding: "15px 20px", borderRadius: 4, fontSize: 15, textAlign: "left", cursor: sel !== null ? "default" : "pointer", transition: "all 0.18s", fontFamily: "Georgia, serif", width: "100%", display: "block" };
    if (sel === null) return { ...base, background: "rgba(255,255,255,0.02)", border: "1px solid #1e1e2e", color: "#c8c0b0" };
    if (idx === correctIdx) return { ...base, background: "rgba(70,150,70,0.12)", border: "1px solid #4a9a4a", color: "#80d080" };
    if (idx === sel) return { ...base, background: "rgba(170,50,50,0.12)", border: "1px solid #9a4a4a", color: "#d08080" };
    return { ...base, background: "rgba(255,255,255,0.01)", border: "1px solid #141420", color: "#5a5a6a" };
  };

  const progressBar = (pct, color) => (
    <div style={{ height: 2, background: "#141420", borderRadius: 2, marginBottom: 26 }}>
      <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg, ${color}, ${color}99)`, borderRadius: 2, transition: "width 0.3s" }} />
    </div>
  );

  const errorBox = error ? (
    <div style={{ marginTop: 14, padding: "13px 16px", background: "rgba(170,50,50,0.1)", border: "1px solid rgba(170,50,50,0.3)", borderRadius: 4, color: "#d08080", fontSize: 13 }}>
      ⚠ {error}
    </div>
  ) : null;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ minHeight: "100vh", background: "#080810", fontFamily: "Georgia, 'Times New Roman', serif", color: "#e8e0d0", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 20px" }}>
      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
        @keyframes spin   { to { transform:rotate(360deg) } }
        button:hover { opacity: 0.82 !important; }
      `}</style>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 44 }}>
        <div style={label}>AI-Powered Study System</div>
        <h1 style={{ fontSize: "clamp(2rem,5vw,3.2rem)", fontWeight: 400, margin: 0, letterSpacing: "-0.02em", color: "#f0e8d8", fontStyle: "italic" }}>
          PDF<span style={{ color: gold, fontStyle: "normal" }}> Quiz</span>
        </h1>
        <div style={{ width: 56, height: 1, background: `linear-gradient(90deg,transparent,${gold},transparent)`, margin: "14px auto 0" }} />
        {topicSummary && stage !== STAGES.UPLOAD && (
          <div style={{ marginTop: 12, fontSize: 13, color: "#7a6a5a", fontStyle: "italic", maxWidth: 500 }}>{topicSummary}</div>
        )}
      </div>

      <div style={{ width: "100%", maxWidth: 660, animation: "fadeIn 0.35s ease" }}>

        {/* Loading overlay */}
        {loading && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(8,8,16,0.94)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
            <div style={{ width: 44, height: 44, border: `2px solid #1e1e2e`, borderTop: `2px solid ${gold}`, borderRadius: "50%", animation: "spin 0.9s linear infinite", marginBottom: 18 }} />
            <div style={{ color: "#7a6a5a", fontSize: 13, letterSpacing: "0.12em" }}>{loadingMsg}</div>
          </div>
        )}

        {/* ── UPLOAD ── */}
        {stage === STAGES.UPLOAD && (
          <>
            <div
              onDrop={onDrop} onDragOver={onDragOver}
              onClick={() => fileRef.current.click()}
              style={{ border: "1px dashed #2e2e3e", borderRadius: 6, padding: "72px 40px", textAlign: "center", cursor: "pointer", transition: "all 0.2s" }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = gold; e.currentTarget.style.background = "rgba(200,169,110,0.03)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = "#2e2e3e"; e.currentTarget.style.background = "transparent"; }}
            >
              <div style={{ fontSize: 44, marginBottom: 18, opacity: 0.3 }}>📄</div>
              <div style={{ fontSize: 17, color: gold, marginBottom: 8, fontStyle: "italic" }}>Drop your PDF here</div>
              <div style={{ fontSize: 12, color: "#3a3a4a", letterSpacing: "0.06em" }}>or click to browse</div>
              <input ref={fileRef} type="file" accept=".pdf" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
            </div>

            {/* API info box */}
            <div style={{ marginTop: 20, ...card({ background: "rgba(96,144,200,0.03)", border: "1px solid rgba(96,144,200,0.12)", padding: "16px 20px" }) }}>
              <div style={{ ...label, color: blue, marginBottom: 6 }}>Connected API</div>
              <code style={{ fontSize: 12, color: "#5a7a9a" }}>{API_BASE}</code>
            </div>
            {errorBox}
          </>
        )}

        {/* ── CONFIG ── */}
        {stage === STAGES.CONFIG && (
          <>
            <div style={{ ...card(), marginBottom: 24 }}>
              <div style={label}>File ready</div>
              <div style={{ fontSize: 17, color: "#f0e8d8", fontStyle: "italic", marginBottom: 4 }}>{fileName}</div>
              <div style={{ fontSize: 12, color: "#3a3a4a" }}>PDF loaded — ready to generate</div>
            </div>

            <div style={{ marginBottom: 28 }}>
              <div style={label}>Number of questions</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {[5, 10, 15, 20, 25, 30].map(n => (
                  <button key={n} onClick={() => setNumQuestions(n)} style={{
                    width: 56, height: 56,
                    border: numQuestions === n ? `1px solid ${gold}` : "1px solid #1e1e2e",
                    background: numQuestions === n ? "rgba(200,169,110,0.1)" : "transparent",
                    color: numQuestions === n ? gold : "#3a3a4a",
                    borderRadius: 4, fontSize: 18, cursor: "pointer", transition: "all 0.18s",
                    fontFamily: "Georgia, serif",
                  }}>{n}</button>
                ))}
              </div>
            </div>

            <button onClick={generateQuestions} style={btn(gold, true)}>Generate Quiz</button>
            {errorBox}
          </>
        )}

        {/* ── QUIZ ── */}
        {stage === STAGES.QUIZ && questions.length > 0 && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
              <span style={{ fontSize: 11, color: "#5a5a6a" }}>Question {current + 1} / {questions.length}</span>
              <span style={{ fontSize: 11, color: "#5a5a6a" }}>{Math.round((current / questions.length) * 100)}%</span>
            </div>
            {progressBar((current / questions.length) * 100, gold)}

            <div style={{ ...card(), marginBottom: 14 }}>
              <div style={{ ...label, color: gold, marginBottom: 12 }}>Question {current + 1}</div>
              <div style={{ fontSize: 18, lineHeight: 1.65, color: "#f0e8d8" }}>{questions[current].question}</div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              {questions[current].options.map((opt, idx) => (
                <button key={idx} onClick={() => handleAnswer(idx)} style={optionStyle(idx, questions[current].correct, selected)}
                  onMouseEnter={e => { if (selected === null) { e.currentTarget.style.borderColor = gold; e.currentTarget.style.background = "rgba(200,169,110,0.05)"; }}}
                  onMouseLeave={e => { if (selected === null) { e.currentTarget.style.borderColor = "#1e1e2e"; e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}}
                >{opt}</button>
              ))}
            </div>

            {selected !== null && (
              <>
                <div style={{ ...card({ background: "rgba(200,169,110,0.04)", border: "1px solid rgba(200,169,110,0.15)", padding: "16px 20px" }), marginBottom: 12, fontSize: 13, color: "#9a8a78", lineHeight: 1.7 }}>
                  <span style={{ color: gold, fontStyle: "italic" }}>Explanation: </span>
                  {questions[current].explanation}
                </div>
                <button onClick={nextQuestion} style={btn(gold, false)}>
                  {current < questions.length - 1 ? "Next Question →" : "See Results →"}
                </button>
              </>
            )}
          </>
        )}

        {/* ── RESULTS ── */}
        {stage === STAGES.RESULTS && (
          <div style={{ textAlign: "center" }}>
            <div style={{ marginBottom: 32 }}>
              <div style={{ fontSize: 80, fontWeight: 300, color: gold, lineHeight: 1 }}>
                {score}<span style={{ fontSize: 36, color: "#2a2a3a" }}>/{questions.length}</span>
              </div>
              <div style={{ fontSize: 13, color: "#5a5a6a", marginTop: 8, letterSpacing: "0.1em" }}>
                {Math.round((score / questions.length) * 100)}% correct
              </div>
            </div>

            <div style={{ textAlign: "left", marginBottom: 28 }}>
              {questions.map((q, i) => {
                const ok = answers[i] === q.correct;
                return (
                  <div key={i} style={{ padding: "12px 16px", marginBottom: 8, background: ok ? "rgba(70,150,70,0.05)" : "rgba(170,50,50,0.05)", border: `1px solid ${ok ? "rgba(70,150,70,0.18)" : "rgba(170,50,50,0.18)"}`, borderRadius: 4 }}>
                    <div style={{ fontSize: 10, color: ok ? "#60b060" : "#c06060", marginBottom: 5, letterSpacing: "0.1em" }}>{ok ? "✓ Correct" : "✗ Incorrect"}</div>
                    <div style={{ fontSize: 13, color: "#b0a898" }}>{q.question}</div>
                    {!ok && <div style={{ fontSize: 12, color: "#5a5a6a", marginTop: 5, fontStyle: "italic" }}>Correct: {q.options[q.correct]}</div>}
                  </div>
                );
              })}
            </div>

            {errorBox}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {wrongQuestions.length > 0 && (
                <button onClick={generateRemediation} style={btn(gold, true)}>
                  Practice Missed Topics — {wrongQuestions.length * 3} new questions
                </button>
              )}
              <button onClick={reset} style={btn("#2a2a3a", false)}>Upload New PDF</button>
            </div>
          </div>
        )}

        {/* ── REMEDIATION ── */}
        {stage === STAGES.REMEDIATION && remediationQs.length > 0 && !remDone && (
          <>
            <div style={{ textAlign: "center", marginBottom: 22 }}>
              <div style={{ ...label, color: blue }}>Remediation Practice</div>
              <div style={{ fontSize: 12, color: "#3a3a4a" }}>Targeted questions on topics you missed</div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
              <span style={{ fontSize: 11, color: "#5a5a6a" }}>Question {remCurrent + 1} / {remediationQs.length}</span>
              <span style={{ fontSize: 11, color: "#5a5a6a" }}>{Math.round((remCurrent / remediationQs.length) * 100)}%</span>
            </div>
            {progressBar((remCurrent / remediationQs.length) * 100, blue)}

            <div style={{ ...card({ border: "1px solid #1a2030" }), marginBottom: 14 }}>
              <div style={{ ...label, color: blue, marginBottom: 12 }}>Practice {remCurrent + 1}</div>
              <div style={{ fontSize: 18, lineHeight: 1.65, color: "#f0e8d8" }}>{remediationQs[remCurrent].question}</div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              {remediationQs[remCurrent].options.map((opt, idx) => (
                <button key={idx} onClick={() => handleRemAnswer(idx)} style={optionStyle(idx, remediationQs[remCurrent].correct, remSelected)}
                  onMouseEnter={e => { if (remSelected === null) { e.currentTarget.style.borderColor = blue; e.currentTarget.style.background = "rgba(96,144,200,0.05)"; }}}
                  onMouseLeave={e => { if (remSelected === null) { e.currentTarget.style.borderColor = "#1e1e2e"; e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}}
                >{opt}</button>
              ))}
            </div>

            {remSelected !== null && (
              <>
                <div style={{ ...card({ background: "rgba(96,144,200,0.04)", border: "1px solid rgba(96,144,200,0.15)", padding: "16px 20px" }), marginBottom: 12, fontSize: 13, color: "#9a8a78", lineHeight: 1.7 }}>
                  <span style={{ color: blue, fontStyle: "italic" }}>Explanation: </span>
                  {remediationQs[remCurrent].explanation}
                </div>
                <button onClick={nextRemQuestion} style={btn(blue, false)}>
                  {remCurrent < remediationQs.length - 1 ? "Next →" : "Finish Practice →"}
                </button>
              </>
            )}
          </>
        )}

        {/* ── REMEDIATION DONE ── */}
        {stage === STAGES.REMEDIATION && remDone && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 72, fontWeight: 300, color: blue, lineHeight: 1, marginBottom: 8 }}>
              {remScore}<span style={{ fontSize: 32, color: "#2a2a3a" }}>/{remediationQs.length}</span>
            </div>
            <div style={{ color: "#5a5a6a", marginBottom: 6, fontSize: 13 }}>on remediation practice</div>
            <div style={{ fontSize: 13, color: "#3a3a4a", marginBottom: 32 }}>
              {remScore === remediationQs.length ? "Excellent! You've mastered these topics." : `Keep reviewing — you got ${remScore} right this time.`}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button onClick={() => setStage(STAGES.RESULTS)} style={btn(gold, false)}>Back to Results</button>
              <button onClick={reset} style={btn("#2a2a3a", false)}>Start Over</button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
