import React, { useState, useMemo, useEffect } from 'react';
import { extractTextFromExcel, readTextFile } from './utils/fileReaders';
import { parseTextToData, parseExcelData } from './utils/dataParser';
import { analyzeSingleDataset } from './utils/analysis';
import ChartRender from './components/ChartRender';
import { generateAIExplanation } from './utils/aiService';
import { getAIPrincipleExplanation } from './utils/aiPrincipleExplainer';
import AIPrincipleAccordion from './components/AIPrincipleAccordion';
import ReportWriter from './components/ReportWriter';
import EthicsGuideGate from './components/EthicsGuideGate';
import { ETHICS_GUIDE_STORAGE_KEY } from './constants/ethicsGuide';
import Footer from './components/Footer';
import {
  loadSnapshot,
  saveSnapshot,
  clearSnapshot,
  defaultPersistedState,
} from './utils/sessionSnapshot';

const App = () => {
  const [ethicsAccepted, setEthicsAccepted] = useState(
    () => sessionStorage.getItem(ETHICS_GUIDE_STORAGE_KEY) === 'true'
  );
  const persistedInit = useMemo(() => loadSnapshot() ?? defaultPersistedState(), []);

  const [data, setData] = useState(persistedInit.data);
  const [analysis, setAnalysis] = useState(persistedInit.analysis);
  const [aiExplanation, setAiExplanation] = useState(persistedInit.aiExplanation);
  const [loading, setLoading] = useState(false);
  const [showReportWriter, setShowReportWriter] = useState(persistedInit.showReportWriter);
  const [dynamicExamples, setDynamicExamples] = useState(persistedInit.dynamicExamples);
  const [isEditingAnalysis, setIsEditingAnalysis] = useState(persistedInit.isEditingAnalysis);
  const [editedAnalysis, setEditedAnalysis] = useState(persistedInit.editedAnalysis);
  const [originalAnalysis, setOriginalAnalysis] = useState(persistedInit.originalAnalysis);
  const [selectedChartType, setSelectedChartType] = useState(persistedInit.selectedChartType);
  const [editedPrincipleExplanations, setEditedPrincipleExplanations] = useState(
    persistedInit.editedPrincipleExplanations
  );
  const [selectedDatasetIndex, setSelectedDatasetIndex] = useState(persistedInit.selectedDatasetIndex);
  const [checkedSteps, setCheckedSteps] = useState(persistedInit.checkedSteps);

  useEffect(() => {
    if (!data) {
      clearSnapshot();
    for(const key of Object.keys(sessionStorage)) if(key.startsWith('chart:')) sessionStorage.removeItem(key);
    setEditedPrincipleExplanations({});
      return;
    }
    const t = setTimeout(() => {
      saveSnapshot({
        data,
        analysis,
        aiExplanation,
        showReportWriter,
        dynamicExamples,
        isEditingAnalysis,
        editedAnalysis,
        originalAnalysis,
        selectedChartType,
        editedPrincipleExplanations,
        selectedDatasetIndex,
        checkedSteps,
      });
    }, 300);
    return () => clearTimeout(t);
  }, [
    data,
    analysis,
    aiExplanation,
    showReportWriter,
    dynamicExamples,
    isEditingAnalysis,
    editedAnalysis,
    originalAnalysis,
    selectedChartType,
    editedPrincipleExplanations,
    selectedDatasetIndex,
    checkedSteps,
  ]);

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setLoading(true);
    try {
      // 파일 읽기 - HTML 코드와 동일한 방식
      let parseResult = null;
      let text = '';

      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        // Excel 파일: HTML 코드처럼 2D 배열로 직접 파싱
        try {
          const XLSX = await import('xlsx');
          const arrayBuffer = await file.arrayBuffer();
          const data = new Uint8Array(arrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          
          // Convert to 2D array (HTML 코드와 동일)
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
          parseResult = parseExcelData(jsonData, file.name);
        } catch (error) {
          console.error('Excel 읽기 오류:', error);
          alert('엑셀 파일을 읽을 수 없습니다. 파일이 손상되었거나 비어있을 수 있습니다.');
          setLoading(false);
          return;
        }
      } else if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
        // CSV 파일: 텍스트로 파싱
        text = await readTextFile(file);
        if (!text) {
          alert('파일을 읽을 수 없습니다. 파일이 손상되었거나 비어있을 수 있습니다.');
          setLoading(false);
          return;
        }
        parseResult = parseTextToData(text, file.name);
      } else {
        alert('지원하지 않는 파일 형식입니다. CSV, Excel, TXT 파일을 업로드해주세요.');
        setLoading(false);
        return;
      }
      if (!parseResult.success) {
        let errorMsg = '데이터 파싱 실패: ' + (parseResult.msg || '알 수 없는 오류');
        if (parseResult.errorType === 'safety') {
          errorMsg = `부적절한 내용이 포함되어 있습니다: ${parseResult.word}`;
        } else if (!parseResult.msg) {
          errorMsg = '파일 형식을 인식할 수 없습니다.\n\n파일 형식 확인:\n- 한 행에 가로로 연도(2016, 2017 등)·월(1월~12월)·시점(2023.01 등)이 2개 이상 있어야 합니다\n- 그 아래 행부터 첫 열은 항목명, 나머지 열은 숫자 값\n- CSV: "항목명,2016,2017,..." 또는 "항목명,1월,2월,..."\n- Excel: 첫 시트, 첫 열 항목명 + 가로 헤더';
        }
        alert(errorMsg);
        setLoading(false);
        return;
      }

      const parsedData = parseResult.data;
      setData(parsedData);

      // 데이터 분석
      let dataset = [];
      if (parsedData.type === 'multi-dataset') {
        // HTML 코드와 동일: 항목이 1개여도 multi-dataset 구조
        setSelectedDatasetIndex(0);
        dataset = parsedData.datasets[0]?.data || [];
      } else if (parsedData.type === 'multi-series') {
        // 멀티 시리즈는 첫 번째 시리즈로 분석
        dataset = parsedData.series[0].data.map(p => ({ label: p.year, value: p.value }));
      } else {
        dataset = parsedData.data || [];
      }

      if (dataset.length > 0) {
        const analysisResult = analyzeSingleDataset(dataset);
        setAnalysis(analysisResult);
        setOriginalAnalysis(JSON.parse(JSON.stringify(analysisResult))); // 원본 저장
        setEditedAnalysis(null);
        setIsEditingAnalysis(false);

        setAiExplanation(null);
      }
    } catch (error) {
      console.error('파일 처리 오류:', error);
      alert('파일 처리 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleDatasetChange = (index) => {
    if (!data || data.type !== 'multi-dataset') return;
    setSelectedDatasetIndex(index);
    const selectedDataset = data.datasets[index];
    const dataset = selectedDataset.data || [];
    if (dataset.length > 0) {
      const analysisResult = analyzeSingleDataset(dataset);
      setAnalysis(analysisResult);
      setOriginalAnalysis(JSON.parse(JSON.stringify(analysisResult)));
      setEditedAnalysis(null);
      setIsEditingAnalysis(false);
      
      setAiExplanation(null);
    }
  };

  const reset = () => {
    clearSnapshot();
    for(const key of Object.keys(sessionStorage)) if(key.startsWith('chart:')) sessionStorage.removeItem(key);
    setEditedPrincipleExplanations({});
    setData(null);
    setAnalysis(null);
    setAiExplanation(null);
    setShowReportWriter(false);
    setDynamicExamples({});
    setIsEditingAnalysis(false);
    setEditedAnalysis(null);
    setOriginalAnalysis(null);
    setSelectedChartType('bar');
    setSelectedDatasetIndex(0);
    setCheckedSteps({
      'file-upload': false,
      'data-parsing': false
    });
  };

  if (!ethicsAccepted) {
    return <EthicsGuideGate onAccept={() => setEthicsAccepted(true)} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 p-8">
      <div className="max-w-6xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">그래프로 읽는 우리 생활</h1>
          <p className="text-purple-200">표를 그래프로 바꾸고, 숫자에서 발견한 점을 글로 써요.</p>
        </header>

        {data && (
          <div className="mb-6 flex justify-start">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-purple-400/40 text-white font-semibold py-2 px-4 rounded-lg transition text-sm"
            >
              ← 뒤로가기
            </button>
          </div>
        )}

        {!data ? (
          <div className="space-y-6">
            {/* 파일 업로드 섹션 */}
            <div className="data-start bg-white/10 backdrop-blur-lg rounded-xl p-5 text-center">
              <h2 className="text-2xl font-bold text-white mb-4">어떤 자료로 시작할까요?</h2>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,.txt"
                onChange={handleFileUpload}
                className="hidden"
                id="file-input"
              />
              <label
                htmlFor="file-input"
                className="cursor-pointer inline-block bg-purple-600 hover:bg-purple-700 text-white font-bold py-4 px-8 rounded-lg text-lg transition"
              >
                {loading ? '자료 읽는 중…' : '내 파일 열기'}
              </label>
              <button type="button" className="rounded-lg ml-2 bg-teal-200 text-teal-950 py-4 px-5 font-bold" onClick={()=>{
                const csv="항목,1월,2월,3월,4월,5월,6월\n읽은 책 수,7,9,6,10,12,11";
                handleFileUpload({target:{files:[new File(["\uFEFF"+csv],"독서 기록 예시.csv",{type:"text/csv"})]}});
              }}>예시로 연습하기</button>
              <p className="text-slate-200 my-4">첫 줄에는 연도나 월을, 다음 줄에는 항목과 값을 써 주세요. CSV, Excel, TXT 파일을 열 수 있어요.</p>
              <table className="mx-auto text-white border-collapse"><caption className="mb-2 text-teal-200">예시 · 읽은 책 수</caption>
                <thead><tr>{['항목','1월','2월','3월','4월','5월','6월'].map(h=><th className="border border-white/30 p-2" key={h}>{h}</th>)}</tr></thead>
                <tbody><tr>{['권',7,9,6,10,12,11].map(v=><td key={v} className="border border-white/30 p-2">{v}</td>)}</tr></tbody>
              </table>
              <details className="max-w-lg mx-auto mt-6 text-left text-white rounded-lg border border-white/20 p-4">
                <summary className="cursor-pointer font-bold">통계 자료 찾는 법</summary>
                <p className="mt-3"><a href="https://kosis.kr/edu/index/index.do?sso=ok" target="_blank" rel="noopener noreferrer" className="underline text-teal-100">KOSIS 통계놀이터</a>에서 관심 있는 주제를 찾으세요. 연도나 월이 가로로 놓인 표를 CSV나 엑셀 파일로 저장한 뒤 ‘내 파일 열기’를 누르세요.</p>
              </details>
              <div className="max-w-lg mx-auto mt-3 text-left">
                <AIPrincipleAccordion step="file-upload" explanation={getAIPrincipleExplanation('file-upload')}/>
                <AIPrincipleAccordion step="data-parsing" explanation={getAIPrincipleExplanation('data-parsing')}/>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 항목 선택 드롭다운 (HTML 코드와 동일: 항목이 2개 이상일 때만 표시) */}
            {data && data.type === 'multi-dataset' && data.datasets && data.datasets.length > 1 && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-purple-500/30">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-white mb-1">분석 항목 선택</h2>
                    <p className="text-sm text-purple-200">여러 항목이 감지되었습니다. 시각화할 항목을 선택하세요.</p>
                  </div>
                  <select 
                    value={selectedDatasetIndex}
                    onChange={(e) => handleDatasetChange(Number(e.target.value))}
                    className="bg-purple-900/50 border border-purple-500/50 text-white text-sm rounded-lg focus:ring-purple-400 focus:border-purple-400 block p-3 min-w-[200px]"
                  >
                    {data.datasets.map((ds, idx) => (
                      <option key={idx} value={idx}>{ds.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 통계 카드 */}
            {analysis && data && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-purple-500/30">
                  <p className="text-purple-200 text-sm font-medium mb-2">최고 기록 시점</p>
                  <h3 className="text-2xl font-bold text-blue-400">
                    {(() => {
                      const dataset = data.type === 'multi-dataset'
                        ? (data.datasets[selectedDatasetIndex]?.data || [])
                        : (data.type === 'multi-series' 
                          ? data.series[0]?.data || []
                          : (data.data || []));
                      if (dataset.length === 0) return '-';
                      const maxItem = dataset.reduce((max, item) => {
                        return (item.value || 0) > (max.value || 0) ? item : max;
                      }, dataset[0]);
                      const maxLabel = maxItem.year || maxItem.label || '-';
                      return `${maxLabel} (${maxItem.value?.toLocaleString() || 0})`;
                    })()}
                  </h3>
                </div>
                <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-purple-500/30">
                  <p className="text-purple-200 text-sm font-medium mb-2">최저 기록 시점</p>
                  <h3 className="text-2xl font-bold text-red-400">
                    {(() => {
                      const dataset = data.type === 'multi-dataset'
                        ? (data.datasets[selectedDatasetIndex]?.data || [])
                        : (data.type === 'multi-series' 
                          ? data.series[0]?.data || []
                          : (data.data || []));
                      if (dataset.length === 0) return '-';
                      const minItem = dataset.reduce((min, item) => {
                        return (item.value || Infinity) < (min.value || Infinity) ? item : min;
                      }, dataset[0]);
                      const minLabel = minItem.year || minItem.label || '-';
                      return `${minLabel} (${minItem.value?.toLocaleString() || 0})`;
                    })()}
                  </h3>
                </div>
                <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-purple-500/30">
                  <p className="text-purple-200 text-sm font-medium mb-2">평균 수치</p>
                  <h3 className="text-2xl font-bold text-white">
                    {analysis.stats?.avgValue ? parseFloat(analysis.stats.avgValue).toLocaleString() : '-'}
                  </h3>
                </div>
              </div>
            )}

            {/* 그래프 - HTML 코드처럼 막대 그래프와 꺾은선 그래프를 나란히 표시 */}
            <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6">
              <h2 className="text-2xl font-bold text-white mb-4">{data.name}</h2>
              
              {/* 두 그래프를 나란히 표시 (HTML 코드와 동일) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* 막대 그래프 */}
                <div className="bg-white/5 rounded-2xl p-6 border border-purple-500/20">
                  <h3 className="text-xl font-bold mb-6 text-white flex items-center">
                    <span className="w-2 h-6 bg-blue-500 rounded-full mr-2"></span>
                    막대 그래프 (Bar Chart)
                  </h3>
                  <div className="chart-container">
                    <ChartRender
                      data={{
                        type: data.type === 'multi-dataset' ? 'multi-dataset' : 'single',
                        dataset: data.type === 'multi-dataset'
                          ? (data.datasets[selectedDatasetIndex]?.data || [])
                          : (data.type === 'multi-series' 
                            ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value, originalLabel: s.name })))
                            : (data.data || [])),
                        title: data.name,
                        xLabel: data.xLabel || '항목',
                        yLabel: data.type === 'multi-dataset' 
                          ? (data.datasets[selectedDatasetIndex]?.name || '값')
                          : (data.yLabel || '값')
                      }}
                      chartType="bar"
                      chartDivId="chart-bar"
                    />
                  </div>
                </div>
                
                {/* 꺾은선 그래프 */}
                <div className="bg-white/5 rounded-2xl p-6 border border-purple-500/20">
                  <h3 className="text-xl font-bold mb-6 text-white flex items-center">
                    <span className="w-2 h-6 bg-emerald-500 rounded-full mr-2"></span>
                    꺾은선 그래프 (Line Chart)
                  </h3>
                  <div className="chart-container">
                    <ChartRender
                      data={{
                        type: data.type === 'multi-dataset' ? 'multi-dataset' : 'single',
                        dataset: data.type === 'multi-dataset'
                          ? (data.datasets[selectedDatasetIndex]?.data || [])
                          : (data.type === 'multi-series' 
                            ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value, originalLabel: s.name })))
                            : (data.data || [])),
                        title: data.name,
                        xLabel: data.xLabel || '항목',
                        yLabel: data.type === 'multi-dataset' 
                          ? (data.datasets[selectedDatasetIndex]?.name || '값')
                          : (data.yLabel || '값')
                      }}
                      chartType="line"
                      chartDivId="chart-line"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 데이터 표 */}
            {data && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl overflow-hidden border border-purple-500/30">
                <div className="p-6 border-b border-purple-500/30">
                  <h2 className="text-xl font-bold text-white">상세 데이터 표</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-purple-900/30">
                        <th className="px-6 py-4 text-sm font-semibold text-purple-200 border-b border-purple-500/30">구분</th>
                        <th className="px-6 py-4 text-sm font-semibold text-purple-200 border-b border-purple-500/30">
                          {data.type === 'multi-dataset' 
                            ? data.datasets[selectedDatasetIndex]?.name || '수치'
                            : (data.yLabel || '수치')}
                        </th>
                        <th className="px-6 py-4 text-sm font-semibold text-purple-200 border-b border-purple-500/30">전기 대비 증감</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-500/20">
                      {(() => {
                        const dataset = data.type === 'multi-dataset'
                          ? (data.datasets[selectedDatasetIndex]?.data || [])
                          : (data.type === 'multi-series' 
                            ? (data.series[0]?.data || []).map(p => ({ label: p.year, value: p.value }))
                            : (data.data || []));
                        return dataset.map((item, idx) => {
                          const label = item.year || item.label || '-';
                          const value = item.value !== null && item.value !== undefined ? item.value : null;
                          let trendHtml = '-';
                          
                          if (idx > 0 && value !== null && dataset[idx - 1]?.value !== null && dataset[idx - 1]?.value !== undefined) {
                            const prevValue = dataset[idx - 1].value;
                            const diff = value - prevValue;
                            const isUp = diff > 0;
                            const colorClass = isUp ? 'text-green-400' : (diff < 0 ? 'text-red-400' : 'text-gray-400');
                            const icon = isUp ? '▲' : (diff < 0 ? '▼' : '-');
                            trendHtml = `<span class="${colorClass} font-bold">${icon} ${Math.abs(diff).toLocaleString()}</span>`;
                          }
                          
                          return (
                            <tr key={idx} className="hover:bg-purple-900/20 transition-colors">
                              <td className="px-6 py-4 text-sm text-purple-100 font-medium">{label}</td>
                              <td className="px-6 py-4 text-sm text-white font-bold">
                                {value !== null ? value.toLocaleString() : '-'}
                              </td>
                              <td className="px-6 py-4 text-sm" dangerouslySetInnerHTML={{ __html: trendHtml }}></td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 분석 결과 */}
            {analysis && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-2xl font-bold text-white">📊 분석 결과</h2>
                  <div className="flex gap-2">
                    {!isEditingAnalysis ? (
                      <button
                        onClick={() => {
                          setIsEditingAnalysis(true);
                          setEditedAnalysis(JSON.parse(JSON.stringify(analysis)));
                        }}
                        className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white font-semibold rounded-lg transition text-sm"
                      >
                        ✏️ 수정하기
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setAnalysis(editedAnalysis);
                            setIsEditingAnalysis(false);
                          }}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition text-sm"
                        >
                          ✅ 저장하기
                        </button>
                        <button
                          onClick={() => {
                            setIsEditingAnalysis(false);
                            setEditedAnalysis(null);
                          }}
                          className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg transition text-sm"
                        >
                          ❌ 취소
                        </button>
                        {originalAnalysis && (
                          <button
                            onClick={() => {
                              setAnalysis(JSON.parse(JSON.stringify(originalAnalysis)));
                              setEditedAnalysis(JSON.parse(JSON.stringify(originalAnalysis)));
                            }}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition text-sm"
                          >
                            🔄 원본으로 복구
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {!isEditingAnalysis ? (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-white">
                      <div>
                        <p className="text-purple-200 text-sm">트렌드</p>
                        <p className="text-xl font-bold">{analysis.analysis.direction}</p>
                      </div>
                      <div>
                        <p className="text-purple-200 text-sm">평균값</p>
                        <p className="text-xl font-bold">{analysis.stats.avgValue.toFixed(1)}</p>
                      </div>
                      <div>
                        <p className="text-purple-200 text-sm">최대값</p>
                        <p className="text-xl font-bold">{analysis.stats.maxValue.toFixed(1)}</p>
                      </div>
                      <div>
                        <p className="text-purple-200 text-sm">예측값</p>
                        <p className="text-xl font-bold">{analysis.nextVal !== undefined && !isNaN(analysis.nextVal) ? analysis.nextVal.toFixed(1) : 'N/A'}</p>
                      </div>
                    </div>
                    <p className="text-purple-100 mt-4">{analysis.analysis.desc}</p>
                    
                    {/* 원본과 비교 표시 */}
                    {originalAnalysis && JSON.stringify(analysis) !== JSON.stringify(originalAnalysis) && (
                      <div className="mt-4 p-4 bg-blue-900/30 rounded-lg border border-blue-500/30">
                        <p className="text-blue-200 text-sm font-semibold mb-2">💡 AI 원본 분석과 비교</p>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-purple-200 mb-1">AI 원본:</p>
                            <p className="text-white">트렌드: {originalAnalysis.analysis.direction}</p>
                            <p className="text-white">예측값: {originalAnalysis.nextVal !== undefined && !isNaN(originalAnalysis.nextVal) ? originalAnalysis.nextVal.toFixed(1) : 'N/A'}</p>
                          </div>
                          <div>
                            <p className="text-yellow-200 mb-1">내가 수정한 결과:</p>
                            <p className="text-white">트렌드: {analysis.analysis.direction}</p>
                            <p className="text-white">예측값: {analysis.nextVal !== undefined && !isNaN(analysis.nextVal) ? analysis.nextVal.toFixed(1) : 'N/A'}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-purple-200 text-sm mb-2">트렌드</label>
                        <select
                          value={editedAnalysis?.analysis.direction || ''}
                          onChange={(e) => {
                            const newAnalysis = { ...editedAnalysis };
                            newAnalysis.analysis.direction = e.target.value;
                            // 트렌드에 맞는 설명 자동 업데이트
                            if (e.target.value.includes('상승')) {
                              newAnalysis.analysis.desc = '데이터가 점점 증가하는 추세입니다.';
                            } else if (e.target.value.includes('하강')) {
                              newAnalysis.analysis.desc = '데이터가 점점 감소하는 추세입니다.';
                            } else {
                              newAnalysis.analysis.desc = '데이터가 거의 변화하지 않습니다.';
                            }
                            setEditedAnalysis(newAnalysis);
                          }}
                          className="w-full px-3 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400"
                        >
                          <option value="급격한 상승">급격한 상승</option>
                          <option value="뚜렷한 상승">뚜렷한 상승</option>
                          <option value="완만한 상승">완만한 상승</option>
                          <option value="변화 없음">변화 없음</option>
                          <option value="완만한 하강">완만한 하강</option>
                          <option value="뚜렷한 하강">뚜렷한 하강</option>
                          <option value="급격한 하강">급격한 하강</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-purple-200 text-sm mb-2">평균값</label>
                        <input
                          type="number"
                          value={editedAnalysis?.stats.avgValue || ''}
                          onChange={(e) => {
                            const newAnalysis = { ...editedAnalysis };
                            newAnalysis.stats.avgValue = parseFloat(e.target.value) || 0;
                            setEditedAnalysis(newAnalysis);
                          }}
                          className="w-full px-3 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400"
                          step="0.1"
                        />
                      </div>
                      <div>
                        <label className="block text-purple-200 text-sm mb-2">최대값</label>
                        <input
                          type="number"
                          value={editedAnalysis?.stats.maxValue || ''}
                          onChange={(e) => {
                            const newAnalysis = { ...editedAnalysis };
                            newAnalysis.stats.maxValue = parseFloat(e.target.value) || 0;
                            setEditedAnalysis(newAnalysis);
                          }}
                          className="w-full px-3 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400"
                          step="0.1"
                        />
                      </div>
                      <div>
                        <label className="block text-purple-200 text-sm mb-2">예측값</label>
                        <input
                          type="number"
                          value={editedAnalysis?.nextVal !== undefined && !isNaN(editedAnalysis.nextVal) ? editedAnalysis.nextVal : ''}
                          onChange={(e) => {
                            const newAnalysis = { ...editedAnalysis };
                            newAnalysis.nextVal = parseFloat(e.target.value) || 0;
                            setEditedAnalysis(newAnalysis);
                          }}
                          className="w-full px-3 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400"
                          step="0.1"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-purple-200 text-sm mb-2">설명</label>
                      <textarea
                        value={editedAnalysis?.analysis.desc || ''}
                        onChange={(e) => {
                          const newAnalysis = { ...editedAnalysis };
                          newAnalysis.analysis.desc = e.target.value;
                          setEditedAnalysis(newAnalysis);
                        }}
                        rows={3}
                        className="w-full px-3 py-2 bg-purple-900/50 border border-purple-500/50 rounded-lg text-white focus:outline-none focus:border-purple-400 resize-none"
                        placeholder="분석 결과에 대한 설명을 작성해주세요"
                      />
                    </div>
                    <div className="p-3 bg-yellow-900/20 rounded-lg border border-yellow-500/30">
                      <p className="text-yellow-200 text-xs">
                        💡 AI가 분석한 결과를 보고, 그래프를 직접 확인하면서 자신의 판단으로 수정해보세요!
                      </p>
                    </div>
                  </div>
                )}
                
                {/* 검증 과정 AI 원리 설명 */}
                {isEditingAnalysis && (
                  <div className="mt-4 p-4 bg-blue-900/30 rounded-lg border border-blue-500/30">
                    <AIPrincipleAccordion 
                      step="validation" 
                      explanation={getAIPrincipleExplanation('validation', {
                        type: 'single',
                        dataset: data.type === 'multi-series' 
                          ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value })))
                          : (data.data || []),
                        ...analysis
                      })} 
                    />
                  </div>
                )}
              </div>
            )}

            <section className="bg-white/10 p-4 rounded-xl">
              <p>평균, 최댓값, 최솟값, 변화량과 예측값을 OpenAI에 보내 설명을 받아요. 원본 파일과 항목 이름은 보내지 않아요.</p>
              <button type="button" className="mt-3 rounded-lg px-5 py-3 bg-white font-bold text-indigo-900"
                onClick={async e=>{
                  const button=e.currentTarget;
                  button.disabled=true;
                  try {
                    const answer=await generateAIExplanation({dataName:'그래프',slope:analysis.slope,avgValue:analysis.stats.avgValue,
                      maxValue:analysis.stats.maxValue,minValue:analysis.stats.minValue,trend:analysis.analysis.direction,nextVal:analysis.nextVal,
                      dataPoints:analysis.stats.count ?? (data.datasets?.[selectedDatasetIndex]?.data?.length ?? data.data?.length ?? 0)});
                    if(button.isConnected)setAiExplanation(answer||{summary:'설명을 받지 못했어요. 그래프에서 가장 큰 값과 가장 작은 값을 직접 찾아보세요.'});
                  }finally{button.disabled=false;}
                }} key={selectedDatasetIndex}>수치만 보내 설명 받기</button>
            </section>
            {/* AI 설명 */}
            {aiExplanation && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6">
                <h2 className="text-2xl font-bold text-white mb-4">🤖 AI 분석</h2>
                <div className="text-purple-100 space-y-4">
                  <p>{aiExplanation.summary}</p>
                  {aiExplanation.analogy && (
                    <p className="italic text-purple-200">💡 {aiExplanation.analogy}</p>
                  )}
                </div>
              </div>
            )}

            {/* AI 원리 - 전체 과정 설명 */}
            {analysis && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6">
                <h2 className="text-2xl font-bold text-white mb-4">🧠 AI 원리 해석</h2>
                <p className="text-purple-200 mb-4 text-sm">
                  이 데이터를 분석하는 과정에서 사용된 AI 원리들을 알아보세요!
                </p>
                <div className="space-y-2">
                  <AIPrincipleAccordion 
                    step="graph-visualization" 
                    explanation={editedPrincipleExplanations['graph-visualization'] || getAIPrincipleExplanation('graph-visualization', {
                      type: 'single',
                      dataset: data.type === 'multi-series' 
                        ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value })))
                        : (data.data || []),
                      title: data.name,
                      ...analysis
                    }, dynamicExamples['graph-visualization'])}
                    onEdit={(edited) => setEditedPrincipleExplanations({...editedPrincipleExplanations, 'graph-visualization': edited})}
                  />
                  <AIPrincipleAccordion 
                    step="trend-analysis" 
                    explanation={editedPrincipleExplanations['trend-analysis'] || getAIPrincipleExplanation('trend-analysis', {
                      type: 'single',
                      dataset: data.type === 'multi-series' 
                        ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value })))
                        : (data.data || []),
                      title: data.name,
                      ...analysis
                    }, dynamicExamples['trend-analysis'])}
                    onEdit={(edited) => setEditedPrincipleExplanations({...editedPrincipleExplanations, 'trend-analysis': edited})}
                  />
                  <AIPrincipleAccordion 
                    step="ai-explanation" 
                    explanation={editedPrincipleExplanations['ai-explanation'] || getAIPrincipleExplanation('ai-explanation', {
                      type: 'single',
                      dataset: data.type === 'multi-series' 
                        ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value })))
                        : (data.data || []),
                      title: data.name,
                      ...analysis
                    }, dynamicExamples['ai-explanation'])}
                    onEdit={(edited) => setEditedPrincipleExplanations({...editedPrincipleExplanations, 'ai-explanation': edited})}
                  />
                  <AIPrincipleAccordion 
                    step="prediction" 
                    explanation={editedPrincipleExplanations['prediction'] || getAIPrincipleExplanation('prediction', {
                      type: 'single',
                      dataset: data.type === 'multi-series' 
                        ? data.series.flatMap(s => s.data.map(p => ({ label: `${s.name} (${p.year})`, value: p.value })))
                        : (data.data || []),
                      title: data.name,
                      ...analysis
                    }, dynamicExamples['prediction'])}
                    onEdit={(edited) => setEditedPrincipleExplanations({...editedPrincipleExplanations, 'prediction': edited})}
                  />
                </div>
                
                {/* 데이터 기반 원리 설명 */}
                <div className="mt-6 p-4 bg-purple-900/30 rounded-lg border border-purple-500/30">
                  <h3 className="text-lg font-bold text-purple-300 mb-3">💡 이 데이터로 배우는 AI 원리</h3>
                  <div className="text-purple-100 space-y-3 text-sm">
                    <p>
                      <strong className="text-yellow-300">1. 패턴 인식 (Pattern Recognition):</strong><br/>
                      이 데이터에서 "{analysis.analysis.direction}" 패턴을 찾아냈어요. 
                      컴퓨터가 숫자들을 보고 "아, 이건 점점 {analysis.analysis.direction.includes('상승') || analysis.analysis.direction.includes('증가') ? '커지는' : '작아지는'} 패턴이구나!"라고 알아챈 거예요.
                    </p>
                    <p>
                      <strong className="text-yellow-300">2. 선형 회귀 (Linear Regression):</strong><br/>
                      평균적으로 {Math.abs(analysis.slope).toFixed(1)}씩 변하는 패턴을 찾아서, 
                      다음 값이 {analysis.nextVal !== undefined && !isNaN(analysis.nextVal) ? analysis.nextVal.toFixed(1) : '예측 중'}이 될 것으로 예측했어요.
                    </p>
                    <p>
                      <strong className="text-yellow-300">3. 데이터 시각화 (Data Visualization):</strong><br/>
                      숫자들을 그래프로 그려서 눈으로 쉽게 이해할 수 있게 만들었어요. 
                      그래프를 보면 패턴이 한눈에 보이죠!
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 보고서 작성 섹션 */}
            {analysis && !showReportWriter && (
              <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6">
                <h2 className="text-2xl font-bold text-white mb-4">📝 보고서 작성</h2>
                <p className="text-purple-200 mb-4">그래프를 분석하고 보고서를 작성해보세요!</p>
                <button
                  onClick={() => setShowReportWriter(true)}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded-lg transition"
                >
                  보고서 작성하기
                </button>
              </div>
            )}

            {showReportWriter && (
              <ReportWriter key={selectedDatasetIndex}
                analysisResult={{
                  type: 'single',
                  dataset: data.type === 'multi-dataset'
                    ? (data.datasets[selectedDatasetIndex]?.data || [])
                    : (data.type === 'multi-series' 
                      ? data.series.flatMap(s => s.data.map(p => ({ 
                          label: `${s.name} (${p.year})`, 
                          value: p.value,
                          originalLabel: s.name
                        })))
                      : (data.data || [])),
                  title: data.name,
                  xLabel: data.xLabel || '항목',
                  yLabel: data.type === 'multi-dataset' 
                    ? (data.datasets[selectedDatasetIndex]?.name || '값')
                    : (data.yLabel || '값'),
                  ...analysis
                }}
                data={data}
                selectedDatasetIndex={selectedDatasetIndex}
                onBack={() => setShowReportWriter(false)}
                stagedFiles={[]}
              />
            )}

            <button
              onClick={reset}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-6 rounded-lg transition"
            >
              🔄 새로 시작
            </button>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default App;

