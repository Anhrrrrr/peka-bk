import { useMemo, useState } from "react";

const WIDTH = 900;
const HEIGHT = 680;
const CENTER = { x: WIDTH / 2, y: 320 };

export function Sociogram({ analysis }) {
  const questions = useMemo(() => (analysis?.questionTabulations || []).map((item) => ({ id: item.questionId, text: item.text })), [analysis]);
  const [questionId, setQuestionId] = useState(questions[0]?.id || "all");
  const [relationFilter, setRelationFilter] = useState("all");
  const nodes = useMemo(() => analysis?.ranking || [], [analysis]);
  const selectedTabulation = analysis?.questionTabulations?.find((item) => item.questionId === questionId);
  const nodeNumbers = useMemo(() => new Map([...nodes].sort((a, b) => a.nama.localeCompare(b.nama, "id")).map((node, index) => [node.studentId, index + 1])), [nodes]);
  const reciprocalKeys = new Set((analysis?.reciprocalPairs || []).flatMap((edge) => [`${edge.sourceId}|${edge.targetId}|${edge.sentiment}`, `${edge.targetId}|${edge.sourceId}|${edge.sentiment}`]));
  const filteredEdges = (analysis?.edges || []).filter((edge) => {
    const inQuestion = questionId === "all" || edge.questionWeights?.[questionId] > 0;
    const inFilter = relationFilter === "all" || (relationFilter === "reciprocal" ? reciprocalKeys.has(`${edge.sourceId}|${edge.targetId}|${edge.sentiment}`) : edge.sentiment === relationFilter);
    return inQuestion && inFilter;
  }).map((edge) => ({ ...edge, displayWeight: questionId === "all" ? edge.weight : edge.questionWeights?.[questionId] || 0 }));
  const positions = useMemo(() => buildConcentricPositions(nodes, selectedTabulation), [nodes, selectedTabulation]);
  const ringCount = Math.max(1, ...[...positions.values()].map((item) => item.ring));
  const ringRadii = new Map([...positions.values()].map((item) => [item.ring, item.radius]));
  const matrixEdges = useMemo(() => new Map((analysis?.edges || []).filter((edge) => edge.questionWeights?.[questionId]).map((edge) => [`${edge.sourceId}|${edge.targetId}`, edge.questionRanks?.[questionId] || 1])), [analysis, questionId]);
  const orderedNodes = useMemo(() => [...nodes].sort((a, b) => (nodeNumbers.get(a.studentId) || 0) - (nodeNumbers.get(b.studentId) || 0)), [nodes, nodeNumbers]);

  if (!nodes.length) return <p className="py-8 text-center text-sm text-ink-500">Belum ada peserta untuk divisualisasikan.</p>;

  return <div>
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="font-display font-semibold text-ink-900">Sosiogram lingkaran konsentris</h2><p className="mt-1 text-xs text-ink-500">Frekuensi tertinggi berada paling dekat ke pusat; siswa yang belum dipilih berada di lingkaran terluar.</p></div>
      <select aria-label="Butir sosiogram" value={questionId} onChange={(event) => setQuestionId(event.target.value)} className="max-w-md rounded-xl border border-ink-200 bg-white px-3 py-2 text-xs font-semibold"><option value="all">Gabungan seluruh butir</option>{questions.map((question, index) => <option key={question.id} value={question.id}>Butir {index + 1} - {question.text}</option>)}</select>
    </div>
    <div className="mb-3 flex flex-wrap gap-2">{[["all", "Semua relasi"], ["reciprocal", "Timbal balik"], ["positive", "Positif"], ["negative", "Negatif"]].map(([value, label]) => <button type="button" key={value} onClick={() => setRelationFilter(value)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${relationFilter === value ? "border-navy-950 bg-navy-950 text-white" : "border-ink-200 bg-white text-ink-600"}`}>{label}</button>)}</div>
    <div className="overflow-x-auto rounded-2xl border border-ink-100 bg-white">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="min-w-[760px]" role="img" aria-labelledby="sociogram-title sociogram-description">
        <title id="sociogram-title">Sosiogram lingkaran konsentris</title><desc id="sociogram-description">Siswa ditempatkan berdasarkan frekuensi dipilih. Nomor mengacu pada daftar identitas di bawah diagram.</desc>
        <defs><marker id="arrow-positive" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#15803d" /></marker><marker id="arrow-negative" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#b91c1c" /></marker></defs>
        {Array.from({ length: ringCount }, (_, index) => { const radius = ringRadii.get(index + 1) || ringRadius(index + 1, ringCount); return <g key={index}><circle cx={CENTER.x} cy={CENTER.y} r={radius} fill="none" stroke="#cbd5e1" strokeWidth="1.2" /><text x={CENTER.x + 7} y={CENTER.y - radius + 14} fontSize="9" fill="#64748b">Lingkaran {index + 1}</text></g>; })}
        {filteredEdges.slice(0, 140).map((edge) => { const source = positions.get(edge.sourceId); const target = positions.get(edge.targetId); if (!source || !target) return null; return <line key={`${edge.sourceId}-${edge.targetId}-${edge.sentiment}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke={edge.sentiment === "negative" ? "#b91c1c" : "#15803d"} strokeWidth={Math.min(4, 1 + edge.displayWeight * 0.45)} strokeOpacity="0.5" markerEnd={`url(#arrow-${edge.sentiment})`} />; })}
        {nodes.map((node) => { const point = positions.get(node.studentId); return <g key={node.studentId} transform={`translate(${point.x},${point.y})`}><circle r="16" fill="#fff" stroke="#0f274d" strokeWidth="1.8" /><text y="4" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f274d">{nodeNumbers.get(node.studentId)}</text></g>; })}
      </svg>
    </div>
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-500"><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-700" />Pilihan positif</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-red-700" />Penolakan</span><span>{Math.min(filteredEdges.length, 140)} dari {filteredEdges.length} relasi ditampilkan</span></div>
    <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{orderedNodes.map((node) => <div key={node.studentId} className="flex items-center gap-2 rounded-lg bg-cream-100 px-3 py-2 text-xs"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-950 font-mono font-bold text-white">{nodeNumbers.get(node.studentId)}</span><span className="min-w-0 truncate font-semibold">{node.nama}</span></div>)}</div>
    {selectedTabulation && <MatrixTable nodes={orderedNodes} numbers={nodeNumbers} edges={matrixEdges} question={selectedTabulation} />}
  </div>;
}

function buildConcentricPositions(nodes, tabulation) {
  const countById = new Map((tabulation?.rows || []).map((row) => [row.studentId, row.count]));
  const maximum = tabulation ? Math.max(0, ...countById.values()) : Math.max(0, ...nodes.map((node) => node.totalChoices));
  const ringGroups = new Map();
  nodes.forEach((node) => { const count = tabulation ? countById.get(node.studentId) || 0 : node.totalChoices; const ring = maximum - count + 1; if (!ringGroups.has(ring)) ringGroups.set(ring, []); ringGroups.get(ring).push(node); });
  const ringCount = Math.max(1, ...ringGroups.keys());
  const positions = new Map();
  ringGroups.forEach((group, ring) => group.sort((a, b) => a.nama.localeCompare(b.nama, "id")).forEach((node, index) => { const radius = ringRadius(ring, ringCount, group.length); const angle = (Math.PI * 2 * index) / group.length - Math.PI / 2; positions.set(node.studentId, { x: CENTER.x + Math.cos(angle) * radius, y: CENTER.y + Math.sin(angle) * radius, ring, radius }); }));
  return positions;
}

function ringRadius(ring, ringCount, groupSize = 0) { return Math.min(295, Math.max(70 + ((ring - 1) * 225) / Math.max(1, ringCount - 1), groupSize * 6.2)); }

function MatrixTable({ nodes, numbers, edges, question }) {
  return <div className="mt-7"><h3 className="font-display font-semibold text-ink-900">Tabulasi matriks butir {question.questionId.replace(/^q/, "")}</h3><p className="mt-1 text-xs text-ink-500">Baris = siswa yang memilih, kolom = siswa yang dipilih. Angka pada sel menunjukkan urutan pilihan 1, 2, atau 3. Geser tabel ke kanan untuk melihat seluruh siswa.</p><div className="mt-3 max-h-[34rem] overflow-auto rounded-xl border border-ink-100"><table className="w-max min-w-max table-fixed border-collapse text-center text-[11px]"><colgroup><col className="w-64" />{nodes.map((node) => <col key={node.studentId} className="w-10" />)}<col className="w-20" /></colgroup><thead className="sticky top-0 z-20 bg-navy-950 text-white"><tr><th className="sticky left-0 z-30 h-11 w-64 min-w-64 border border-white/20 bg-navy-950 px-3 text-left">Pemilih</th>{nodes.map((node) => <th key={node.studentId} className="h-11 w-10 min-w-10 max-w-10 border border-white/20 font-mono">{numbers.get(node.studentId)}</th>)}<th className="sticky right-0 z-30 h-11 w-20 min-w-20 border border-white/20 bg-navy-950 px-2">Jumlah</th></tr></thead><tbody>{nodes.map((source) => { let total = 0; return <tr key={source.studentId}><th className="sticky left-0 z-10 h-10 w-64 min-w-64 border border-ink-100 bg-white px-3 text-left font-semibold"><span className="mr-2 font-mono text-navy-700">{numbers.get(source.studentId)}</span>{source.nama}</th>{nodes.map((target) => { const rank = edges.get(`${source.studentId}|${target.studentId}`); if (rank) total += 1; return <td key={target.studentId} className={`h-10 w-10 min-w-10 max-w-10 border border-ink-100 p-0 ${source.studentId === target.studentId ? "bg-ink-200" : rank ? "bg-amber-100 font-bold text-amber-800" : "bg-white"}`}>{rank || ""}</td>; })}<td className="sticky right-0 h-10 w-20 min-w-20 border border-ink-100 bg-navy-50 font-bold">{total}</td></tr>; })}<tr className="sticky bottom-0 z-20 h-10 bg-navy-950 font-bold text-white"><th className="sticky left-0 z-30 w-64 min-w-64 bg-navy-950 px-3 text-left">Jumlah diterima</th>{nodes.map((target) => <td key={target.studentId} className="h-10 w-10 min-w-10 max-w-10 border border-white/20">{question.rows.find((row) => row.studentId === target.studentId)?.count || 0}</td>)}<td className="sticky right-0 z-30 w-20 min-w-20 border border-white/20 bg-navy-950">-</td></tr></tbody></table></div></div>;
}
