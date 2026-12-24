import React, { useState, useRef, useMemo } from 'react';
import { Icons } from './Icons';
import { useEffect } from 'react';
import { generateReportFeedback } from '../utils/reportFeedback';
import { generateReportPDF } from '../utils/reportPDFGenerator';
import ChartRender from './ChartRender';
import AIPrincipleAccordion from './AIPrincipleAccordion';
import { getAIPrincipleExplanation } from '../utils/aiPrincipleExplainer';
const ReportWriter = ({ analysisResult, onBack, stagedFiles, data, selectedDatasetIndex = 0 }) => {
  const { ArrowLeft } = Icons;
  
  // 모든 hooks를 먼저 선언 (React hooks 규칙)
  const draftKey='chart:draft:'+selectedDatasetIndex;
  const [reportData, setReportData] = useState(()=>{try {const saved=JSON.parse(sessionStorage.getItem(draftKey));if(saved)return saved;}catch{}return {
    title: '',
    dataSelectionReason: '',
    findings: '',
    questions: '',
    futurePrediction: ''
  }});
  useEffect(()=>{try{sessionStorage.setItem(draftKey,JSON.stringify(reportData));}catch{}},[draftKey,reportData]);
  const [aiFeedback, setAiFeedback] = useState(null);
  const [preview, setPreview] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [warnings, setWarnings] = useState({});
  const [isChartRendering, setIsChartRendering] = useState(false);
  const chartContainerRef = useRef(null);
  
  // 단계별 체크 상태
  const [checkedSteps, setCheckedSteps] = useState({
    'file-upload': false,
    'data-parsing': false,
    'graph-visualization': false,
    'trend-analysis': false,
    'ai-explanation': false,
    'prediction': false
  });
  
  const chartPreviewData = useMemo(() => {
    if (!data || !analysisResult) return null;
    const multi = data.type === 'multi-dataset';
    const ds = multi ? data.datasets[selectedDatasetIndex]?.data || [] : null;
    return {
      type: multi ? 'multi-dataset' : 'single',
      dataset: multi
        ? ds
        : data.type === 'multi-series'
          ? data.series.flatMap((s) =>
              s.data.map((p) => ({
                label: `${s.name} (${p.year})`,
                value: p.value,
                originalLabel: s.name,
              }))
            )
          : data.data || [],
      title: data.name,
      xLabel: data.xLabel || '항목',
      yLabel: multi
        ? data.datasets[selectedDatasetIndex]?.name || '값'
        : data.yLabel || '값',
    };
  }, [data, analysisResult, selectedDatasetIndex]);

  // analysisResult가 없으면 에러 메시지 표시 (hooks 이후에 조건부 렌더링)
  if (!analysisResult) {
    return (
      <div className="glass-panel rounded-xl p-6 w-full">
        <p className="text-red-400 text-center">데이터 분석 결과가 없습니다. 먼저 데이터를 분석해주세요.</p>
        <button
          onClick={onBack}
          className="mt-4 w-full bg-gray-600 text-white font-bold px-6 py-3 rounded-lg hover:bg-gray-700 transition"
        >
          돌아가기
        </button>
      </div>
    );
  }
  
  // 복사/붙여넣기 방지
  const handlePaste = (e) => {
    e.preventDefault();
    alert('복사 붙여넣기는 사용할 수 없습니다. 직접 작성해주세요.');
  };
  
  const handleCopy = (e) => {
    e.preventDefault();
    alert('복사는 사용할 수 없습니다.');
  };
  
  const handleCut = (e) => {
    e.preventDefault();
    alert('잘라내기는 사용할 수 없습니다.');
  };
  
  const handleInputChange = (field,value)=>{
    setPreview(false);
    setReportData(prev=>({...prev,[field]:value}));
    setAiFeedback(null);
  };

  // 단계 체크 핸들러
  const handleStepCheck = (step) => {
    setCheckedSteps(prev => ({
      ...prev,
      [step]: !prev[step]
    }));
  };
  
  // 모든 필수 단계가 체크되었는지 확인
  const allStepsChecked = Object.values(checkedSteps).every(checked => checked);
  
  const handleSubmit = async () => {
    if (!allStepsChecked) {
      alert('모든 AI 원리 단계를 확인해주세요. 각 단계의 아코디언을 열어서 내용을 읽고 체크해주세요.');
      return;
    }
    
    if (!reportData.title.trim()) {
      alert('제목을 작성해주세요.');
      return;
    }
    if (!reportData.dataSelectionReason.trim()) {
      alert('데이터 선정 이유를 작성해주세요.');
      return;
    }
    if (!reportData.findings.trim()) {
      alert('그래프를 통해 알 수 있는 사실을 작성해주세요.');
      return;
    }
    if (!reportData.questions.trim()) {
      alert('그래프를 보고 만든 질문을 작성해주세요.');
      return;
    }
    if (!reportData.futurePrediction.trim()) {
      alert('미래 예측을 작성해주세요.');
      return;
    }
    
    if(!preview){setPreview(true);return;}
    const summary={average:analysisResult.stats?.avgValue, maximum:analysisResult.stats?.maxValue, minimum:analysisResult.stats?.minValue,
      slope:analysisResult.slope, prediction:analysisResult.nextVal, count:chartPreviewData?.dataset?.length};
    setPreview(false);
      setIsSubmitting(true);
    try {
      const feedback = await generateReportFeedback(reportData, summary, null);
      setAiFeedback(feedback);
      // 보고서 제출 완료
    } catch (error) {
      console.error('피드백 생성 오류:', error);
      alert('AI 의견을 받지 못했어요. 이름과 연락처를 지우고 다시 시도하거나 보고서만 저장하세요.');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const handleDownloadPDF = async () => {
    try {
      await generateReportPDF(
        analysisResult,
        null,
        Array.isArray(stagedFiles) ? stagedFiles : [],
        aiFeedback,
        reportData
      );
    } catch (error) {
      console.error('PDF 생성 오류:', error);
      alert('PDF 생성 중 오류가 발생했습니다.');
    }
  };
  
  // AI 원리 단계 정의
  const aiPrincipleSteps = [
    { key: 'file-upload', title: '1단계: 파일 읽기', required: true },
    { key: 'data-parsing', title: '2단계: 데이터 정리', required: true },
    { key: 'graph-visualization', title: '3단계: 그래프 만들기', required: true },
    { key: 'trend-analysis', title: '4단계: 패턴 찾기', required: true },
    { key: 'ai-explanation', title: '5단계: 쉬운 설명 만들기', required: true },
    { key: 'prediction', title: '6단계: 미래 예측', required: true }
  ];

  return (
    <div className="space-y-6 animate-fade-in-up pb-12 w-full">
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={onBack}
          className="text-white hover:text-purple-300 transition flex items-center gap-2"
        >
          <ArrowLeft size={20} />
          <span>돌아가기</span>
        </button>
        <h2 className="text-2xl font-bold text-white">📝 보고서 작성</h2>
      </div>
      
      {/* AI 원리 단계별 체크 - 보고서 작성 전 필수 */}
      <div className="glass-panel rounded-xl p-6 border-l-4 border-blue-500">
        <h3 className="text-xl font-bold text-blue-300 mb-4">🧠 AI 원리 살펴보기</h3>
        <p className="text-purple-200 mb-4 text-sm">
          AI 의견을 받으려면 각 항목을 읽고 표시하세요. 글을 쓰고 저장할 때는 건너뛸 수 있어요.
        </p>
        <div className="space-y-2">
          {aiPrincipleSteps.map((step) => (
            <div key={step.key} className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={checkedSteps[step.key]}
                onChange={() => handleStepCheck(step.key)}
                className="mt-2 w-5 h-5 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
              />
              <div className="flex-1">
                <AIPrincipleAccordion 
                  step={step.key} 
                  explanation={getAIPrincipleExplanation(step.key, analysisResult)} 
                />
              </div>
            </div>
          ))}
        </div>
        {!allStepsChecked && (
          <div className="mt-4 p-3 bg-yellow-900/30 rounded-lg border border-yellow-500/50">
            <p className="text-yellow-200 text-sm">
              ⚠️ 내 보고서는 아래에서 바로 작성할 수 있어요.
            </p>
          </div>
        )}
      </div>
      
      <div className="glass-panel rounded-xl p-6 space-y-6">
        {/* 제목 */}
        <div>
          <label className="block text-white font-semibold mb-2">
            제목 <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={reportData.title}
            onChange={(e) => handleInputChange('title', e.target.value)}
            onPaste={handlePaste}
            onCopy={handleCopy}
            onCut={handleCut}
            className="w-full px-4 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400"
            placeholder="보고서 제목을 작성해주세요 (예: 우리 반 키 조사 보고서)"
          />
          {warnings.title && (
            <p className="text-red-400 text-sm mt-1">{warnings.title}</p>
          )}
        </div>
        
        {/* 데이터 선정 이유 */}
        <div>
          <label className="block text-white font-semibold mb-2">
            데이터 선정 이유 <span className="text-red-400">*</span>
          </label>
          <textarea
            value={reportData.dataSelectionReason}
            onChange={(e) => handleInputChange('dataSelectionReason', e.target.value)}
            onPaste={handlePaste}
            onCopy={handleCopy}
            onCut={handleCut}
            rows={4}
            className="w-full px-4 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400 resize-none"
            placeholder="왜 이 데이터를 선택했는지 작성해주세요 (예: 우리 반 친구들의 키가 궁금해서 조사했어요)"
          />
          {warnings.dataSelectionReason && (
            <p className="text-red-400 text-sm mt-1">{warnings.dataSelectionReason}</p>
          )}
        </div>
        
        {/* 그래프 미리보기 — chartPreviewData로 참조 안정화(입력할 때마다 차트가 덜리렌더) */}
          {chartPreviewData && chartPreviewData.dataset?.length > 0 ? (
            <div className="mb-4">
              <h4 className="text-purple-200 font-semibold text-sm mb-4">📊 그래프 미리보기</h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                <div className="bg-white/5 rounded-2xl p-6 border border-purple-500/20 min-h-[460px]">
                  <h3 className="text-xl font-bold mb-6 text-white flex items-center">
                    <span className="w-2 h-6 bg-blue-500 rounded-full mr-2"></span>
                    막대 그래프 (Bar Chart)
                  </h3>
                  <div className="chart-container min-h-[400px]">
                    <ChartRender
                      data={chartPreviewData}
                      chartType="bar"
                      chartDivId="report-chart-bar"
                      onRenderingChange={setIsChartRendering}
                    />
                  </div>
                </div>
                <div className="bg-white/5 rounded-2xl p-6 border border-purple-500/20 min-h-[460px]">
                  <h3 className="text-xl font-bold mb-6 text-white flex items-center">
                    <span className="w-2 h-6 bg-emerald-500 rounded-full mr-2"></span>
                    꺾은선 그래프 (Line Chart)
                  </h3>
                  <div className="chart-container min-h-[400px]">
                    <ChartRender
                      data={chartPreviewData}
                      chartType="line"
                      chartDivId="report-chart-line"
                      onRenderingChange={setIsChartRendering}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-4 p-4 bg-yellow-900/20 rounded-lg border border-yellow-500/30">
              <p className="text-yellow-200 text-sm">⚠️ 그래프 데이터를 불러올 수 없습니다. 데이터 분석을 먼저 완료해주세요.</p>
            </div>
          )}
        
        {/* 그래프를 통해 알 수 있는 사실 */}
        <div>
          <label className="block text-white font-semibold mb-2">
            그래프를 통해 알 수 있는 사실 <span className="text-red-400">*</span>
          </label>
          <div className="mb-2 p-2 bg-blue-900/20 rounded border border-blue-500/30">
            <p className="text-blue-200 text-xs">💡 힌트: 가장 큰 값은? 가장 작은 값은? 어떤 패턴이 보이나요?</p>
          </div>
          <textarea
            value={reportData.findings}
            onChange={(e) => handleInputChange('findings', e.target.value)}
            onPaste={handlePaste}
            onCopy={handleCopy}
            onCut={handleCut}
            rows={5}
            className="w-full px-4 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400 resize-none"
            placeholder="그래프를 보면서 알 수 있는 사실들을 작성해주세요 (예: 민수가 가장 키가 크고, 영희가 가장 작아요)"
          />
          {warnings.findings && (
            <p className="text-red-400 text-sm mt-1">{warnings.findings}</p>
          )}
        </div>
        
        {/* 그래프를 보고 질문 만들기 */}
        <div>
          <label className="block text-white font-semibold mb-2">
            이 그래프를 보고 질문 만들기 <span className="text-red-400">*</span>
          </label>
          <div className="mb-2 p-2 bg-purple-900/20 rounded border border-purple-500/30">
            <p className="text-purple-200 text-xs">💡 힌트: 단답형 질문은 피하고, "왜?", "어떻게?", "무엇이 있을까?" 같은 탐구 질문을 만들어보세요.</p>
            <p className="text-purple-200 text-xs mt-1">예시: "미세먼지 그래프를 보고 미세먼지를 줄이기 위한 방안은 무엇이 있을까? 왜 줄어들고 있을까?"</p>
          </div>
          <textarea
            value={reportData.questions}
            onChange={(e) => handleInputChange('questions', e.target.value)}
            onPaste={handlePaste}
            onCopy={handleCopy}
            onCut={handleCut}
            rows={4}
            className="w-full px-4 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400 resize-none"
            placeholder="그래프를 보고 궁금한 점이나 탐구하고 싶은 질문을 작성해주세요 (예: 왜 이 데이터가 증가하고 있을까? 어떤 요인이 영향을 미쳤을까?)"
          />
          {warnings.questions && (
            <p className="text-red-400 text-sm mt-1">{warnings.questions}</p>
          )}
        </div>
        
        {/* 미래 예측 */}
        <div>
          <label className="block text-white font-semibold mb-2">
            미래 예측 <span className="text-red-400">*</span>
          </label>
          <div className="mb-2 p-2 bg-green-900/20 rounded border border-green-500/30">
            <p className="text-green-200 text-xs">💡 힌트: 이 데이터가 계속된다면 앞으로 어떻게 될까요? 왜 그렇게 생각하나요?</p>
          </div>
          <textarea
            value={reportData.futurePrediction}
            onChange={(e) => handleInputChange('futurePrediction', e.target.value)}
            onPaste={handlePaste}
            onCopy={handleCopy}
            onCut={handleCut}
            rows={4}
            className="w-full px-4 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400 resize-none"
            placeholder="앞으로 어떻게 될지 예측해보세요 (예: 6학년이 되면 친구들 키가 더 커질 것 같아요)"
          />
          {warnings.futurePrediction && (
            <p className="text-red-400 text-sm mt-1">{warnings.futurePrediction}</p>
          )}
        </div>
        
        <div className="py-4 text-center">
          <button type="button" onClick={handleDownloadPDF} className="rounded-xl font-bold py-3 px-6 bg-white text-indigo-900">내 보고서 PDF 저장</button>
          <p className="mt-3">저장할 때는 글을 보내지 않아요. AI 의견이 필요하면 이름과 연락처를 지운 뒤 요청하세요.</p>
        </div>
        {preview && <section className="rounded-xl bg-white p-5 text-slate-800 space-y-3">
          <h3 className="font-bold">OpenAI에 보낼 내용</h3>
          <p>이름이나 연락처가 있다면 먼저 지워 주세요. 파일과 표는 보내지 않아요.</p>
          <dl className="max-h-64 overflow-auto">
          {Object.entries(reportData).map(([k,v],i)=><div key={k} className="mb-2"><dt className="font-bold">{['제목','선택한 까닭','알게 된 점','질문','예상'][i]}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}
          </dl>
          <p>값 {chartPreviewData?.dataset?.length}개 · 평균 {analysisResult.stats?.avgValue} · 최댓값 {analysisResult.stats?.maxValue} · 최솟값 {analysisResult.stats?.minValue} · 기울기 {analysisResult.slope} · 다음 예상값 {analysisResult.nextVal}</p>
          <button onClick={()=>setPreview(false)} className="underline font-bold">보내지 않고 닫기</button>
        </section>}
        {/* 제출 버튼 */}
        <div className="flex justify-center">
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || !allStepsChecked}
            className={`px-8 py-3 text-white font-bold rounded-lg hover:shadow-lg transition flex items-center gap-2 ${
              isSubmitting || !allStepsChecked
                ? 'bg-gray-600 opacity-50 cursor-not-allowed'
                : 'bg-gradient-to-r from-purple-600 to-pink-600'
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="animate-spin">⏳</span>
                AI 선생님이 읽고 있어요...
              </>
            ) : !allStepsChecked ? (
              <>
                ⚠️ 모든 AI 원리 단계를 확인해주세요
              </>
            ) : (
              <>
                {preview?'확인한 내용 보내기':'AI 의견 받기 · 보낼 내용 확인'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* AI 피드백 */}
      {aiFeedback && (
        <div className="glass-panel rounded-xl p-6 border-l-4 border-green-500">
          <h3 className="text-xl font-bold text-green-300 mb-4">🤖 AI 선생님의 피드백</h3>
          <div className="space-y-4">
            <div className="p-4 bg-green-900/20 rounded-lg border border-green-500/30">
              <h4 className="text-green-200 font-semibold mb-2 flex items-center gap-2">
                <span>👍</span> 잘한 점
              </h4>
              <p className="text-purple-100 whitespace-pre-line">{aiFeedback.strengths || '잘 작성했어요!'}</p>
            </div>
            <div className="p-4 bg-yellow-900/20 rounded-lg border border-yellow-500/30">
              <h4 className="text-yellow-200 font-semibold mb-2 flex items-center gap-2">
                <span>💡</span> 더 좋아질 수 있는 점
              </h4>
              <p className="text-purple-100 whitespace-pre-line">{aiFeedback.improvements || '조금 더 자세히 쓰면 좋겠어요!'}</p>
            </div>
            <div className="p-4 bg-blue-900/20 rounded-lg border border-blue-500/30">
              <h4 className="text-blue-200 font-semibold mb-2 flex items-center gap-2">
                <span>🌟</span> 추가 제안
              </h4>
              <p className="text-purple-100 whitespace-pre-line">{aiFeedback.suggestions || '다른 데이터도 분석해보면 어떨까요?'}</p>
            </div>
            <div className="flex justify-center gap-4 mt-4">
              <button
                onClick={handleDownloadPDF}
                className="px-6 py-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition flex items-center gap-2"
              >
                <span>📄</span> 보고서 PDF 다운로드
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ReportWriter;
