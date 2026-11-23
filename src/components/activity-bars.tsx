export function ActivityBars({days}:{days:{key:string;label:string;count:number}[]}){
  const ceiling=Math.max(1,...days.map(day=>day.count));
  const total=days.reduce((sum,day)=>sum+day.count,0);
  return <div className="study-activity">
    <div className="activity-chart" role="img" aria-label={`7 ngày gần đây: ${days.map(day=>`${day.label}: ${day.count} câu`).join('; ')}`}>
      {days.map((day,index)=><div className="activity-bar" key={day.key}>
        <span className="activity-value">{day.count}</span>
        <div className="activity-track"><div className={`bar ${index===days.length-1?'latest':''}`} style={{height:day.count?`${Math.max(3,day.count/ceiling*100)}%`:'0%'}}/></div>
        <span>{day.label}</span>
      </div>)}
    </div>
    <p className="activity-caption">{total?`${total} câu đã trả lời trong 7 ngày gần đây.`:'Hoàn thành câu đầu tiên để bắt đầu ghi lại nhịp học.'}</p>
  </div>;
}
