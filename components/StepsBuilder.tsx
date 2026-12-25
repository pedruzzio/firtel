"use client";

import { useMemo, useState } from "react";
import { btnGhost, btnPrimary, inputCls, Label } from "@/components/shared";
import { Block, emptyStep, emptyStructure, parsePace, Step, Structure, toText, totals } from "@/lib/steps";

function StepRow({ s, onChange, onRemove }: { s: Step; onChange: (s: Step) => void; onRemove?: () => void }) {
  const badPace = s.pace.trim() !== "" && parsePace(s.pace) == null;
  return (
    <div className="grid grid-cols-[84px_1fr_88px_1fr_auto] gap-1.5 items-center">
      <select className="text-sm bg-white border border-[#D5D3CA] rounded-lg px-1.5 py-2" value={s.kind}
        aria-label="Rodzaj kroku"
        onChange={(e) => {
          const kind = e.target.value as "dist" | "time";
          onChange({ ...s, kind, value: kind === "dist" ? 1000 : 5 });
        }}>
        <option value="dist">Dystans</option>
        <option value="time">Czas</option>
      </select>
      <div className="flex items-center gap-1">
        <input className="w-full text-sm bg-white border border-[#D5D3CA] rounded-lg px-2 py-2" inputMode="decimal"
          aria-label={s.kind === "dist" ? "Metry" : "Minuty"}
          value={s.value || ""} onChange={(e) => onChange({ ...s, value: Number(e.target.value.replace(",", ".")) || 0 })} />
        <span className="text-xs text-muted">{s.kind === "dist" ? "m" : "min"}</span>
      </div>
      <input className={`text-sm bg-white border rounded-lg px-2 py-2 ${badPace ? "border-red-400" : "border-[#D5D3CA]"}`}
        placeholder="4:30" aria-label="Tempo min/km" value={s.pace} onChange={(e) => onChange({ ...s, pace: e.target.value })} />
      <input className="text-sm bg-white border border-[#D5D3CA] rounded-lg px-2 py-2" placeholder="opis, np. trucht"
        aria-label="Opis kroku" value={s.label} onChange={(e) => onChange({ ...s, label: e.target.value })} />
      {onRemove ? <button onClick={onRemove} aria-label="Usuń krok" className="text-muted hover:text-red-700 px-1.5">×</button> : <span />}
    </div>
  );
}

export default function StepsBuilder({
  defaultPace,
  onApply,
  onClose,
}: {
  defaultPace: number;
  onApply: (r: { text: string; km: number; min: number }) => void;
  onClose: () => void;
}) {
  const [st, setSt] = useState<Structure>(emptyStructure());
  const t = useMemo(() => totals(st, defaultPace), [st, defaultPace]);
  const text = useMemo(() => toText(st), [st]);

  const setBlock = (i: number, b: Block) => setSt({ ...st, blocks: st.blocks.map((x, j) => (j === i ? b : x)) });
  const hasContent = text.trim().length > 0 && t.km > 0;

  return (
    <div className="rounded-xl border border-brand-500/40 bg-brand-50/50 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold">Budowa treningu z kroków</div>
        <button onClick={onClose} aria-label="Zamknij kreator kroków" className="text-muted text-xl leading-none px-1">×</button>
      </div>
      <div className="grid grid-cols-[84px_1fr_88px_1fr_auto] gap-1.5 text-[11px] font-semibold text-muted px-0.5">
        <span>Rodzaj</span><span>Ilość</span><span>Tempo</span><span>Opis</span><span />
      </div>

      <div>
        <Label>Rozgrzewka</Label>
        {st.warmup ? (
          <StepRow s={st.warmup} onChange={(s) => setSt({ ...st, warmup: s })} onRemove={() => setSt({ ...st, warmup: null })} />
        ) : (
          <button className={btnGhost} onClick={() => setSt({ ...st, warmup: { kind: "time", value: 10, pace: "", label: "spokojnie" } })}>+ Dodaj rozgrzewkę</button>
        )}
      </div>

      {st.blocks.map((b, bi) => (
        <div key={bi} className="rounded-lg bg-white border border-line p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <Label>Powtórzenia</Label>
            <input className="w-16 text-sm bg-white border border-[#D5D3CA] rounded-lg px-2 py-1.5" inputMode="numeric" aria-label="Liczba powtórzeń"
              value={b.reps || ""} onChange={(e) => setBlock(bi, { ...b, reps: Math.max(0, Math.min(99, Math.round(Number(e.target.value) || 0))) })} />
            <span className="text-xs text-muted">×</span>
            <button className="ml-auto text-xs text-red-700 font-semibold" onClick={() => setSt({ ...st, blocks: st.blocks.filter((_, j) => j !== bi) })}>Usuń blok</button>
          </div>
          {b.steps.map((s, si) => (
            <StepRow key={si} s={s}
              onChange={(ns) => setBlock(bi, { ...b, steps: b.steps.map((x, k) => (k === si ? ns : x)) })}
              onRemove={b.steps.length > 1 ? () => setBlock(bi, { ...b, steps: b.steps.filter((_, k) => k !== si) }) : undefined} />
          ))}
          <button className={`${btnGhost} !py-1.5`} onClick={() => setBlock(bi, { ...b, steps: [...b.steps, emptyStep()] })}>+ Krok w bloku</button>
        </div>
      ))}
      <button className={btnGhost} onClick={() => setSt({ ...st, blocks: [...st.blocks, { reps: 1, steps: [emptyStep()] }] })}>+ Dodaj blok</button>

      <div>
        <Label>Schłodzenie</Label>
        {st.cooldown ? (
          <StepRow s={st.cooldown} onChange={(s) => setSt({ ...st, cooldown: s })} onRemove={() => setSt({ ...st, cooldown: null })} />
        ) : (
          <button className={btnGhost} onClick={() => setSt({ ...st, cooldown: { kind: "time", value: 10, pace: "", label: "spokojnie" } })}>+ Dodaj schłodzenie</button>
        )}
      </div>

      <div className="rounded-lg bg-white border border-line p-2.5">
        <div className="text-sm font-bold">
          Razem: {String(Math.round(t.km * 10) / 10).replace(".", ",")} km · {Math.round(t.min)} min{t.estimated ? " (szacunek)" : ""}
        </div>
        {t.estimated && (
          <p className="text-[11px] text-muted mt-0.5">Kroki bez tempa liczone są w tempie {String(defaultPace).replace(".", ",")} min/km (Twoje ustawienie obciążenia).</p>
        )}
        <pre className="text-xs whitespace-pre-wrap mt-2 font-sans text-[#3A4540]">{text || "Dodaj kroki, a opis pojawi się tutaj."}</pre>
      </div>

      <div className="flex gap-2">
        <button className={btnPrimary} disabled={!hasContent}
          onClick={() => onApply({ text, km: Math.round(t.km * 10) / 10, min: Math.round(t.min) })}>
          Wstaw do treningu
        </button>
        <button className={btnGhost} onClick={onClose}>Anuluj</button>
      </div>
      <p className="text-[11px] text-muted">„Wstaw” zastępuje opis, dystans i czas tego treningu. Po wstawieniu możesz dalej poprawiać wszystko jako zwykły tekst.</p>
    </div>
  );
}
