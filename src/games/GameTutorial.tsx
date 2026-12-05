import { useState } from "react";
import { Volume2 } from "lucide-react";
import type { GameId } from "./core";
import { TUTORIALS_EN, TUTORIALS_HI } from "./tutorials";
import { useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import { speak } from "@/audio/audio";

/** Step-by-step how-to-play. Hindi where written; other languages show English (stated on screen). */
export function GameTutorial({ game }: { game: GameId }) {
  const { lang, info, t } = useI18n();
  const { prefs } = usePrefs();
  const [step, setStep] = useState(0);
  const [noVoice, setNoVoice] = useState(false);
  const tut = lang === "hi" ? TUTORIALS_HI[game] : TUTORIALS_EN[game];
  const s = tut.steps[step];
  const readAloud = () => setNoVoice(!speak(`${s.title}. ${s.text}`, info.speech, prefs.speechRate, prefs.volume));

  return (
    <details className="card-pad" open>
      <summary className="cursor-pointer text-base font-bold">{t("games.howTo")}</summary>
      <div className="mt-2 space-y-2 text-sm">
        <p className="muted">{tut.background}</p>
        {lang !== "en" && lang !== "hi" && <p className="notice text-xs">{t("games.tutorialEnglish")}</p>}
        <div className="notice space-y-1" aria-live="polite">
          <p className="label">{t("games.step")} {step + 1}/{tut.steps.length}</p>
          <p className="display text-lg font-bold">{s.title}</p>
          <p>{s.text}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setStep((n) => Math.max(0, n - 1))} disabled={step === 0}>{t("games.prev")}</button>
          <button className="btn-soft !px-3" onClick={readAloud} aria-label={t("games.readAloud")}><Volume2 size={16} /></button>
          <button className="btn-primary flex-1" onClick={() => setStep((n) => Math.min(tut.steps.length - 1, n + 1))} disabled={step === tut.steps.length - 1}>{t("games.next")}</button>
        </div>
        {noVoice && <p className="text-xs muted">{t("audio.noVoice")}</p>}
        <h3 className="label">{t("games.tips")}</h3>
        <ul className="list-disc pl-5">{tut.tips.map((x) => <li key={x}>{x}</li>)}</ul>
        <h3 className="label">{t("games.mistakes")}</h3>
        <ul className="list-disc pl-5">{tut.mistakes.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="text-xs muted">{t("games.practiceHint")}</p>
      </div>
    </details>
  );
}
