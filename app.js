const $=id=>document.getElementById(id), groups=['Захід','Схід','Єдина'], sheet='13T1gdBkmWclRY8MxmjAXSMrWlWOACsdlbHfZYnOFM5c';
const names=['Дівчата 2010','Дівчата 2011','Дівчата 2012','Дівчата 2013','Дівчата 2014','Юнаки 2010','Юнаки 2011','Юнаки 2012','Юнаки 2013','Юнаки 2014'], gids=[0,201,101,203,102,103,206,104,208,105];
let data=null,tab='home',cat='',group='',query='',date='',loading=false;const clean=x=>String(x??'').trim(),esc=x=>clean(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),norm=x=>clean(x).toLocaleLowerCase('uk'),num=x=>clean(x)===''?null:Number(clean(x).replace(',','.')),dateKey=x=>{const m=clean(x).match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')+'T'+(m[4]||'00').padStart(2,'0')+':'+(m[5]||'00'):''};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const displayDate=(v,planned)=>{const d=clean(v);if(!d)return 'Дата погоджується';const isDateOnly=/^\d{1,2}[./-]\d{1,2}[./-]\d{4}(?:\s+0{1,2}:00(?::00)?)?$/.test(d);if(!isDateOnly)return d;return d.replace(/\s+0{1,2}:00(?::00)?$/,'')+(planned?' · час уточнюється':'')};const empty=t=>'<div class="empty">'+esc(t)+'</div>';const bad=x=>/^#(REF!|N\/A|VALUE!|ERROR!|DIV\/0!|NAME\?|NUM!|NULL!)/.test(clean(x));
function validate(c,t,m){if(!clean(t[0]?.[1]).includes('Команда')||!clean(m[0]?.[4]).includes('Команда'))throw Error('Структура таблиці змінилася');const teams=t.slice(1).filter(r=>groups.includes(r[0])&&r[1]),matches=m.slice(1).filter(r=>groups.includes(r[1])&&r[4]&&r[5]&&/^\d+$/.test(r[0])||r[1]==='Плей-оф'&&r[0]&&r[0]!=='ФІНАЛЬНИЙ ЕТАП');if(teams.some(r=>r.some(bad))||matches.some(r=>r.slice(0,15).some(bad)))throw Error('Помилка формул');return {...c,teams,matches}}
function gviz(gid,range){return new Promise((resolve,reject)=>{const cb='league_'+gid+'_'+Math.random().toString(36).slice(2),el=document.createElement('script');let timer;const done=(err,value)=>{clearTimeout(timer);el.remove();delete window[cb];err?reject(err):resolve(value)};window[cb]=r=>{try{if(r.status!=='ok'||!r.table)throw Error('Google Sheets');const rows=r.table.rows.map(r=>r.c.map(v=>v?String(v.f??v.v??''):''));done(null,rows)}catch(e){done(e)}};el.onerror=()=>done(Error('Network'));timer=setTimeout(()=>done(Error('Timeout')),15000);el.src='https://docs.google.com/spreadsheets/d/'+sheet+'/gviz/tq?gid='+gid+'&range='+encodeURIComponent(range)+'&headers=0&tqx='+encodeURIComponent('out:json;responseHandler:'+cb)+'&_='+Date.now();document.head.appendChild(el)})}
function csvParse(s){let rows=[],row=[],cell='',q=false;for(let i=0;i<s.length;i++){let c=s[i];if(q){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}else if(c==='"'&&cell==='')q=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=c}if(cell||row.length){row.push(cell);rows.push(row)}return rows}
async function csvRows(gid,range){
  const r=await fetch('https://docs.google.com/spreadsheets/d/'+sheet+'/export?format=csv&gid='+gid,{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('CSV');
  const s=await r.text();
  if(/^\s*</.test(s))throw Error('CSV');
  const rows=csvParse(s.replace(/^\uFEFF/,'')).slice(3);
  const column=range.endsWith(':Q1000')?4:1;
  if(!clean(rows[0]?.[column]).includes('Команда'))throw Error('Структура CSV');
  return rows.map(row=>row.slice(0,range.endsWith(':Q1000')?17:14));
}
async function getRows(gid,range){
  try{
    const rows=await gviz(gid,range);
    const isMatches=range.endsWith(':Q1000');
    if(!clean(rows[0]?.[isMatches?4:1]).includes('Команда'))throw Error('Структура Google Sheets');
    if(isMatches){
      // GViz infers a single type per column. A mixed numeric/text match ID
      // column loses playoff labels unless the playoff rows are read separately.
      const first=rows.findIndex((row,i)=>i>0&&row[1]==='Плей-оф'&&!clean(row[0]));
      if(first>=0){
        let last=first;
        for(let i=first+1;i<rows.length;i++)if(rows[i][1]==='Плей-оф')last=i;
        const playoff=await gviz(gid,'A'+(first+4)+':B'+(last+4));
        if(playoff.length!==last-first+1)throw Error('Неповний плей-оф');
        for(let i=first;i<=last;i++){
          if(rows[i][1]!=='Плей-оф')continue;
          const row=playoff[i-first];
          if(row[1]!=='Плей-оф'||!clean(row[0]))throw Error('Неповний плей-оф');
          rows[i][0]=row[0];
        }
      }
    }
    return rows;
  }catch{
    return csvRows(gid,range);
  }
}
async function live(){const cs=[];for(let i=0;i<10;i+=2){const batch=await Promise.all([i,i+1].filter(k=>k<10).map(async k=>{const c={id:k,name:names[k],table:gids[k],matchSheet:300+k};const [t,m]=await Promise.all([getRows(c.table,'A4:N44'),getRows(c.matchSheet,'A4:Q1000')]);return validate(c,t,m)}));cs.push(...batch)}return {updatedAt:new Date().toISOString(),categories:cs}}
const all=()=>data.categories.flatMap(c=>c.matches.map(r=>({r,c})));const conditional=(c,r)=>c.id===9&&r[1]==='Плей-оф'&&c.teams.length<4;const stamp=()=>new Date(data.updatedAt).toLocaleString('uk-UA',{timeZone:'Europe/Kyiv'});const metric=(v,n)=>'<div class="metric"><b>'+esc(v)+'</b><span>'+esc(n)+'</span></div>';
const seeds={'ЧФ-1':['Захід 1','Схід 4'],'ЧФ-2':['Схід 2','Захід 3'],'ЧФ-3':['Схід 1','Захід 4'],'ЧФ-4':['Захід 2','Схід 3'],'ПФ-1':['Переможець ЧФ-1','Переможець ЧФ-2'],'ПФ-2':['Переможець ЧФ-3','Переможець ЧФ-4'],'ПФ-5А':['Переможений ЧФ-1','Переможений ЧФ-2'],'ПФ-5Б':['Переможений ЧФ-3','Переможений ЧФ-4'],'За 1 місце':['Переможець ПФ-1','Переможець ПФ-2'],'За 3 місце':['Переможений ПФ-1','Переможений ПФ-2'],'За 5 місце':['Переможець ПФ-5А','Переможець ПФ-5Б'],'За 7 місце':['Переможений ПФ-5А','Переможений ПФ-5Б']};
function match({r,c}){const played=r[14]==='Зіграно',score=played&&num(r[12])!==null&&num(r[13])!==null?esc(r[12])+' : '+esc(r[13]):'VS';let seed=seeds[r[0]]||[];if(c.id>=6&&r[0]==='ПФ-1')seed=['1 місце','4 місце'];if(c.id>=6&&r[0]==='ПФ-2')seed=['2 місце','3 місце'];const sets=played?[0,1,2].map(i=>[r[6+2*i],r[7+2*i]]).filter(p=>p.every(x=>clean(x)!=='')).map(p=>p.map(esc).join(':')).join(', '):'';return '<article class="card match"><div class="meta"><span>'+esc(c.name)+' · '+esc(r[1])+' · '+esc(r[0])+'</span><span>'+esc(r[14]||'До погодження')+(conditional(c,r)?' · Умовно':'')+'</span></div><div class="pair"><strong>'+esc(r[4]||seed[0]||'Учасник не визначений')+'</strong><span class="score">'+score+'</span><strong class="right">'+esc(r[5]||seed[1]||'Учасник не визначений')+'</strong></div><div class="sub">'+esc(displayDate(r[2],r[14]==='Заплановано'))+(r[3]?' · '+esc(r[3]):r[14]==='Заплановано'&&r[2]?' · місце уточнюється':'')+(sets?' · Партії: '+sets:'')+'</div></article>'}

function playedScore(r){
  const a=num(r[12]),b=num(r[13]);
  return r[14]==='Зіграно'&&Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a!==b?[a,b]:null;
}
// Count official group fixtures in the matrix just as Google Sheets does.
// The saved snapshot may not contain Q; when available, use its eligibility flag.
function matrixEligible(r){
  if(r[1]==='Плей-оф')return true;
  const flag=clean(r[16]);
  if(flag==='0'||flag==='1')return flag==='1';
  return !/спаринг|поза заліком/i.test(clean(r[15]));
}
function crossMatrix(c,stage,teams){
  const keys=teams.map(norm), byTeam=new Map(keys.map(key=>[key,new Map()]));
  const rs=c.matches.filter(r=>r[1]===stage).sort((a,b)=>dateKey(a[2]).localeCompare(dateKey(b[2])));
  for(const r of rs){
    const a=norm(r[4]),b=norm(r[5]),score=playedScore(r);
    if(!score||!matrixEligible(r)||a===b||!byTeam.has(a)||!byTeam.has(b))continue;
    for(const [row,col,points] of [[a,b,score],[b,a,[score[1],score[0]]]]){
      const scores=byTeam.get(row).get(col)||[];
      scores.push(points);
      byTeam.get(row).set(col,scores);
    }
  }
  const cells=(key)=>keys.map(other=>{
    if(key===other)return '<td class="cross-self" aria-label="Та сама команда">×</td>';
    const scores=byTeam.get(key).get(other)||[];
    return scores.length?'<td class="cross-played">'+scores.map(p=>'<span class="'+(p[0]>p[1]?'cross-win':'')+'">'+p.join(':')+'</span>').join('')+'</td>':'<td class="cross-unplayed" aria-label="Немає результату">—</td>';
  }).join('');
  const rows=keys.map((key,j)=>({key,j})).filter(({key})=>!query||key.includes(norm(query))||[...byTeam.get(key).keys()].some(other=>other.includes(norm(query))));
  if(!rows.length)return '';
  const label='Перехресна таблиця: '+c.name+' · '+stage;
  return '<div class="cross-block"><h4>Перехресна таблиця</h4><p>Рахунок за партіями: спочатку команда в рядку. «—» означає, що залікового результату немає; «×» позначає ту саму команду. Повторні зустрічі показані одна під одною.</p><div class="scroll cross-scroll" tabindex="0" role="region" aria-label="'+esc(label)+'"><table class="cross-table" aria-label="'+esc(label)+'"><thead><tr><th scope="col">Команда</th>'+teams.map((team,j)=>'<th scope="col" title="'+esc(team)+'"><span aria-hidden="true">'+(j+1)+'</span><span class="cross-sr">'+esc(team)+'</span></th>').join('')+'</tr></thead><tbody>'+rows.map(({key,j})=>'<tr><th scope="row"><span class="cross-number">'+(j+1)+'</span> '+esc(teams[j])+'</th>'+cells(key)+'</tr>').join('')+'</tbody></table></div></div>';
}
function standings(c,group,ts){
  const tr=ts.filter(r=>!query||norm(r[1]).includes(norm(query)));
  const title='<h3>'+esc(c.name)+' · '+esc(group)+'</h3>';
  const stats=tr.length?'<div class="scroll"><table><thead><tr>'+['М','Команда','І','В','П','Очки','Партії','Коеф. п.','М’ячі','Коеф. м.','Фін. місце'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+tr.map(r=>'<tr>'+[r[6],r[1],r[2],r[3],r[4],r[5],[r[7],r[8]].map(x=>x||'0').join(':'),r[9],[r[10],r[11]].map(x=>x||'0').join(':'),r[12],r[13]].map(x=>'<td>'+esc(clean(x)===''?'—':x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'';
  const cross=crossMatrix(c,group,ts.map(r=>r[1]));
  return stats||cross?'<div class="card match">'+title+stats+cross+'</div>':'';
}
function playoffCross(c){
  const teams=new Map();
  for(const r of c.matches){
    if(r[1]==='Плей-оф'&&playedScore(r)&&clean(r[4])&&clean(r[5])){
      for(const team of [r[4],r[5]])teams.set(norm(team),team);
    }
  }
  if(teams.size<2)return '';
  const cross=crossMatrix(c,'Плей-оф',[...teams.values()].sort((a,b)=>a.localeCompare(b,'uk')));
  return cross?'<div class="card match"><h3>'+esc(c.name)+' · Плей-оф</h3>'+cross+'</div>':'';
}

function setTab(t){tab=t;document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===t);if(b.dataset.tab===t)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});render()}
function render(){if(!data)return;$('hero').hidden=tab!=='home';$('filters').hidden=tab==='home';$('date-label').hidden=!['calendar','results','playoff'].includes(tab);$('category').innerHTML='<option value="">Усі номінації</option>'+data.categories.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('');$('category').value=cat;const cs=data.categories.filter(c=>cat===''||String(c.id)===cat),gs=[...new Set(cs.flatMap(c=>c.teams.map(r=>r[0])))];if(['calendar','results','playoff'].includes(tab)||tab==='standings'&&cs.some(c=>c.matches.some(r=>r[1]==='Плей-оф'&&playedScore(r)&&clean(r[4])&&clean(r[5]))))gs.push('Плей-оф');if(!gs.includes(group))group='';$('group').innerHTML='<option value="">Усі групи</option>'+gs.map(g=>'<option>'+esc(g)+'</option>').join('');$('group').value=group;const content=$('content'),ms=all(),arr=ms.filter(({r,c})=>(cat===''||String(c.id)===cat)&&(!group||r[1]===group)&&(!query||norm([r[3],r[4],r[5]].join(' ')).includes(norm(query)))&&(!date||dateKey(r[2]).slice(0,10)===date));
if(tab==='home'){const cond=ms.filter(({r,c})=>conditional(c,r)).length;$('metrics').innerHTML=metric(data.categories.reduce((a,c)=>a+c.teams.length,0),'Командних заявок')+metric(data.categories.length,'Номінацій')+metric(ms.length,'Матчів'+(cond?' · '+cond+' умовні':''))+metric(ms.filter(({r})=>r[14]==='Зіграно'&&num(r[12])!==null&&num(r[13])!==null).length,'Зіграно з рахунком');const up=ms.filter(({r})=>r[14]==='Заплановано'&&dateKey(r[2]).slice(0,10)>=today()&&r[4]&&r[5]).sort((a,b)=>dateKey(a.r[2]).localeCompare(dateKey(b.r[2])));content.innerHTML='<h2>Найближчі матчі</h2>'+(up.length?up.slice(0,12).map(match).join(''):empty('Погоджених майбутніх дат немає.'))+'<h2>Змагальні номінації</h2><div class="grid">'+data.categories.map(c=>'<button class="card category" data-cat="'+c.id+'"><div><b>'+esc(c.name)+'</b><br><span>'+c.teams.length+' заявок · '+c.matches.length+' матчів'+(c.matches.some(r=>conditional(c,r))?' (вкл. умовні)':'')+'</span></div><span>→</span></button>').join('')+'</div>';return}
if(tab==='playoff'){content.innerHTML='<h2>Фінальний етап</h2>'+cs.map(c=>{const a=arr.filter(x=>x.c.id===c.id&&x.r[1]==='Плей-оф');if(!c.matches.some(r=>r[1]==='Плей-оф'))return '<div class="card match"><h3>'+esc(c.name)+'</h3><p>Формат фіналу не визначено.</p></div>';const phases=[['Чвертьфінали',r=>r[0].startsWith('ЧФ')],['Півфінали',r=>r[0].startsWith('ПФ')],['Матчі за місця',r=>r[0].startsWith('За ')]];return '<h3 class="stage">'+esc(c.name)+'</h3>'+(c.teams.length<4?'<p class="notice">Умовний формат: необхідна четверта команда.</p>':'')+'<div class="bracket">'+phases.map(([n,f])=>{const b=a.filter(x=>f(x.r));return b.length?'<section><h3>'+n+'</h3>'+b.map(match).join('')+'</section>':''}).join('')+'</div>'}).join('');return}
if(tab==='calendar'||tab==='results'){const a=arr.filter(({r})=>tab==='results'?r[14]==='Зіграно':r[14]!=='Зіграно');a.sort((x,y)=>tab==='calendar'?(dateKey(x.r[2])||'9999').localeCompare(dateKey(y.r[2])||'9999'):dateKey(y.r[2]).localeCompare(dateKey(x.r[2])));content.innerHTML='<h2>'+(tab==='calendar'?'Календар зустрічей':'Результати')+'</h2><p>Зустрічей: '+a.length+'</p>'+(a.length?a.map(match).join(''):empty('За цими параметрами матчів немає.'));return}
content.innerHTML='<h2>'+(tab==='teams'?'Команди':'Турнірні та перехресні таблиці')+'</h2>'+cs.map(c=>{
  const cards=[...new Set(c.teams.map(r=>r[0]))].filter(g=>!group||g===group).map(g=>{
    const ts=c.teams.filter(r=>r[0]===g).sort((a,b)=>(num(a[6])??999)-(num(b[6])??999)||a[1].localeCompare(b[1],'uk'));
    if(tab!=='teams')return standings(c,g,ts);
    const visible=ts.filter(r=>!query||norm(r[1]).includes(norm(query)));
    return visible.length?'<div class="card match"><h3>'+esc(c.name)+' · '+esc(g)+'</h3>'+visible.map(r=>'<button class="team-link" data-team="'+esc(r[1])+'" data-teamcat="'+c.id+'">'+esc(r[1])+'</button>').join('')+'</div>':'';
  }).join('');
  return cards+(tab==='standings'&&(!group||group==='Плей-оф')?playoffCross(c):'');
}).join('');if(!content.innerHTML.includes('card'))content.innerHTML+=empty('Немає даних за вибраними параметрами.')}
async function load(){if(loading)return;loading=true;$('reload').disabled=true;const s=$('status');s.textContent='Оновлення даних…';try{if(!data){const r=await fetch('./data.json',{cache:'no-store'});if(r.ok){data=await r.json();render();s.textContent='Збережений знімок: '+stamp()+' · перевіряємо оновлення…'}}data=await live();render();s.textContent='Дані Google Sheets: '+stamp()+' · Київський час'}catch(e){s.textContent=data?'Не вдалося синхронізувати. Збережений знімок: '+stamp():'Не вдалося отримати дані.';if(!data)$('content').innerHTML=empty('Спробуйте оновити сторінку або відкрийте офіційну таблицю.')}finally{loading=false;$('reload').disabled=false}}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{group='';setTab(b.dataset.tab)});document.querySelector('.brand').onclick=e=>{e.preventDefault();setTab('home')};$('content').onclick=e=>{const b=e.target.closest('[data-cat]'),t=e.target.closest('[data-team]');if(b){cat=b.dataset.cat;group='';query='';$('query').value='';setTab('standings')}if(t){cat=t.dataset.teamcat;query=t.dataset.team;$('query').value=query;group='';setTab('calendar')}};$('category').onchange=e=>{cat=e.target.value;group='';render()};$('group').onchange=e=>{group=e.target.value;render()};$('query').oninput=e=>{query=e.target.value;render()};$('date').onchange=e=>{date=e.target.value;render()};$('reload').onclick=load;const matrixLink=new URLSearchParams(location.search);
if(matrixLink.get('view')==='standings'){cat=names[matrixLink.get('category')]?matrixLink.get('category'):'';setTab('standings')}else setTab('home');
load();setInterval(()=>{if(!document.hidden)load()},180000);