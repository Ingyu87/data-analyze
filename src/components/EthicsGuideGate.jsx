import React, { useState } from 'react';
import {
  CORE_VALUE_COLORS,
  ETHICS_GUIDES,
  ETHICS_GUIDE_STORAGE_KEY,
} from '../constants/ethicsGuide';
import Footer from './Footer';

const CoreValueBadge = ({ value }) => {
  const colors = CORE_VALUE_COLORS[value];
  return (
    <span
      className={`inline-block px-2.5 py-0.5 rounded text-xs font-bold ${colors.bg} ${colors.text}`}
    >
      {value}
    </span>
  );
};

export default function EthicsGuideGate({onAccept}) {
  const [step,setStep] = useState(0);
  const guide = ETHICS_GUIDES[step];
  const last = step === ETHICS_GUIDES.length-1;
  const next = () => {
    if (!last) {setStep(step+1); return;}
    sessionStorage.setItem(ETHICS_GUIDE_STORAGE_KEY, 'true');
    onAccept();
  };
  return <div className="ethics-wrap">
    <main className="ethics-card">
      <header>
        <svg aria-hidden="true" width="104" height="64" viewBox="0 0 104 64" fill="none">
          <path d="M8 58H98" stroke="#61bfa9" strokeWidth="2"/>
          {[15,29,23,42,48].map((h,i)=><rect key={i} x={12+i*17} y={54-h} width="12" height={h} rx="3" fill={i===4?'#ffca71':'#96e5ce'}/>)}
        </svg>
        <div><h1>그래프로 읽는 우리 생활</h1><p>AI를 쓸 때 지킬 여섯 가지 약속</p></div>
        <ol className="guide-contents" aria-label="여섯 가지 약속">
          {ETHICS_GUIDES.map((entry,i)=><li key={entry.id} aria-current={i===step?'step':undefined} className={i<step?'done':''}>
            <span>{i<step?'✓':entry.id}</span>{entry.theme}
          </li>)}
        </ol>
      </header>
      <div className="ethics-copy" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <strong>{step+1} / {ETHICS_GUIDES.length} · {guide.theme}</strong>
          {guide.coreValues.map(value=><CoreValueBadge key={value} value={value}/>)}
        </div>
        <h2>{guide.title}</h2>
        <p>{guide.description}</p>
      </div>
      <div className="ethics-nav">
        <button disabled={!step} onClick={()=>setStep(step-1)}>이전</button>
        <button onClick={next}>{last?'약속을 지키며 시작하기':'다음 약속 →'}</button>
      </div>
    </main><Footer />
  </div>;
}
