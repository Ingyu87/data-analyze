import Chart from 'chart.js/auto';
import React, { useEffect, useRef } from 'react';

const ChartRender = ({ data, chartType = 'line', chartDivId = 'chart-div', onRenderingChange }) => {
  const chartInstanceRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!data) {
      if (onRenderingChange) onRenderingChange(false);
      return;
    }

    // 기존 차트 인스턴스 제거
    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    // ref를 우선 사용, 없으면 ID로 찾기
    const canvas = canvasRef.current || document.getElementById(chartDivId);
    if (!canvas || canvas.tagName !== 'CANVAS') {
      // canvas가 아직 마운트되지 않았을 수 있으므로 잠시 대기
      const timer = setTimeout(() => {
        const canvasRetry = canvasRef.current || document.getElementById(chartDivId);
        if (!canvasRetry || canvasRetry.tagName !== 'CANVAS') {
          console.warn(`Canvas를 찾을 수 없음: ${chartDivId}`);
          if (onRenderingChange) onRenderingChange(false);
          return;
        }
        renderChart(canvasRetry);
      }, 100);
      return () => clearTimeout(timer);
    }

    renderChart(canvas);
  }, [data, chartType, chartDivId, onRenderingChange]);

  const renderChart = (canvas) => {
    if (!canvas || !data) return;

    if (onRenderingChange) onRenderingChange(true);

    // 데이터 추출 (HTML 코드와 동일한 방식)
    let labels = [];
    let values = [];
    let label = '';

    if (data.type === 'multi-dataset') {
      // multi-dataset 타입
      const dataset = data.dataset || [];
      labels = dataset.map(d => d.year || d.label || '');
      values = dataset.map(d => d.value || 0);
      label = data.yLabel || '수치';
    } else if (data.type === 'single') {
      // single 타입
      const dataset = data.dataset || [];
      labels = dataset.map(d => d.year || d.label || '');
      values = dataset.map(d => d.value || 0);
      label = data.yLabel || '수치';
    } else {
      if (onRenderingChange) onRenderingChange(false);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (onRenderingChange) onRenderingChange(false);
      return;
    }

    // HTML 코드와 동일한 설정
    const commonOptions = {
      responsive: true,
      animation: false,
      maintainAspectRatio: false,
      plugins: { 
        legend: { display: true, position: 'top', labels:{color:'#ecfeff'} },
        tooltip: { mode: 'index', intersect: false }
      },
      scales: {
        y: { beginAtZero: chartType==='bar', ticks:{color:'#ecfeff'}, grid: { color: '#b5ddd638' } },
        x: { ticks:{color:'#ecfeff'}, grid: { display: false } }
      }
    };

    if (chartType === 'bar') {
      // 막대 그래프 (HTML 코드와 동일)
      chartInstanceRef.current = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: label,
            data: values,
            backgroundColor: 'rgba(115, 206, 234, 0.95)',
            borderRadius: 8,
            borderWidth: 0
          }]
        },
        options: commonOptions
      });
    } else if (chartType === 'line') {
      // 꺾은선 그래프 (HTML 코드와 동일)
      chartInstanceRef.current = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [{
            label: label,
            data: values,
            borderColor: '#5af4be',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 8,
            fill: true,
            tension: 0
          }]
        },
        options: commonOptions
      });
    }

    if (onRenderingChange) onRenderingChange(false);
  };

  // 컴포넌트 언마운트 시 차트 정리
  useEffect(() => {
    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <canvas 
      id={chartDivId}
      ref={canvasRef}
      className="chart-container"
    />
  );
};

export default ChartRender;
