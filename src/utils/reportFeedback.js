export async function generateReportFeedback(reportData,analysisResult){
  const response=await fetch('/api/ai-explain',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({type:'report-feedback',data:{reportData,analysisResult}})});
  if(!response.ok)throw Error('feedback');
  const result=await response.json();
  if(!result.success||!result.data?.strengths)throw Error('invalid');
  return result.data;
}
