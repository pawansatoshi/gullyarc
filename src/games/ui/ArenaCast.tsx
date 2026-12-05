import { useEffect, useId, useRef, useState } from "react";
import type { GameId } from "../core";
import { playCrowd, speak, type Sfx } from "@/audio/audio";
import { useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import "./arena-cast.css";

type Reaction = "idle" | "action" | "cheer" | "miss" | "finish";
const lines: Record<Reaction, { en: string[]; hi: string[] }> = {
  idle: { en: ["The arena is ready."], hi: ["मैदान तैयार है।"] },
  action: { en: ["Here we go!", "Watch this move."], hi: ["चलिए शुरू करें!", "इस चाल पर नजर रखिए।"] },
  cheer: { en: ["Well played!", "Nice move!", "Great effort!"], hi: ["वाह, बहुत बढ़िया!", "शाबाश!", "क्या बात है!"] },
  miss: { en: ["Oh, try again!", "Keep going, you can do it."], hi: ["अरे, फिर कोशिश करें!", "कोई बात नहीं, आगे बढ़िए।"] },
  finish: { en: ["Great effort! Round complete.", "Well played!"], hi: ["शाबाश, राउंड पूरा!", "बहुत बढ़िया खेला!"] },
};
const gameLabel: Record<GameId,string> = { kanche:"Kanche", "gilli-danda":"Gilli Danda", pitthu:"Pitthu", lattu:"Lattu", stapu:"Stapu", kabaddi:"Kabaddi" };

function Person({x,y,scale=1,shirt,skin,pose="idle",spectator=false}: {x:number;y:number;scale?:number;shirt:string;skin:string;pose?:Reaction;spectator?:boolean}) {
  const excited = pose === "cheer" || pose === "finish";
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cx="0" cy="55" rx="25" ry="6" fill="#332514" opacity=".23"/>
    <g className={excited ? "ga-bounce" : pose==="action" && !spectator ? "ga-lean" : undefined}>
      <path d="M-10 18 L-12 39 L-20 54 M10 18 L13 39 L22 54" stroke="#34414a" strokeWidth="13" strokeLinecap="round" fill="none"/>
      <path d="M-23 54h15 M16 54h14" stroke="#263039" strokeWidth="8" strokeLinecap="round"/>
      <path d="M-20 -16 Q0 -23 20 -16 L14 25 Q0 30 -14 25Z" fill={shirt} stroke="#302c25" strokeWidth="1.2"/>
      <path d="M-12 -16 L0 -9 L12 -16" stroke="#fff" opacity=".6" strokeWidth="2" fill="none"/>
      <g className={excited ? "ga-clap-left" : pose==="action" && !spectator ? "ga-arm-left" : undefined} style={{transformOrigin:"-18px -12px"}}>
        <path d={excited?"M-18 -12 L-23 1 L-5 -1":"M-18 -12 L-27 3 L-23 18"} stroke={skin} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      </g>
      <g className={excited ? "ga-clap-right" : pose==="action" && !spectator ? "ga-arm-right" : undefined} style={{transformOrigin:"18px -12px"}}>
        <path d={excited?"M18 -12 L23 1 L5 -1":"M18 -12 L27 3 L23 18"} stroke={skin} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      </g>
      <rect x="-6" y="-25" width="12" height="12" rx="4" fill={skin}/>
      <ellipse cx="0" cy="-37" rx="17" ry="19" fill={skin} stroke="#6d4936" strokeWidth=".8"/>
      <path d="M-17 -38 Q-20 -58 0 -58 Q19 -58 17 -39 Q5 -49 -5 -44 Q-12 -41 -17 -38" fill="#242325"/>
      <circle cx="-6" cy="-36" r="1.8" fill="#252525"/><circle cx="6" cy="-36" r="1.8" fill="#252525"/>
      <path d={pose==="miss"?"M-5 -27 Q0 -31 5 -27":"M-6 -28 Q0 -22 6 -28"} stroke="#6d3a32" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
    </g>
  </g>;
}
function Props({game}: {game:GameId}) {
  switch(game) {
    case "kanche": return <g><ellipse cx="208" cy="193" rx="65" ry="24" fill="none" stroke="#fff4d9" strokeWidth="2" strokeDasharray="5 4"/>{["#41b9a5","#4789db","#df6651","#facb57","#ad85d5"].map((c,i)=><g key={c}><ellipse cx={182+i*13} cy={194+(i%2)*12} rx="9" ry="4" fill="#553d26" opacity=".3"/><circle cx={181+i*13} cy={188+(i%2)*12} r="8" fill={c} stroke="#fff" strokeWidth="1"/><circle cx={178+i*13} cy={185+(i%2)*12} r="2" fill="#fff"/></g>)}</g>;
    case "gilli-danda": return <g><path d="M155 215L235 174" stroke="#714422" strokeWidth="10" strokeLinecap="round"/><path d="M235 208l22 -9 9 6 -23 8z" fill="#f3c17d" stroke="#704620"/><path d="M247 192 Q276 159 304 181" stroke="#fff4d9" strokeDasharray="4 5" fill="none"/></g>;
    case "pitthu": return <g>{Array.from({length:7},(_,i)=><rect key={i} x={210-(46-i*4)/2} y={213-i*7} width={46-i*4} height="7" rx="3" fill={i%2?"#827c6e":"#a69b83"} stroke="#625a4e"/>)}<circle cx="145" cy="205" r="12" fill="#bb4237" stroke="#fff3cb" strokeWidth="2"/></g>;
    case "lattu": return <g><ellipse cx="210" cy="218" rx="24" ry="6" fill="#5c3b28" opacity=".4"/><path d="M210 216 Q175 188 188 174 Q210 160 232 174 Q245 188 210 216Z" fill="#bd5135" stroke="#623d26" strokeWidth="2"/><path d="M184 183H236 M193 195H227" stroke="#f6c954" strokeWidth="5"/><path d="M210 167v-13" stroke="#77502e" strokeWidth="7" strokeLinecap="round"/><path d="M223 169q56 -13 48 27" stroke="#fff6dc" strokeWidth="2" fill="none"/></g>;
    case "stapu": return <g transform="translate(179 166) skewX(-15)">{[0,1,2,3].map(i=><g key={i}><rect x="0" y={i*14} width="54" height="14" fill="none" stroke="#fff4d9" strokeWidth="2"/><text x="27" y={i*14+10} textAnchor="middle" fontSize="9" fill="#fff4d9">{4-i}</text></g>)}<circle cx="14" cy="48" r="4" fill="#6f4c32"/></g>;
    case "kabaddi": return <g><path d="M145 174h127l29 47H116Z" stroke="#fff4d9" strokeWidth="2" fill="#b77c4e"/><path d="M209 174v47" stroke="#fff4d9" strokeWidth="2"/><path d="M181 174l-12 47 M237 174l12 47" stroke="#fff4d9" opacity=".5"/></g>;
  }
}
/** Original lightweight SVG arena. Decorative reactions only; no effect on scores or physics. */
export function ArenaCast({game}: {game:GameId}) {
  const {prefs} = usePrefs();
  const {info} = useI18n();
  const hindi = info.speech.toLowerCase().startsWith("hi");
  const [reaction,setReaction] = useState<Reaction>("idle");
  const [line,setLine] = useState("");
  const [enabled,setEnabled] = useState(true);
  const [announcer,setAnnouncer] = useState(false);
  const count=useRef(0);
  const lastSound=useRef(0);
  const timer=useRef<ReturnType<typeof setTimeout>>();
  const voiceTimer=useRef<ReturnType<typeof setTimeout>>();
  const uid=useId();
  useEffect(()=>{
    setReaction("idle");setLine("");count.current=0;lastSound.current=0;
    const handler=(e:Event)=>{
      if(!enabled || document.hidden)return;
      const kind=(e as CustomEvent<Sfx>).detail;
      const next:Reaction=kind==="release"?"action":kind==="hit"||kind==="out"?"cheer":kind==="lose"?"miss":kind==="win"?"finish":"idle";
      if(next==="idle")return;
      const words=lines[next][hindi?"hi":"en"];
      const message=words[count.current++%words.length];
      setReaction(next);setLine(message);
      if(timer.current)clearTimeout(timer.current);
      if(voiceTimer.current)clearTimeout(voiceTimer.current);
      timer.current=setTimeout(()=>setReaction("idle"),1600);
      const now=Date.now();
      if(prefs.sfx && now-lastSound.current>800 && (next==="cheer"||next==="finish"||next==="miss")) {
        lastSound.current=now;playCrowd(next==="miss"?"miss":"clap",prefs.volume*.48);
      }
      if(announcer&&prefs.voice) voiceTimer.current=setTimeout(()=>{
        if(!document.hidden && typeof speechSynthesis!=="undefined" && !speechSynthesis.speaking && !speechSynthesis.pending) speak(message,hindi?"hi-IN":"en-IN",prefs.speechRate,prefs.volume);
      },180);
    };
    window.addEventListener("gullyarc:game-sfx",handler);
    return()=>{window.removeEventListener("gullyarc:game-sfx",handler);if(timer.current)clearTimeout(timer.current);if(voiceTimer.current)clearTimeout(voiceTimer.current);};
  },[game,enabled,hindi,announcer,prefs.sfx,prefs.voice,prefs.volume,prefs.speechRate]);
  return <section className="ga-cast" aria-label="Animated arena">
    <div className="ga-cast-head"><strong>{hindi?"गली का मैदान":"Gully Arena"}</strong><span>{hindi?"एनिमेटेड दर्शक":"Simulated spectators"}</span><button type="button" aria-pressed={enabled} onClick={()=>setEnabled(v=>!v)}>{enabled?(hindi?"बंद करें":"Hide"):(hindi?"दिखाएं":"Show")}</button></div>
    {enabled&&<><svg className={prefs.reduceMotion?"ga-scene ga-static":"ga-scene"} viewBox="0 0 420 238" role="img" aria-label={gameLabel[game]+" animated village arena"}>
      <defs><linearGradient id={uid+"sky"} x2="0" y2="1"><stop stopColor="#9acfd1"/><stop offset="1" stopColor="#f7db9a"/></linearGradient><linearGradient id={uid+"soil"} x2="0" y2="1"><stop stopColor="#d8ad70"/><stop offset="1" stopColor="#b67c4f"/></linearGradient></defs>
      <rect width="420" height="238" fill={`url(#${uid}sky)`}/>
      <circle cx="330" cy="32" r="22" fill="#fff0ba" opacity=".9"/><path d="M0 93Q67 44 126 91Q198 25 279 87Q350 52 420 85V126H0Z" fill="#83a58a"/>
      <path d="M0 105L31 76 63 105V147H0Z" fill="#a35f46"/><path d="M6 105h51v43H6Z" fill="#e9c6a0"/><rect x="21" y="117" width="15" height="31" fill="#6c5746"/>
      <path d="M338 100L378 68 420 100V147H338Z" fill="#98533d"/><rect x="345" y="101" width="75" height="47" fill="#e5bb8c"/><rect x="367" y="118" width="16" height="29" fill="#775342"/>
      <path d="M0 145Q210 115 420 145V238H0Z" fill={`url(#${uid}soil)`}/>
      <path d="M77 145V99" stroke="#705039" strokeWidth="9"/><g fill="#547b4e"><circle cx="75" cy="79" r="31"/><circle cx="49" cy="95" r="20"/><circle cx="100" cy="91" r="24"/></g>
      <path d="M120 70Q210 99 300 69" stroke="#795e43" strokeWidth="1" fill="none"/>{["#eaa447","#d55c48","#f1d477","#328c79","#d55c48","#eaa447"].map((c,i)=><path key={i} d={`M${125+i*30} ${75+Math.min(i,5-i)*5}l16 4 -10 13z`} fill={c}/>)}
      {[0,1,2,3,4,5,6].map(i=><Person key={i} x={106+i*35} y={130+(i%2)*3} scale={.53} shirt={["#c86948","#436f80","#d8ad4c","#417e5f","#9072a3"][i%5]} skin={["#b87d56","#d39b6f","#9c674b"][i%3]} pose={reaction} spectator/>)}
      <Props game={game}/>
      <Person x={81} y={186} scale={.91} shirt="#287b69" skin="#c68c61" pose={reaction}/>
      <Person x={338} y={186} scale={.88} shirt="#c85b44" skin="#ab754d" pose={reaction}/>
    </svg><p className="ga-caption" role="status" aria-live="polite">{line||lines.idle[hindi?"hi":"en"][0]}</p><label className="ga-audio-toggle"><input type="checkbox" checked={announcer} onChange={e=>setAnnouncer(e.target.checked)}/>{hindi?"कॉमेंट्री आवाज (Voice सेटिंग चालू करें)":"Spoken crowd commentary (requires Voice setting)"}</label></>}
  </section>;
}
