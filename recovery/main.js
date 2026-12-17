const $=id=>document.getElementById(id),d=document.querySelector('dialog'),b=$('body')
const topics=[
['사기 피해로 생긴 빚','송금 기록과 상대방의 설명이 담긴 대화','피해 회복 청구권이 있는지, 돌려받은 돈이 있는지 확인합니다.'],
['주식·코인 투자 손실','대출 실행일과 거래소 입출금 내역','남은 투자자산과 손실 경위, 투자 권유 과정을 정리합니다.'],
['사업 실패와 개인보증','사업 매출·경비 내역, 보증계약서','회사 채무와 본인이 책임질 수 있는 채무를 구분합니다.'],
['생활비와 카드 대금','최근 소득 자료와 고정 지출, 카드 명세서','매달 생계에 필요한 비용과 소득이 꾸준히 발생하는지 확인합니다.'],
['전세보증금 미반환','임대차계약서와 종료 통지, 등기 내역','이사 일정과 보증보험 가입 여부, 임대인의 재산과 경매 진행을 확인합니다.'],
['가족의 채무와 상속','가족관계 자료와 상속 또는 보증 관련 문서','상속 사실을 알게 된 날, 상속재산 처분 여부와 보증 경위를 확인합니다.'],
['압류·추심과 경매','법원 문서와 받은 날짜, 집행 일정','진행 중인 집행의 종류와 단계를 먼저 확인합니다.'],
['세금·사업자 대출 연체','체납 내역과 대출 계약서','세금 종류와 발생 시점, 납부 기한을 나누어 검토합니다.'],
['어디서 시작할지 모르겠어요','채권자별 채무 금액과 주요 재산 목록','채무가 늘어난 시점과 현재 소득, 가장 급한 문제부터 파악합니다.']]
const icons=[
'M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M12 7v5m0 4v.1',
'M3 4v16h18 M6 7l5 5 3-3 7 7m-5 0h5v-5',
'M3 10l2-7h14l2 7q-2 4-6 0-3 4-6 0-4 4-6 0M5 13v8h14v-8M9 21v-6h6v6',
'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M2 10h20M6 15h4',
'M2 11l10-9 10 9M5 10v11h14V10M10 21v-7h4v7',
'M8 3a3 3 0 1 0 .1 0M16 4a3 3 0 1 1-.1 0M2 20v-3a6 5 0 0 1 12 0v3M16 12q6 0 6 6v2',
'M12 2a10 10 0 1 1-.1 0M12 6v6l4 2',
'M5 2h10l4 4v16H5ZM14 2v5h5M9 11h6M9 15h6M9 19h3',
'M12 2a10 10 0 1 1-.1 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17v.1']
const button=(id,t,c='')=>`<button class="${c}" id="${id}">${t}</button>`
const group=(...items)=>'<div class="buttons">'+items.join('')+'</div>'
const on=(id,fn)=>$(id).onclick=fn
function modal(tag,title,content){
 b.innerHTML='<strong>'+tag+'</strong><h2 id="title" tabindex="-1">'+title+'</h2>'+content
 if(!d.open)d.showModal()
 $('title').focus({preventScroll:true});d.scrollTop=0
}
on('close',()=>d.close())
d.addEventListener('close',()=>{if(!d.open)b.replaceChildren()})
function menu(open){$('menu').setAttribute('aria-expanded',String(open));$('nav').classList.toggle('open',open)}
const compactMenu=matchMedia('(max-width:975px)')
function placeNav(){
 menu(false)
 const actions=$('menu').parentElement
 if(compactMenu.matches)actions.after($('nav'))
 else actions.before($('nav'))
}
placeNav()
compactMenu.addEventListener('change',placeNav)
on('menu',()=>menu(!$('nav').classList.contains('open')))
on('nav',()=>menu(false))
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('nav').classList.contains('open')){
  menu(false)
  $('menu').focus()
 }
})
for(const event of ['focusin','click'])document.addEventListener(event,e=>{
 if(!$('menu').contains(e.target)&&!$('nav').contains(e.target))menu(false)
})
function options(id,labels,fn){
 labels.forEach((label,i)=>{
  const item=document.createElement('button')
  item.className='option'
  if(id==='choices')item.innerHTML=`<svg width="27" height="27" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[i]}"/></svg>`
  item.append(label);item.onclick=()=>fn(i);$(id).append(item)
 })
}
const issues=[
['사기 피해와 대출 상환을 나눠 보세요.','피해 회복을 기다리는 동안에도 상환일이 돌아올 수 있습니다. 본인이 빌린 돈과 명의가 도용됐다고 다투는 대출을 구분하고, 반환받을 가능성이 있는 금액을 따로 적어 두세요.'],
['투자 손실과 남은 빚은 다를 수 있습니다.','투자 원금 중 빌린 돈, 남은 자산의 현재 가치, 인출해 돌려받은 금액을 나눠 보세요. 수익 보장이나 거짓 설명이 있었다면 권유 당시의 대화도 확인할 필요가 있습니다.'],
['사업체 빚 중 본인이 책임질 범위부터 확인하세요.','개인사업인지 법인인지, 대출 명의자가 누구인지에 따라 살펴볼 내용이 달라집니다. 법인 명의 대출은 개인보증 여부와 보증 한도를 확인한 뒤 본인 채무를 계산하세요.'],
['생활비 부족과 기존 빚의 상환 부담을 구분하세요.','카드 대금에 지난달 생활비가 포함돼 있다면 같은 지출을 두 번 빼지 않도록 합니다. 새 대출로 갚은 금액은 소득에서 제외하고 한 달의 부족액을 다시 계산해 보세요.'],
['보증금 회수 일정과 대출 만기를 같이 확인하세요.','반환받을 보증금이 있어도 지금 쓸 수 있는 현금과는 다릅니다. 계약 종료일, 이사 계획, 보증보험과 경매 일정을 먼저 확인하세요.'],
['가족의 채무를 내 빚으로 계산하기 전에 확인하세요.','본인이 채무자이거나 보증인인지, 상속이 문제인지 구분해야 합니다. 사망과 상속 사실을 알게 된 날짜와 재산을 처분한 내역이 있다면 우선 정리하세요.'],
['현재 집행이 어느 단계인지가 우선입니다.','급여 압류인지 부동산 경매인지, 이미 집행된 금액이 있는지 확인하세요. 사건번호가 적힌 문서와 받은 날을 정리해 별도 대응이 필요한지 문의하세요.'],
['세금과 금융기관 채무를 분리해 보세요.','세목과 납부 기한, 체납처분 여부를 금융 대출과 나눠 적으세요. 세금까지 모두 같은 방식으로 정리된다고 전제하면 상환 계획이 달라질 수 있습니다.'],
['갚아야 할 금액과 매달 갚을 수 있는 금액을 비교하세요.','채권자별 잔액과 납부일을 먼저 적고, 실제 수입에서 꼭 필요한 지출을 뺀 금액으로 감당할 수 있는지 확인하세요.']]
const questions=[
 ['어떤 문제부터 살펴볼까요?',topics.map(t=>t[0]),'여러 문제가 겹친다면 가장 시급한 항목부터 선택하세요.'],
 ['앞으로도 수입이 이어질까요?',['매달 일정한 수입이 있어요','금액은 달라도 계속 벌 수 있어요','지금은 없지만 다시 일할 예정이에요','당분간 수입을 기대하기 어려워요','아직 잘 모르겠어요'],'급여, 사업소득, 연금 등 반복적으로 들어오는 수입을 기준으로 답하세요.'],
 ['생활비를 빼고 갚을 돈이 남나요?',['약정한 금액을 전부 갚을 수 있어요','일부만 갚을 수 있어요','거의 남지 않거나 부족해요','정확히 계산해 보지 않았어요'],'새로 빌릴 돈은 제외하고 월세, 식비, 의료비 등 필수 지출을 먼저 빼세요.'],
 ['현재 재산으로 빚을 모두 갚을 수 있나요?',['모두 갚을 수 있을 것 같아요','재산보다 빚이 더 많아요','재산 가치나 채무액이 불분명해요'],'예금, 임차보증금, 부동산, 보험 해약환급금 등을 고려하세요.'],
 ['채무 규모는 어느 쪽에 해당하나요?',['무담보 10억 원 이하이고 담보부도 15억 원 이하예요','무담보 10억 원 또는 담보부 15억 원을 초과해요','담보 구분이나 잔액을 모르겠어요'],'두 종류의 채무를 합산하지 않고 따로 비교합니다. 한 종류가 없다면 0원으로 보세요.'],
 ['법원 문서나 급한 일정이 있나요?',['압류·경매가 진행 중이거나 기한이 있어요','현재 없어요','문서를 받았지만 기한을 모르겠어요'],'받은 서류의 송달일과 다음 일정을 확인하는 질문입니다.']]
function assess(a){
 const [i,j,k,m,n,u]=a
 let title,why,next
 if(n===1){
  title='개인회생 한도부터 다시 확인하세요'
  why='선택한 채무액은 개인회생의 금액 기준 중 적어도 하나를 넘습니다. 소득이 있어도 이 기준을 먼저 확인해야 합니다.'
  next='원금과 이자, 담보가 있는 부분과 없는 부분을 채권자별로 구분하고 일반회생이나 파산 등 다른 절차도 상담하세요.'
 }else if(m===0||k===0){
  title='당장 부족한 자금과 전체 채무를 구분하세요'
  why=m===0?'재산으로 빚을 모두 갚을 수 있다고 답하셨습니다. 재산을 실제로 처분할 수 있는 시점과 상환일의 차이가 핵심입니다.':'필수 생활비를 빼고도 약정한 금액을 낼 수 있다고 답하셨습니다. 앞으로도 같은 조건이 이어지는지 확인해야 합니다.'
  next='향후 3개월의 납부일과 실제 쓸 수 있는 자금을 비교하세요. 일시적인 부족이라면 상환 일정 조정 가능성도 살펴보세요.'
 }else if(j===3&&k===2&&m===1){
  title='개인파산·면책을 우선 검토해 보세요'
  why='당분간 소득을 기대하기 어렵고, 생활비를 빼면 상환 여력이 거의 없으며 재산보다 빚이 많은 상황입니다. 정기적으로 갚는 계획을 세우기 어려울 수 있습니다.'
  next='수입이 끊긴 사유와 다시 일할 가능성, 최근 재산 처분과 자금 사용처를 확인하세요. 파산선고와 면책 여부는 별도로 판단합니다.'
 }else if(j<=1&&k===1&&m===1){
  title=n===2?'개인회생을 검토하되 채무액 확인이 필요합니다':'개인회생을 우선 검토해 보세요'
  why='재산보다 빚이 많고 기존 약정대로 전액을 갚기 어렵지만, 계속 들어올 수입으로 매달 일부를 갚을 여력이 있다고 답하셨습니다.'
  next=j===1?'수입이 적은 달에도 감당할 수 있는지 최근 월별 순수입과 필수 지출을 비교하세요.':'실수령액과 가족의 필수 생활비, 보유 재산의 가치를 함께 정리해 변제계획을 세울 수 있는지 확인하세요.'
 }else if(j===2){
  title='소득이 다시 생기는 시점이 중요합니다'
  why='현재 수입과 취업·복직 이후의 예상 수입이 다릅니다. 수입이 시작되는 시점과 계속 받을 수 있는 금액에 따라 검토 방향이 달라집니다.'
  next='근무 시작일과 예상 실수령액을 확인하세요. 일정이 확실하지 않다면 지금의 지급 능력을 기준으로 파산·면책도 함께 상담하세요.'
 }else if(k===2&&j<=1){
  title='소득이 있어도 실제 상환 여력을 확인해야 합니다'
  why='수입은 이어지지만 필수 생활비를 빼면 남는 금액이 거의 없습니다. 소득이 있다는 이유만으로 매달 갚는 계획을 세우기는 어렵습니다.'
  next='고정 지출과 일시적 지출을 나누고, 앞으로도 부족이 계속될 경우 개인회생과 파산·면책을 함께 검토하세요.'
 }else{
  title='지금은 두 절차를 비교할 자료가 더 필요합니다'
  why=[j===4?'앞으로 소득이 이어질지':j===3?'정기소득 없이 상환 재원을 어떻게 마련할지':'',k===3?'필수 지출 후 얼마나 남는지':'',m===2?'재산으로 갚을 수 있는 범위가 어느 정도인지':''].filter(Boolean).join(', ')+' 확인해야 합니다.'
  next='지속적인 수입으로 일부라도 갚을 여력이 있으면 개인회생을, 재산과 소득으로도 계속 갚기 어렵다면 파산·면책을 함께 상담하세요.'
 }
 return {title,why,next,urgent:u!==1||i===6,limit:n===2?'담보별 잔액이 불분명해 개인회생 채무 한도 충족 여부는 확인하지 못했습니다.':''}
}
function start(){ask([],0)}
function ask(a,q){
 const [title,labels,hint]=questions[q]
 modal('자가진단 · '+(q+1)+' / 6',title,`<progress value="${q+1}" max="6"></progress>${q===1?'<div class="note"><b>'+topics[a[0]][0]+'</b><p>'+topics[a[0]][2]+'</p></div>':''}<p>${hint}</p><div id="options"></div>${q?button('back','이전 질문','plain'):'<small>이름과 연락처 없이 진행합니다.</small>'}`)
 options('options',labels,n=>{a[q]=n;if(q===5)result(a);else ask(a,q+1)})
 if(q)on('back',()=>ask(a,q-1))
}
function result(a){
 const [i,j]=a,r=assess(a)
 const urgent=r.urgent?'<div class="note urgent"><b>먼저 할 일 · 송달일과 기한 확인</b><p>법원 문서에 적힌 기한과 집행 일정을 확인하세요. 임박했다면 상담 회신을 기다리지 말고 담당 변호사나 해당 법원에 바로 문의하세요.</p></div>':''
 const documents=[topics[i][1],['급여·연금 수령 내역','월별 매출과 경비 기록','근무 예정일과 예상 급여 자료','수입이 끊긴 경위와 생계 자료','최근 수입 내역'][j],'채권자별 잔액과 담보 내역, 재산 목록']
 modal('진단 결과 · '+topics[i][0],r.title,`<p class="lead">${r.why}</p>${urgent}<div class="note"><b>${issues[i][0]}</b><p>${issues[i][1]}</p></div><div class="panel"><h3>다음으로 확인할 일</h3><p>${r.next} ${r.limit}</p></div><details><summary>내가 고른 답변 확인</summary><ul>${a.map((v,n)=>'<li>'+questions[n][1][v]+'</li>').join('')}</ul></details><h3>상담 준비 목록</h3>${documents.map(t=>`<label class="check"><input type="checkbox">${t}</label>`).join('')}<small>입력한 내용에 따른 예비 안내입니다. 법원의 신청 자격·면책 판단이나 변제액 산정 결과가 아닙니다. <a target="_blank" rel="noreferrer" href="https://swb.scourt.go.kr/rel/guide/personal_r/index.jsp">법원 절차 안내</a></small>`+group(button('book','상담 신청'),button('print','결과 인쇄','plain'),button('reset','다시 진단','plain')))
 const boxes=[...b.querySelectorAll('input[type=checkbox]')]
 on('book',()=>{const checked=boxes.map(box=>box.checked);booking(()=>{result(a);b.querySelectorAll('input[type=checkbox]').forEach((e,n)=>e.checked=checked[n])})})
 on('print',()=>window.print());on('reset',start)
}
options('choices',topics.map(t=>t[0]),i=>ask([i],1))
on('start',start)
function portal(){
 let stage=0
 const flow=[
 ['9월 급여명세서를 보내 주세요','8월과 10월 명세서는 있지만 9월분이 빠져 월별 소득을 확인할 수 없습니다.','회사 급여 담당자에게 9월분을 요청한 뒤 12월 15일까지 사무실에 보내 주세요.','사무실은 자료가 도착하면 귀속월과 지급액을 대조합니다.','가상 명세서 전달하기','자료 요청'],
 ['자료를 보냈습니다. 지금은 기다리시면 됩니다','사무실이 9월 급여명세서를 받았습니다. 아직 법원에 제출한 상태는 아닙니다.','추가로 보내실 자료가 없습니다. 지급액에 차이가 있으면 사무실에서 다시 연락드립니다.','사무실이 9월 명세서의 실수령액 280만 원과 계좌 입금액 300만 원을 비교합니다.','사무실 검토 결과 보기','사무실 검토'],
 ['입금액 차이 20만 원을 설명해 주세요','9월 명세서 누락은 해결됐습니다. 다만 계좌 입금액이 실수령액보다 20만 원 많아 이유를 확인하고 있습니다.','아래 가상 출장비 정산 내역을 확인한 뒤 답변을 전달하세요.','변호사가 급여 외 입금의 성격을 확인하고 보정서에 반영할 예정입니다.','가상 답변과 정산서 전달하기','추가 확인'],
 ['20만 원 차이를 확인했습니다','출장비 정산 내역과 입금 기록을 대조했습니다. 급여 280만 원과 출장비 20만 원이 함께 입금된 것으로 확인했습니다.','현재 하실 일은 없습니다.','담당 변호사가 보정서와 첨부자료를 검토하고 12월 18일 기한 전에 법원에 제출할 예정입니다.','제출 후 상황 보기','변호사 검토'],
 ['이번 보정서를 법원에 제출했습니다','9월 급여 자료와 20만 원 차이에 대한 설명을 12월 17일 법원에 제출했습니다. 이번 자료 보완은 마쳤습니다.','현재 하실 일은 없습니다. 새 법원 문서를 받으면 담당자에게 알려 주세요.','사무실은 법원의 추가 요청 여부를 확인합니다. 법원 심사는 진행 중이며 인가나 면책이 결정된 상태는 아닙니다.','처음부터 다시 보기','법원 심사 중']]
 const history=['12월 10일 · 법원 소득자료 보정 요청 확인','12월 12일 · 9월 급여명세서 수령','12월 13일 · 입금액 20만 원 차이 확인 요청','12월 15일 · 출장비 정산서 대조 완료','12월 17일 · 보정서와 증빙 제출 완료']
 function display(){
  const [title,issue,task,office,action,status]=flow[stage]
  const pos=[0,1,1,2,3][stage]
  modal('My CASE · 가상 개인회생 사건',title,`<div class="between"><span class="tag">${status}</span><small>예시 장면 ${stage+1} / 5</small></div><ol class="steps">${['자료 준비','원인 확인','보정서 검토','제출 완료'].map((s,k)=>`<li class="${k===pos?'now':k<pos?'done':''}">${s}</li>`).join('')}</ol>
  <div class="note"><b>지금 내가 할 일</b><p>${task}</p></div>
  <div class="panel"><h3>${stage>=3?'해결된 내용':'무엇이 문제인가요?'}</h3><p>${issue}</p></div>
  ${stage===2?'<label class="check"><input id="confirmMock" type="checkbox">가상 답변 · 20만 원은 출장비입니다. 정산서를 함께 보냅니다.</label>':''}
  <div class="panel"><h3>사무실에서 하는 일</h3><p>${office}</p></div>
  <dl><dt>사무실 자료 요청 기한</dt><dd>12월 15일</dd><dt>법원 제출기한</dt><dd>12월 18일</dd></dl>
  <p id="err" role="status"></p>${button('advance',action,'full')}
  <details class="gap"><summary>처리 기록 보기</summary><ul class="history">${history.slice(0,stage+1).map(t=>'<li>'+t+'</li>').join('')}</ul></details>
  ${stage?button('prev','이전 장면','plain'):''}<small>가상 사건 체험입니다. 실제 자료가 전송되거나 법원에 접수되지 않습니다.</small>`)
  on('advance',()=>{if(stage===2&&!$('confirmMock').checked){$('err').textContent='예시 답변 확인란에 체크해 주세요.';$('confirmMock').focus();return}stage=(stage+1)%flow.length;display()})
  if(stage)on('prev',()=>{stage--;display()})
 }
 display()
}
on('portal',portal);on('show',portal);document.querySelector('[data-portal]').onclick=portal
const live=location.origin==='https://klawoffice.kr'
const endpoint='/api/recovery-contact'
const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
let widget,loader
function clearWidget(){if(widget!==undefined){window.turnstile?.remove(widget);widget=undefined}}
d.addEventListener('close',()=>{if(!d.open)clearWidget()})
window.addEventListener('pagehide',()=>{
 if(d.open){
  d.close()
  clearWidget()
  b.replaceChildren()
 }
})

// Keep the current tab informed across modal closure and refresh. Never persist form data.
const noticeKey='klaw.callback.v4'
let pendingRequest,notice
function remember(state){
 notice=state?{state,until:Date.now()+30*60*1000}:null
 try{
  if(notice)sessionStorage.setItem(noticeKey,JSON.stringify(notice))
  else sessionStorage.removeItem(noticeKey)
  return true
 }catch{return false}
}
function recentState(){
 if(pendingRequest)return 'pending'
 if(!notice){
  try{notice=JSON.parse(sessionStorage.getItem(noticeKey))}catch{return null}
 }
 if(!notice)return null
 if(!Number.isFinite(notice.until)||notice.until<=Date.now()){remember(null);return null}
 // After a reload a pending request may already have reached the mail service.
 return notice.state==='accepted'?'accepted':'uncertain'
}
async function sendRequest(data){
 try{
  const response=await fetch(endpoint,{method:'POST',referrerPolicy:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(24000)})
  const result=await response.json()
  if(response.ok&&result.accepted===true)return {state:'accepted',replayed:result.replayed===true}
  const code=typeof result.code==='string'?result.code:''
  if(result.rejected===true||code==='MAIL-REJECTED')return {state:'rejected',code}
  if(code.startsWith('VERIFY-')||code==='ORIGIN'||response.status===400||code==='STORAGE')return {state:'rejected',code}
 }catch{}
 return {state:'uncertain'}
}
const office='<a href="mailto:kim@klawoffice.kr">kim@klawoffice.kr</a>'
async function receipt(state,back,when=''){
 const end=back?button('back','진단 결과로 돌아가기','plain'):''
 if(state==='pending'){
  modal('상담 신청','상담 신청을 보내고 있습니다.','<p>창을 닫아도 전송은 계속됩니다. 잠시 후 신청 화면에서 결과를 확인해 주세요.</p>')
  const heading=$('title')
  const result=await pendingRequest
  if(!heading.isConnected||!d.open)return
  state=result.state
 }
 if(state==='rejected'){
  modal('상담 신청','신청을 전송하지 못했습니다.','<p>다시 시도하거나 '+office+'로 문의해 주세요.</p>'+group(button('retry','다시 신청하기'),end))
  on('retry',()=>booking(back))
 }else{
  if(state==='accepted'){
   modal('상담 신청','상담 신청을 보냈습니다.',(when?'<div class="note" id="requestedTime"></div>':'')+
    '<p>예약은 사무실과 통화 후 확정됩니다. 변경 사항은 '+office+'로 알려 주세요.</p>'+group(button('finish','확인'),end))
   if(when)$('requestedTime').textContent=when
  }else{
   modal('상담 신청','발송 여부를 확인하지 못했습니다.',
    '<p>이미 신청이 전달됐을 수 있습니다. 중복 신청을 피하려면 다시 보내지 말고 '+office+'로 접수 여부를 확인해 주세요.</p>'+group(button('finish','확인'),end))
  }
  on('finish',()=>d.close())
 }
 if(back)on('back',back)
}
async function booking(back){
 const end=back?button('back','진단 결과로 돌아가기','plain'):''
 const goBack=()=>{if(back)on('back',()=>{clearWidget();back()})}
 let config={retention:'연락 및 상담 일정 조율이 끝날 때까지'}
 if(live){
  const state=recentState()
  if(state)return receipt(state,back)
  modal('상담 신청','접수 가능 여부를 확인하고 있습니다.','<p id="pending">잠시만 기다려 주세요.</p>')
  const pending=$('pending')
  try{
   const response=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(8000)})
   config=await response.json()
   if(config.version!==4||!config.siteKey||!config.retention||!response.ok)throw Error()
  }catch{
   if(d.open&&pending.isConnected){modal('상담 신청','지금은 온라인 접수가 어렵습니다.','<p>새 신청을 보내지 않았습니다. '+office+'로 문의해 주세요.</p>'+end);goBack()}
   return
  }
  if(!d.open||!pending.isConnected)return
 }
 modal('상담 신청','연락받을 시간을 알려 주세요.',`${live?'':'<div class="note">접수 체험용입니다. 가상 번호로만 진행하며 실제로 전송되지 않습니다.</div>'}
 <label>연락받을 휴대전화 번호<input type="tel" id="phone" maxlength="13" ${live?'autocomplete="tel" placeholder="010-0000-0000"':'readonly value="010-0000-0000"'}></label>
 <label>희망일 · 한국 시간<input type="date" id="day" min="${today()}" value="${today()}"></label>
 <label>통화 가능 시간<span class="pick"><select id="period"><option>시간 협의</option><option>오전</option><option>오후</option></select></span></label>
 <small>전화번호와 희망 일시, 동의 기록을 사무실에 전달합니다. 자가진단 답변은 포함하지 않습니다. 상담 시간은 회신 후 확정됩니다.</small>
 <details><summary>개인정보 수집·이용 안내</summary><p>김동현 변호사 법률사무소는 상담 연락 및 일정 조율을 위해 휴대전화 번호와 희망 일시를 사용합니다.</p><p id="retention"></p>
 <p>중복 발송을 막기 위해 서버에는 임의로 만든 신청 번호와 처리 상태, 만료 시각만 별도로 기록합니다. 30분 뒤 만료되며 이후 보안 확인을 통과한 다음 신청 때 삭제됩니다. 이 탭에는 처리 상태와 만료 시각만 기록해 30분간 확인할 수 있습니다.</p>
 <p>동의를 거부할 수 있으며, 거부할 경우 이 양식으로 연락을 신청할 수 없습니다.</p></details>
 <label class="check"><input id="consent" type="checkbox">상담 연락을 위한 개인정보 수집·이용에 동의합니다.</label>
 <details><summary>메일 발송을 위한 국외 이전 안내</summary><p>신청 시 휴대전화 번호, 희망 일시와 동의 기록을 이메일 전송을 위해 Cloudflare, Inc. (미국, legal@cloudflare.com)에 네트워크로 전송합니다. 처리 기간은 메일 전송 및 관련 보안 처리에 필요한 기간입니다. 동의를 거부하려면 체크하지 마세요. 이 경우 양식 대신 kim@klawoffice.kr로 문의할 수 있습니다.</p></details>
 <label class="check"><input id="overseas" type="checkbox">메일 발송을 위한 개인정보 국외 이전에 동의합니다.</label>
 <div id="verify"></div><p id="err" role="alert"></p>${group(button('request',live?'상담 신청 보내기':'가상 접수 체험'),end)}
 <small>기한이 임박한 사안은 회신을 기다리지 말고 법원이나 담당 변호사에게 바로 확인하세요.</small>`)
 goBack()
 $('retention').textContent='보유·이용 기간 · '+config.retention
 const container=$('verify'),err=$('err'),send=$('request')
 let token='',sending=false
 if(live){
  try{
   send.disabled=true
   err.textContent='보안 확인 중입니다.'
   if(!loader)loader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.onload=resolve;s.onerror=reject;s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';document.head.append(s)})
   await loader
   if(!container.isConnected)return
   widget=window.turnstile.render(container,{sitekey:config.siteKey,action:'callback',size:'flexible',
    callback:t=>{if(!sending){token=t;send.disabled=false;if(err.textContent==='보안 확인 중입니다.')err.textContent=''}},
    'expired-callback':()=>{if(!sending){token='';send.disabled=true}},
    'error-callback':()=>{if(!sending){token='';send.disabled=true;err.textContent='보안 확인에 실패했습니다. 다시 열거나 kim@klawoffice.kr로 문의해 주세요.'}}})
  }catch{loader=null;err.textContent='자동 접수 방지 확인을 불러오지 못했습니다. 새로고침해 주세요.';return}
 }
 send.onclick=async()=>{
  if(sending)return
  const phone=$('phone').value.replace(/[- ]/g,''),day=$('day').value,period=$('period').value
  if(!/^010\d{8}$/.test(phone)||live&&phone==='01000000000'){err.textContent='휴대전화 번호를 확인하세요.';return}
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||day<today()||!$('day').checkValidity()){err.textContent='오늘 또는 이후 날짜를 선택하세요.';return}
  if(!$('consent').checked){err.textContent='연락을 원하시면 수집·이용 안내를 확인하고 동의를 선택해 주세요.';return}
  if(!$('overseas').checked){err.textContent='국외 이전 안내를 확인해 주세요. 동의하지 않으시면 이메일로 문의하실 수 있습니다.';return}
  if(live&&!token){err.textContent='자동 접수 방지 확인을 마쳐 주세요.';return}
  const when='희망 일시　'+day+' · '+period
  if(live){
   const state=recentState()
   if(state)return receipt(state,back)
   if(!crypto.randomUUID||!remember('pending')){
    remember(null)
    err.textContent='이 브라우저에서는 중복 신청을 방지할 수 없어 전송하지 않았습니다. kim@klawoffice.kr로 문의해 주세요.'
    return
   }
   sending=true
   const fields=b.querySelectorAll('input,select,button')
   fields.forEach(field=>field.disabled=true)
   err.textContent='신청 내용을 전송하고 있습니다.'
   pendingRequest=sendRequest({phone,day,period,consent:true,overseas:true,token,requestId:crypto.randomUUID()})
   const result=await pendingRequest
   pendingRequest=null
   remember(result.state==='rejected'?null:result.state)
   if(!container.isConnected||!d.open)return
   if(result.state==='rejected'){
    sending=false
    token=''
    fields.forEach(field=>field.disabled=false)
    send.disabled=true
    err.textContent=result.code.startsWith('VERIFY-')?
     '보안 확인을 마치고 다시 시도해 주세요.':
     '신청을 전송하지 못했습니다. 다시 시도하거나 kim@klawoffice.kr로 문의해 주세요.'
    window.turnstile.reset(widget)
    return
   }
   clearWidget()
   return receipt(result.state,back,result.replayed?'':when)
  }
  modal('상담 신청','가상 접수를 마쳤습니다.','<div class="note" id="requestedTime"></div><p>사무실에 전달된 정보는 없습니다. 실제 서비스에서는 사무실이 희망 시간을 확인한 뒤 전화로 일정을 조율합니다.</p>'+group(button('finish','확인'),end))
  $('requestedTime').textContent=when
  on('finish',()=>d.close());goBack()
 }
}
document.querySelectorAll('[data-book]').forEach(el=>el.onclick=()=>booking())
