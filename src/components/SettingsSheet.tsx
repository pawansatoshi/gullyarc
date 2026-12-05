import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { LANGUAGES, coverage, useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import { findVoice, speechSupported } from "@/audio/audio";

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[44px] items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <input type="checkbox" className="h-5 w-5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { lang, setLang, t, info } = useI18n();
  const { prefs, set } = usePrefs();
  const [q, setQ] = useState("");
  const [voiceReady, setVoiceReady] = useState(false);

  useEffect(() => {
    if (!speechSupported()) return;
    const check = () => setVoiceReady(!!findVoice(info.speech));
    check();
    speechSynthesis.addEventListener("voiceschanged", check);
    return () => speechSynthesis.removeEventListener("voiceschanged", check);
  }, [info.speech]);

  const list = LANGUAGES.filter((l) => `${l.native} ${l.english}`.toLowerCase().includes(q.toLowerCase()));
  const cov = coverage(lang);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Settings">
      <button className="absolute inset-0 bg-black/50" aria-label={t("common.close")} onClick={onClose} />
      <div className="card relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-b-none p-4 sm:rounded-b-[20px]">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t("lang.title")} / Settings</h2>
          <button className="btn-ghost !min-h-[44px] !px-3" onClick={onClose} aria-label={t("common.close")}><X size={18} /></button>
        </div>

        <input className="input mb-2" placeholder={t("lang.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("lang.search")} />
        <ul className="mb-2 max-h-48 space-y-1 overflow-y-auto" aria-label={t("lang.title")}>
          {list.map((l) => (
            <li key={l.code}>
              <button
                className="btn-soft w-full !justify-between"
                disabled={l.status === "pending"}
                aria-pressed={lang === l.code}
                title={l.status === "pending" ? t("lang.pending") : undefined}
                onClick={() => setLang(l.code)}
                style={lang === l.code ? { outline: "2px solid var(--primary)" } : undefined}
              >
                <span>{l.native} <span className="muted font-normal">· {l.english}</span></span>
                <span className="text-[11px] muted">{l.status === "pending" ? t("lang.pending") : lang === l.code ? "✓" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="notice mb-3 text-xs">
          {lang !== "en" && <>{t("lang.unreviewed")} </>}
          Coverage: {cov.have}/{cov.total} strings; missing strings show English. 3 of {LANGUAGES.length} target languages have translations so far.
        </p>

        <h3 className="label mb-1">Audio and voice</h3>
        <Toggle label={t("audio.sfx")} checked={prefs.sfx} onChange={(v) => set("sfx", v)} />
        <Toggle label={t("audio.voice")} checked={prefs.voice} onChange={(v) => set("voice", v)} />
        {prefs.voice && !voiceReady && <p className="notice-warn mb-2 text-xs">{t("audio.noVoice")}</p>}
        <label className="block py-2 text-sm">
          {t("audio.volume")}
          <input type="range" min={0} max={1} step={0.05} value={prefs.volume} onChange={(e) => set("volume", Number(e.target.value))} className="w-full" />
        </label>
        <label className="block py-2 text-sm">
          Speech rate
          <input type="range" min={0.6} max={1.4} step={0.05} value={prefs.speechRate} onChange={(e) => set("speechRate", Number(e.target.value))} className="w-full" />
        </label>

        <h3 className="label mb-1 mt-2">Display and accessibility</h3>
        <Toggle label={prefs.theme === "dark" ? t("theme.dark") : t("theme.light")} checked={prefs.theme === "dark"} onChange={(v) => set("theme", v ? "dark" : "light")} />
        <Toggle label={t("a11y.reduceMotion")} checked={prefs.reduceMotion} onChange={(v) => set("reduceMotion", v)} />
        <Toggle label={t("a11y.contrast")} checked={prefs.highContrast} onChange={(v) => set("highContrast", v)} />
        <Toggle label={t("a11y.largeText")} checked={prefs.largeText} onChange={(v) => set("largeText", v)} />
      </div>
    </div>
  );
}
