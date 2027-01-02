/* ===== 스마트스토어 탭 (#smartstore) =====
   - 기존 setMode를 건드리지 않는 독립 스크립트 (AI 사무실 탭과 같은 방식).
   - 데이터: data/smartstore.json.enc — 사무실 Mac의 build_smartstore.py가 네이버 커머스 API로 만들어 올림
     (커머스 API는 등록한 고정 IP에서만 호출돼 GitHub Actions에서는 수집 불가).
   - 게이트/자사몰 비밀번호로 브라우저에서 복호화. 할 일 '했어요'는 이 기기에서 3일 숨김 (광고 할 일과 같은 규칙). */
(function(){
  var DATA_URL='data/smartstore.json.enc';
  var VARS=['감홍','부사','시나노골드','시나노스위트','이지플','양광','홍로','황옥','아리수','골든볼','핑크레이디','엔부','왕림','홍옥','나카노노키라메키','썸머킹','썸머프린스','레드퀸','고이조라','컬러플','감로'];
  var SRC='스마트스토어 API';
  var D=null, inSS=false, wantSS=(location.hash==='#smartstore'), loading=false, ERR='';
  var ALL=false;
  var PD={days:7,custom:null}, CMP={on:true,mode:'prev'}, STRIP=false, STRIP_END=null, PICK=null;

  function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function b64(s){ var bin=atob(s), u=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return u; }
  function decrypt(pw,o){
    return crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey'])
      .then(function(km){ return crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(o.salt),iterations:(o.iter||150000),hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']); })
      .then(function(k){ return crypto.subtle.decrypt({name:'AES-GCM',iv:b64(o.iv)},k,b64(o.ct)); })
      .then(function(pt){ return JSON.parse(new TextDecoder().decode(pt)); });
  }
  function won(n){ n=Math.round(n||0); return n>=10000 ? (Math.round(n/1000)/10).toLocaleString('ko-KR')+'만원' : n.toLocaleString('ko-KR')+'원'; }
  function iso(d){ return new Date(d.getTime()+9*3600e3).toISOString().slice(0,10); }
  function addDays(s,n){ var d=new Date(s+'T00:00:00+09:00'); d.setDate(d.getDate()+n); return iso(d); }
  function md(s){ return s ? (+s.slice(5,7))+'/'+(+s.slice(8,10)) : '—'; }
  function short(nm){ nm=String(nm||''); return nm.length>34 ? nm.slice(0,33)+'…' : nm; }
  function varsIn(t){ t=String(t||''); var o=VARS.filter(function(v){ return t.indexOf(v)>=0; });
    if(o.indexOf('시나노골드')<0&&o.indexOf('시나노스위트')<0&&t.indexOf('시나노')>=0) o.push('시나노골드');
    return o; }
  function rowVars(r,p){ var v=varsIn(r.opt); if(v.length) return v; v=varsIn(p&&p.name); return v.length===1?v:[]; }

  /* ---------- 계산 ---------- */
  function model(){
    var today=iso(new Date()), P={}, by={};
    D.products.forEach(function(p){ P[p.no]=p; by[p.no]={n30:0,q30:0,a30:0,n60p:0,a60p:0,last:''}; });
    var d30=addDays(today,-30), d60=addDays(today,-60);
    var S={n30:0,a30:0,nPrev:0,aPrev:0}, optSold={}, varLast={}, varMonth={}, varFirstLY={};
    var ly0=addDays(today,-365), ly1=addDays(today,-365+42);
    D.daily.forEach(function(r){
      var b=by[r.no]||(by[r.no]={n30:0,q30:0,a30:0,n60p:0,a60p:0,last:''}), net=r.n-r.x;
      if(r.d>=d30){ b.n30+=net; b.q30+=r.q; b.a30+=r.amt; S.n30+=net; S.a30+=r.amt; }
      else if(r.d>=d60){ b.n60p+=net; b.a60p+=r.amt; S.nPrev+=net; S.aPrev+=r.amt; }
      if(net>0&&r.d>b.last) b.last=r.d;
      if(r.d>=d60&&r.q>0){ var k=r.no+'|'+r.opt; optSold[k]=(optSold[k]||0)+r.q; }
      rowVars(r,P[r.no]).forEach(function(v){
        if(r.q<=0) return;
        if(!varLast[v]||r.d>varLast[v]) varLast[v]=r.d;
        var m=r.d.slice(0,7); (varMonth[v]=varMonth[v]||{})[m]=((varMonth[v]||{})[m]||0)+r.q;
        if(r.d>=ly0&&r.d<=ly1&&(!varFirstLY[v]||r.d<varFirstLY[v].d)) varFirstLY[v]={d:r.d};
      });
    });
    return {today:today,P:P,by:by,S:S,optSold:optSold,varLast:varLast,varMonth:varMonth,varFirstLY:varFirstLY};
  }

  /* ---------- 기간 (자사몰 탭과 같은 규칙) ---------- */
  function bounds(){ return {min:D.range[0], max:iso(new Date())}; }
  function nd(a,b){ return Math.round((new Date(b)-new Date(a))/86400000)+1; }
  function periodRange(){
    if(PD.custom) return PD.custom;
    var t=bounds().max;
    if(PD.days===1){ var y=addDays(t,-1); return [y,y]; }
    return [addDays(t,-(PD.days-1)),t];
  }
  function cmpRange(f,t,len){
    if(CMP.mode==='week'){ var k=Math.max(1,Math.ceil(len/7))*7; return [addDays(f,-k),addDays(t,-k)]; }
    return [addDays(f,-len),addDays(f,-1)];
  }
  function sum(f,t){
    var o={amt:0,n:0,x:0,q:0,by:{}};
    D.daily.forEach(function(r){
      if(r.d<f||r.d>t) return;
      var net=r.n-r.x; o.amt+=r.amt; o.n+=net; o.x+=r.x; o.q+=r.q;
      var b=o.by[r.no]||(o.by[r.no]={n:0,amt:0,last:''}); b.n+=net; b.amt+=r.amt; if(net>0&&r.d>b.last) b.last=r.d;
    });
    return o;
  }
  function setRange(f,t){
    var b=bounds(), len=nd(f,t), y=addDays(b.max,-1); PD={days:0,custom:[f,t]};
    [1,7,14,30,60].forEach(function(dd){ if((dd===1&&f===y&&t===y)||(dd>1&&t===b.max&&len===dd)) PD={days:dd,custom:null}; });
    render();
  }
  function shift(dir){
    STRIP_END=null;
    var pr=periodRange(), f=pr[0], t=pr[1], len=nd(f,t), b=bounds();
    var nf=addDays(f,dir*len), nt=addDays(t,dir*len);
    if(dir>0&&nt>b.max){ nt=b.max; nf=addDays(nt,-(len-1)); }
    if(dir<0&&b.min&&nf<b.min){ nf=b.min; nt=addDays(nf,len-1); }
    if(nf===f) return;
    setRange(nf,nt);
  }
  function chipP(a,b,inv){
    if(!CMP.on) return '';
    var w=CMP.mode==='week'?'전주 대비':'전기 대비';
    if(!b) return "<span class='chip flat'>"+w+" —</span>";
    var p=(a-b)/b*100, good=inv?p<0:p>0, cls=Math.abs(p)<1?'flat':(good?'good':'bad');
    return "<span class='chip "+cls+"'>"+w+" "+(p>=0?'▲':'▼')+Math.abs(p).toFixed(1)+"%</span>";
  }
  function rmd(s){ return (+s.slice(5,7))+'월 '+(+s.slice(8,10))+'일'; }
  function periodBar(f,t,len,pf,pt){
    var b=bounds(), act=function(dd){ return !PD.custom&&PD.days===dd?' active':''; };
    var h="<div class='periodbar' id='ssPeriodBar'><div class='pb-row'><div class='pb-nav'>"+
      "<button class='pb-arr' id='ssPbPrev' title='이전 기간 (←)' aria-label='이전 기간'"+(b.min&&f<=b.min?' disabled':'')+">◀</button>"+
      "<button class='pb-label' id='ssPbLabel' title='날짜를 눌러 최근 14일 보기' aria-expanded='"+(STRIP?'true':'false')+"'>"+(len===1?rmd(f)+' 하루':rmd(f)+' ~ '+rmd(t))+" <span style='color:var(--muted);font-weight:500'>▾</span></button>"+
      "<button class='pb-arr' id='ssPbNext' title='다음 기간 (→)' aria-label='다음 기간'"+(t>=b.max?' disabled':'')+">▶</button></div>"+
      "<div class='segs' id='ssSegs'>"+[[1,'어제'],[7,'7일'],[14,'14일'],[30,'30일'],[60,'60일']].map(function(x){ return "<button class='seg"+act(x[0])+"' data-days='"+x[0]+"'>"+x[1]+"</button>"; }).join('')+
      "<button class='seg"+(PD.custom?' active':'')+"' id='ssCustomBtn'>직접</button></div>"+
      "<label class='pb-cmp'><input type='checkbox' id='ssCmpOn'"+(CMP.on?' checked':'')+"> 비교 <select id='ssCmpMode' aria-label='비교 기준'"+(CMP.on?'':' disabled')+">"+
      "<option value='prev'"+(CMP.mode==='prev'?' selected':'')+">전기 (바로 앞 기간)</option><option value='week'"+(CMP.mode==='week'?' selected':'')+">전주 (지난주 같은 요일)</option></select>"+
      "<span style='color:var(--cmp-ink);font-size:11.5px'>"+(CMP.on?'vs '+(len===1?rmd(pf):rmd(pf)+'~'+rmd(pt)):'')+"</span></label></div>"+
      "<div class='dr' id='ssCustom' style='display:none'><input type='date' id='ssDStart' value='"+f+"' min='"+(b.min||'')+"' max='"+b.max+"'>~ <input type='date' id='ssDEnd' value='"+t+"' min='"+(b.min||'')+"' max='"+b.max+"'><button id='ssApply'>적용</button></div>";
    if(STRIP){
      var end=STRIP_END||(t<addDays(b.max,-13)?addDays(t,3):b.max); if(end>b.max) end=b.max;
      if(b.min&&addDays(end,-13)<b.min){ end=addDays(b.min,13); if(end>b.max) end=b.max; }
      STRIP_END=end;
      var days=[]; for(var i=13;i>=0;i--) days.push(addDays(end,-i));
      var vals=days.map(function(d){ return sum(d,d); }), mx=Math.max.apply(null,[1].concat(vals.map(function(v){ return v.amt; })));
      h+="<div class='pb-strip' id='ssStrip'><button class='pb-snav' data-s='-7'"+(b.min&&addDays(end,-13)<=b.min?' disabled':'')+">‹</button>"+
        days.map(function(d,i){ var v=vals[i], dt=new Date(d+'T00:00:00Z'), wd=dt.getUTCDay();
          var cls=['pb-day',(d>=f&&d<=t)?'sel':'',(CMP.on&&d>=pf&&d<=pt)?'cmp':'',(wd%6===0)?'we':'','ttp'].filter(Boolean).join(' ');
          var tip=rmd(d)+'<br>매출 '+won(v.amt)+' · 주문 '+v.n+'건<br><span style=\'opacity:.6\'>누르면 이날 하루 · Shift+클릭이면 기간</span>';
          return "<button class='"+cls+"' data-d='"+d+"' data-tip=\""+tip+"\""+((b.min&&d<b.min)?' disabled':'')+"><span class='bw'><i style='height:"+Math.max(2,Math.round(v.amt/mx*100))+"%'></i></span><span><em>"+(dt.getUTCMonth()+1)+"/</em>"+dt.getUTCDate()+"</span><span>"+'일월화수목금토'[wd]+"</span></button>"; }).join('')+
        "<button class='pb-snav' data-s='7'"+(end>=b.max?' disabled':'')+">›</button></div>";
    }
    h+="<div class='current-range'>선택 기간 "+f+" ~ "+t+" ("+len+"일)"+(CMP.on?' · '+(CMP.mode==='week'?'전주':'전기')+' '+pf+' ~ '+pt:' · 비교 꺼짐')+"</div></div>";
    return h;
  }
  function bindBar(el){
    var $=function(id){ return document.getElementById(id); };
    el.querySelectorAll('#ssSegs .seg[data-days]').forEach(function(b){ b.addEventListener('click',function(){ PD={days:+b.dataset.days,custom:null}; STRIP_END=null; render(); }); });
    $('ssPbPrev').addEventListener('click',function(){ shift(-1); });
    $('ssPbNext').addEventListener('click',function(){ shift(1); });
    $('ssPbLabel').addEventListener('click',function(){ STRIP=!STRIP; STRIP_END=null; render(); });
    $('ssCustomBtn').addEventListener('click',function(){ var c=$('ssCustom'), o=c.style.display==='none'; c.style.display=o?'':'none'; });
    $('ssApply').addEventListener('click',function(){ var a=$('ssDStart').value, z=$('ssDEnd').value; if(!a||!z) return; if(a>z){ var t=a; a=z; z=t; } setRange(a,z); });
    $('ssCmpOn').addEventListener('change',function(e){ CMP.on=e.target.checked; render(); });
    $('ssCmpMode').addEventListener('change',function(e){ CMP.mode=e.target.value; render(); });
    var st=$('ssStrip'); if(st) st.addEventListener('click',function(e){
      var n=e.target.closest('.pb-snav'); if(n&&!n.disabled){ STRIP_END=addDays(STRIP_END,+n.dataset.s); render(); return; }
      var btn=e.target.closest('.pb-day'); if(!btn||btn.disabled) return;
      var d=btn.dataset.d;
      if(e.shiftKey&&PICK){ var a=PICK<d?PICK:d, z=PICK<d?d:PICK; PICK=null; setRange(a,z); return; }
      PICK=d; setRange(d,d);
    });
  }

  function todos(M){
    var out=[], P=M.P, sale=D.products.filter(function(p){ return p.status==='SALE'; });
    var onSaleVar={};  // 품종 → 판매중 상품/옵션에 있는지
    sale.forEach(function(p){ (p.options.length?p.options:[{name:p.name,stock:1,use:true}]).forEach(function(o){ if(o.use!==false&&(o.stock==null||o.stock>0)) varsIn(o.name).concat(p.options.length?[]:varsIn(p.name)).forEach(function(v){ onSaleVar[v]=true; }); }); });

    // 1) 팔리던 옵션이 재고 0 → 주문을 못 받음
    sale.forEach(function(p){ p.options.forEach(function(o){
      if(o.use===false||o.stock==null||o.stock>0) return;
      var sold=0; Object.keys(M.optSold).forEach(function(k){ var a=k.split('|'); if(a[0]===p.no&&a.slice(1).join('|').indexOf(o.name.split(' / ').pop().split(' (')[0])>=0) sold+=M.optSold[k]; });
      if(!sold) return;
      out.push({id:'ss|stock|'+p.no+'|'+o.name, rank:1, title:short(p.name)+' · '+o.name+' 재고 0',
        todo:'재고를 채우세요. 시즌이 끝난 품종이면 옵션을 \'사용 안 함\'으로 바꾸세요.',
        why:[['최근 60일 '+sold+'개 팔린 옵션인데 지금 재고가 0이라 주문을 받을 수 없어요',SRC],['판매가 끊기면 순위 계산에 쓰이는 최근 판매 실적도 줄어요','네이버 판매자 가이드']]});
    }); });

    // 2) 단독 상품을 내린 품종이 다품종 상품 옵션으로는 아직 판매 중 → 재고 없이 주문이 들어올 수 있음
    VARS.forEach(function(v){
      var solo=D.products.filter(function(p){ var vs=varsIn(p.name); return vs.length===1&&vs[0]===v&&!/다품종|혼합|못난이|가정용/.test(p.name); });
      if(!solo.length||solo.some(function(p){ return p.status==='SALE'; })) return;
      var hits=[]; sale.forEach(function(p){ p.options.forEach(function(o){ if(o.use!==false&&(o.stock==null||o.stock>0)&&varsIn(o.name).indexOf(v)>=0) hits.push(o.name); }); });
      if(!hits.length) return;
      var ly=0, lyS=addDays(M.today,-365), lyE=addDays(M.today,-365+60);
      D.daily.forEach(function(r){ if(r.d>=lyS&&r.d<=lyE&&rowVars(r,M.P[r.no]).indexOf(v)>=0) ly+=r.q; });
      var old=addDays(M.today,-300), seen=false;
      D.daily.forEach(function(r){ if(r.d<old&&r.q>0&&rowVars(r,M.P[r.no]).indexOf(v)>=0) seen=true; });
      var hasLY=D.range[0]&&D.range[0]<=lyS&&seen;
      var why=[[v+' 단독 상품 '+solo.length+'개는 모두 판매중지·품절 상태예요',SRC],
               ['아직 판매 중인 옵션 '+hits.length+'개: '+hits.slice(0,2).join(', ')+(hits.length>2?' 외 '+(hits.length-2)+'개':''),SRC],
               ['마지막 판매 '+md(M.varLast[v]),SRC]];
      if(!seen) why.push(['작년 이 시기 판매 기록이 없어 시즌이 끝났는지 데이터로 판단할 수 없어요',SRC]);
      if(hasLY) why.push([ly?'작년 같은 시기(앞으로 두 달) '+ly+'개 팔렸어요. 실재고가 있으면 그대로 둬도 됩니다':'작년 같은 시기(앞으로 두 달)에는 판매가 없었어요',SRC]);
      out.push({id:'ss|season-end|'+v, rank:2, hold:!seen||!!ly, title:v+' 옵션이 다품종 상품에서 아직 판매 중',
        todo:'실재고 시트에서 '+v+' 정품 재고를 확인하세요. 없으면 아래 옵션을 \'사용 안 함\'으로 바꿔 재고 없는 주문을 막으세요.',
        why:why});
    });

    // 3) 작년 이맘때(앞으로 6주) 판매가 시작된 품종인데 지금 판매 중인 상품이 없음 → 미리 상품 준비
    Object.keys(M.varFirstLY).forEach(function(v){
      if(onSaleVar[v]) return;
      var f=M.varFirstLY[v].d, prevDay=addDays(f,-14), had=false;
      D.daily.forEach(function(r){ if(r.d>=addDays(prevDay,-30)&&r.d<prevDay&&rowVars(r,M.P[r.no]).indexOf(v)>=0) had=true; });
      if(had) return;  // 작년에도 계속 팔리던 품종이면 '시작'이 아님
      var m=f.slice(0,7), q=(M.varMonth[v]||{})[m]||0;
      out.push({id:'ss|season-start|'+v+'|'+f.slice(0,4), rank:3, title:v+' 시즌 준비 · 작년 '+md(f)+' 첫 판매',
        todo:v+' 상품을 다시 열 준비를 하세요 (재고 확인, 상품 상태 판매중으로, 대표 사진·옵션 점검). 시즌 초반 판매가 빨리 쌓일수록 순위에 유리합니다.',
        why:[['작년 '+md(f)+'에 첫 판매, 그달 '+q+'개 판매',SRC],['지금은 '+v+'을 파는 상품·옵션이 없어요',SRC]]});
    });

    // 4) 태그에 실제로 팔지 않는 품종이 들어 있음
    sale.forEach(function(p){
      var have=varsIn(p.name+' '+p.options.map(function(o){ return o.name; }).join(' '));
      var bad=(p.tags||[]).filter(function(t){ var v=varsIn(t); return v.length&&v.every(function(x){ return have.indexOf(x)<0; }); });
      if(!bad.length) return;
      out.push({id:'ss|tag|'+p.no+'|'+bad.join(','), rank:4, title:short(p.name)+' 태그 정리',
        todo:'태그 '+bad.map(function(t){ return '\''+t+'\''; }).join(', ')+' 대신 실제 옵션 품종('+have.slice(0,4).join(', ')+') 태그를 넣으세요.',
        why:[['이 상품 옵션에 없는 품종 태그예요',SRC],['태그는 검색어와 상품이 맞는지 판단할 때 쓰여요','네이버 판매자 가이드']]});
    });

    // 5) 같은 상품이 중량별로 나뉘어 판매 실적이 흩어짐 (둘 다 최근 30일 판매 있음)
    var groups={};
    sale.forEach(function(p){ var k=p.name.replace(/\s*\d+(\.\d+)?\s*kg.*$/i,'').replace(/\s+/g,' ').trim(); if(k!==p.name.trim()) (groups[k]=groups[k]||[]).push(p); });
    Object.keys(groups).forEach(function(k){
      var g=groups[k].filter(function(p){ return M.by[p.no]&&M.by[p.no].n30>0; });
      if(g.length<2) return;
      out.push({id:'ss|split|'+g.map(function(p){return p.no;}).sort().join(','), rank:5, hold:true, title:short(k)+' · 중량별 '+g.length+'개 상품으로 나뉨',
        todo:'중량을 옵션으로 둔 상품 하나로 합칠지 검토하세요. 판매 기록이 있는 상품을 남기고 나머지를 옵션으로 옮깁니다.',
        why:g.map(function(p){ return [p.name.match(/\d+(\.\d+)?\s*kg/i)[0]+' 최근 30일 '+M.by[p.no].n30+'건',SRC]; }).concat([['판매 실적은 상품 단위로 쌓여서, 나뉘면 각각의 순위 점수가 낮아져요','네이버 판매자 가이드']])});
    });
    return out.sort(function(a,b){ return a.rank-b.rank; });
  }

  /* ---------- 월 목표 · 작년 대비 · MD 점검 카드 ---------- */
  var LYD=364;  // 작년 같은 요일로 맞추기 위해 52주 전과 비교
  function amtOf(nos,f,t){ var a=0; D.daily.forEach(function(r){ if(r.d>=f&&r.d<=t&&nos.indexOf(r.no)>=0) a+=r.amt; }); return a; }
  function lyOk(f){ return D.range[0]&&addDays(f,-LYD)>=D.range[0]; }
  function pct(a,b){ return b?Math.round((a-b)/b*100):null; }
  function sgn(v){ return v==null?'':(v>0?'+':'')+v+'%'; }
  function goalModel(M){
    var t=M.today, m=t.slice(0,7), y=+t.slice(0,4), mo=+t.slice(5,7), day=+t.slice(8,10);
    var dim=new Date(y,mo,0).getDate(), m0=m+'-01', lyM=(y-1)+'-'+t.slice(5,7);
    var mtd=sum(m0,t).amt, lyMtd=sum(lyM+'-01',lyM+'-'+t.slice(8,10)).amt, lyAll=sum(lyM+'-01',lyM+'-'+String(dim).padStart(2,'0')).amt;
    var hasLY=D.range[0]<=lyM+'-01';
    var done=Math.max(1,day-1), base=sum(m0,addDays(t,-1)).amt;  // 오늘은 집계 중이라 어제까지로 속도 계산
    var pace=day>1?Math.round(base/done*dim):null, G=ls('SS_GOAL',{}), goal=G[m]||0;
    var left=Math.max(0,dim-day+1), need=goal&&left?Math.max(0,(goal-mtd)/left):0;
    return {m:m,mo:mo,day:day,dim:dim,mtd:mtd,lyMtd:hasLY?lyMtd:null,lyAll:hasLY?lyAll:null,pace:pace,goal:goal,need:need,left:left};
  }
  function goalPanel(G){
    var bar=G.goal?Math.min(100,G.mtd/G.goal*100):0, pBar=G.goal&&G.pace?Math.min(100,G.pace/G.goal*100):0;
    var st=G.goal&&G.pace!=null?(G.pace>=G.goal?['목표 달성 예상','good']:['목표 미달 예상','bad']):null;
    var lyTxt=G.lyMtd!=null?"작년 "+G.mo+"월 같은 기간 <b>"+won(G.lyMtd)+"</b> <span class='chip "+(G.mtd>=G.lyMtd?'good':'bad')+"'>"+sgn(pct(G.mtd,G.lyMtd))+"</span>":"작년 같은 기간 데이터 없음";
    return "<div class='panel ss-goal'><div class='sg-top'><h2 style='margin:0'>"+G.mo+"월 매출 목표</h2>"+
      "<label class='sg-in'><input id='ssGoal' type='number' min='0' step='10' inputmode='numeric' value='"+(G.goal?Math.round(G.goal/10000):'')+"' placeholder='"+(G.lyAll?Math.round(G.lyAll/10000):'')+"'>만원</label>"+
      "<button type='button' class='seg' id='ssGoalSave'>저장</button>"+(st?"<span class='chip "+st[1]+"'>"+st[0]+"</span>":"")+
      "<span class='hint' style='margin-left:auto'>출처: 스마트스토어 API · 결제 금액 기준 · 목표는 이 브라우저에 저장</span></div>"+
      (G.goal?"<div class='sg-bar'><i style='width:"+bar.toFixed(1)+"%'></i><em style='left:"+pBar.toFixed(1)+"%' title='월말 예상'></em></div>":"")+
      "<div class='sg-nums'><span>이번 달 <b>"+won(G.mtd)+"</b>"+(G.goal?" / "+won(G.goal)+" ("+Math.round(G.mtd/G.goal*100)+"%)":"")+"</span>"+
      "<span>월말 예상 <b>"+(G.pace!=null?won(G.pace):'—')+"</b> <small>(어제까지 하루 평균 × "+G.dim+"일)</small></span>"+
      "<span>"+lyTxt+"</span>"+
      (G.lyAll!=null?"<span>작년 "+G.mo+"월 전체 <b>"+won(G.lyAll)+"</b></span>":"")+
      (G.goal?"<span>남은 "+G.left+"일 동안 하루 <b>"+won(G.need)+"</b>씩 필요</span>":"<span class='hint'>목표를 넣으면 남은 날 하루에 얼마씩 팔아야 하는지 계산해요"+(G.lyAll?" (빈칸 회색 숫자 = 작년 "+G.mo+"월 전체)":"")+"</span>")+
      "</div></div>";
  }
  function mdChecks(M,K,G){
    var out=[], t=M.today, f=addDays(t,-27), lf=addDays(f,-LYD), lt=addDays(t,-LYD);
    var kwOf={}; K.rows.forEach(function(r){ if(r.p) (kwOf[r.p.no]=kwOf[r.p.no]||[]).push(r); });
    var adOf=function(no){ var o={imp:0,cost:0,kw:0}; Object.keys(K.terms||{}).forEach(function(k){ var b=K.terms[k].by[no]; if(b){ o.imp+=b.imp; o.cost+=b.cost; o.kw++; } }); return o; };
    var sale=D.products.filter(function(p){ return p.status==='SALE'; });

    // 0) 월 목표 미달 예상
    if(G.goal&&G.pace!=null&&G.pace<G.goal*0.95&&G.left>0){
      out.push({id:'md|goal|'+G.m, rank:0, title:G.mo+'월 목표까지 '+won(G.goal-G.pace)+' 부족할 것으로 보여요',
        todo:'남은 '+G.left+'일 동안 하루 '+won(G.need)+'씩 팔아야 해요. 아래 매출 급감 상품과 판매중지 상품부터 처리하세요.',
        why:[['이번 달 '+won(G.mtd)+', 어제까지 하루 평균으로 계산한 월말 예상 '+won(G.pace),SRC]].concat(G.lyMtd!=null?[['작년 같은 기간 '+won(G.lyMtd)+' ('+sgn(pct(G.mtd,G.lyMtd))+')',SRC]]:[])});
    }

    // 1) 작년 같은 4주 대비 매출 급감 상품
    if(lyOk(f)) D.products.forEach(function(p){
      var ly=amtOf([p.no],lf,lt), now=amtOf([p.no],f,t);
      if(ly<300000||now>ly*0.6) return;
      var lyO={}, nowO={};
      D.daily.forEach(function(r){ if(r.no!==p.no) return; var o=(r.d>=lf&&r.d<=lt)?lyO:(r.d>=f&&r.d<=t)?nowO:null; if(!o) return; var e=o[r.opt]||(o[r.opt]={q:0,amt:0}); e.q+=r.q; e.amt+=r.amt; });
      var top=Object.keys(lyO).sort(function(a,b){ return lyO[b].amt-lyO[a].amt; })[0], tl=lyO[top]||{q:0,amt:0}, tn=nowO[top]||{q:0,amt:0};
      var opt=(p.options||[]).filter(function(o){ return top&&(top.indexOf(o.name)>=0||o.name.indexOf(top)>=0); })[0];
      var optSt=!top?'':p.status!=='SALE'?'상품이 '+({SUSPENSION:'판매중지',OUTOFSTOCK:'품절'}[p.status]||p.status)+' 상태':opt?(opt.use===false?'지금 사용 안 함':(opt.stock!=null&&opt.stock<=0)?'지금 재고 0':'지금 판매 중'):'지금 옵션 목록에서 찾지 못함';
      var kws=kwOf[p.no]||[], ad=adOf(p.no);
      var why=[['작년 같은 4주('+md(lf)+'~'+md(lt)+') '+won(ly)+' → 최근 4주 '+won(now)+' ('+sgn(pct(now,ly))+')',SRC]];
      if(top) why.push(['작년 주력 옵션 \''+top+'\' '+tl.q+'개 → 최근 '+tn.q+'개 · '+optSt,SRC]);
      why.push([kws.length?'담당 목표 키워드: '+kws.map(function(r){ var s=r.kw; if(r.mine&&r.mine.imp) s+=' (쇼핑광고 평균 '+(r.mine.rs/r.mine.imp).toFixed(1)+'위)'; if(r.rank) s+=' (일반 '+r.rank+'위)'; return s; }).join(', '):'이 상품을 담당하는 목표 키워드가 없어요','작전판']);
      why.push([K.ar?(ad.imp?'최근 30일 쇼핑광고 노출 '+ad.imp.toLocaleString('ko-KR')+'회 · 광고비 '+won(ad.cost)+' (검색어 '+ad.kw+'개)':'최근 30일 쇼핑광고 노출 0회'):'쇼핑광고 검색어 데이터 수집 전',ADS]);
      var todo=kws.length?'① 네이버 쇼핑에서 \''+kws[0].kw+'\'를 검색해 일반 순위를 작전판에 적으세요. ':'① 작전판에서 이 상품을 맡을 목표 키워드를 정하세요. ';
      todo+=top?'② 작년 주력 옵션 \''+top+'\'이 같은 구성으로 열려 있는지 확인하세요.':'② 상품 상태와 옵션 재고를 확인하세요.';
      if(p.status!=='SALE') todo='재고가 있으면 판매중으로 다시 여세요. 시즌이 끝났으면 작년 이맘때 이 상품을 찾던 수요를 받을 판매 중 상품을 작전판에서 정하세요.';
      out.push({id:'md|drop|'+p.no+'|'+t.slice(0,7), rank:p.status==='SALE'?1:4, title:short(p.name)+' 매출이 작년보다 '+Math.abs(pct(now,ly))+'% 줄었어요', todo:todo, why:why, nos:[p.no]});
      // 1-1) 같은 옵션의 1개당 결제액이 작년보다 10% 이상 오르고 수량이 줄었으면 가격 테스트 제안
      if(top&&tl.q>=5&&tn.q>0){ var u0=tl.amt/tl.q, u1=tn.amt/tn.q;
        if(u1>=u0*1.1&&tn.q<=tl.q*0.6) out.push({id:'md|price|'+p.no+'|'+t.slice(0,7), rank:6, hold:true, test:{period:'2주',ok:'2주 주문이 직전 2주보다 30% 이상 늘면 유지',undo:'기준에 못 미치면 원래 가격으로 되돌리기'},
          title:short(p.name)+' 가격 테스트', todo:'\''+top+'\' 판매가를 작년 수준('+won(u0)+')에 가깝게 2주 동안 낮춰 보세요.',
          why:[['같은 옵션 1개당 결제액 작년 '+won(u0)+' → 지금 '+won(u1)+' ('+sgn(pct(u1,u0))+')',SRC],['같은 기간 판매 수량 '+tl.q+'개 → '+tn.q+'개',SRC],['가격 말고 순위·재고 때문일 수도 있어 바로 바꾸지 말고 테스트로 확인해요',GUIDE]], nos:[p.no]}); }
    });

    // 2) 최근 30일 팔리던 상품이 지금 판매중지·품절
    D.products.forEach(function(p){
      var b=M.by[p.no]; if(p.status==='SALE'||p.status==='DELETED'||!b||b.a30<100000) return;
      var kws=kwOf[p.no]||[];
      out.push({id:'md|off|'+p.no+'|'+p.status, rank:1, title:short(p.name)+' · 팔리던 상품이 '+({SUSPENSION:'판매중지',OUTOFSTOCK:'품절'}[p.status]||p.status)+' 상태',
        todo:'재고가 있으면 판매중으로 다시 여세요. 시즌이 끝났으면 이 상품이 받던 검색 수요를 맡을 판매 중 상품을 작전판에서 지정하세요.',
        why:[['최근 30일 '+won(b.a30)+' · '+b.n30+'건 판매, 마지막 판매 '+md(b.last),SRC],['지금 상태: '+({SUSPENSION:'판매중지',OUTOFSTOCK:'품절'}[p.status]||p.status),SRC]].concat(kws.length?[['목표 키워드 '+kws.map(function(r){ return r.kw; }).join(', ')+'의 담당 상품이에요','작전판']]:[]), nos:[p.no]});
    });

    // 3) 선물 시즌(11~1월 설 전, 8~9월 추석 전)인데 선물 상품 주문 0건
    var mo=+t.slice(5,7);
    if([11,12,1,8,9].indexOf(mo)>=0) sale.forEach(function(p){
      if(!/선물|기프트/.test(p.name)||(M.by[p.no]||{}).n30>0) return;
      var ad=adOf(p.no), sea=mo>=8&&mo<=9?'추석':'설';
      out.push({id:'md|gift|'+p.no+'|'+t.slice(0,7), rank:2, title:short(p.name)+' · '+sea+' 선물 시즌인데 30일 주문 0건',
        todo:sea+' 선물 수요에 맞춰 점검하세요: 대표 이미지(포장된 모습), 상품명에 \'선물세트\', 상세 상단의 배송 마감일 안내. 쇼핑광고에 이 상품이 없으면 등록을 검토하세요.',
        why:[['최근 30일 주문 0건 · 판매가 '+won(p.dprice||p.price),SRC],[K.ar?(ad.imp?'최근 30일 쇼핑광고 노출 '+ad.imp.toLocaleString('ko-KR')+'회':'최근 30일 쇼핑광고 노출 0회 (광고에 없거나 노출되지 않음)'):'쇼핑광고 검색어 데이터 수집 전',ADS],['선물 수요는 명절 2~3주 전에 몰려요',GUIDE]], nos:[p.no]});
    });

    // 4) 태그 0개
    var tagN=sale.filter(function(p){ return (p.tags||[]).length; }), avg=tagN.length?Math.round(tagN.reduce(function(s,p){ return s+p.tags.length; },0)/tagN.length):0;
    sale.forEach(function(p){
      if((p.tags||[]).length) return;
      out.push({id:'md|notag|'+p.no, rank:3, title:short(p.name)+' 태그 0개',
        todo:'태그를 10개까지 채우세요. 목표 키워드와 실제 품종명, 용도(가정용·선물용)부터 넣으세요.',
        why:[['이 상품 태그 0개, 다른 판매 중 상품은 평균 '+avg+'개',SRC],['태그는 검색어와 상품이 맞는지 판단할 때 쓰여요','네이버 판매자 가이드']], nos:[p.no]});
    });
    return out;
  }

  /* ---------- 1페이지 작전판: 목표 키워드 × 담당 상품 × 검색광고 × 순위 ---------- */
  var ADS='검색광고 API', KWT='검색광고 키워드 도구', GUIDE='일반 가이드';
  var DEF_KW=['애플주스 3L','사과즙','못난이 사과','가정용 사과','다품종 사과','혼합사과','사과'];
  function ls(k,d){ try{ var v=JSON.parse(localStorage.getItem(k)||'null'); return v==null?d:v; }catch(e){ return d; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
  function ns(t){ return String(t||'').replace(/\s+/g,'').toLowerCase(); }
  function has(text,kw){ var t=ns(text), k=ns(kw); if(t.indexOf(k)>=0) return true; var w=String(kw).trim().split(/\s+/); return w.length>1&&w.every(function(x){ return t.indexOf(ns(x))>=0; }); }
  function weekKey(d){ var x=new Date(d+'T00:00:00+09:00'), wd=(x.getDay()+6)%7; x.setDate(x.getDate()-wd); return iso(x); }
  function adsAcct(){ var b=window.NAVER_ADS_BUNDLE; if(!b||!b.data) return null; var k=Object.keys(b.data)[0]; return k?b.data[k]:null; }
  function kwList(){ var l=ls('SS_KW',null); if(!l){ l=DEF_KW.map(function(k){ return {kw:k,no:null}; }); lsSet('SS_KW',l); } return l; }
  function ordersOf(nos,f,t){ var n=0; D.daily.forEach(function(r){ if(r.d>=f&&r.d<=t&&nos.indexOf(r.no)>=0) n+=r.n-r.x; }); return n; }
  function pickProduct(kw,M){
    var k=ns(kw), sale=D.products.filter(function(p){ return p.status==='SALE'; });
    var pool=sale.filter(function(p){ return has(p.name,kw); });
    pool.sort(function(a,b){ return ((M.by[b.no]||{}).n30||0)-((M.by[a.no]||{}).n30||0); });
    return pool[0]?pool[0].no:'';
  }
  function kwModel(M){
    var A=adsAcct(), today=M.today, f30=addDays(today,-30), wk=weekKey(today), ranks=ls('SS_RANK',{});
    var vol={}, pl={}, imp={};
    if(A){
      (A.kwOpportunities||[]).forEach(function(o){ (o.items||[]).forEach(function(it){ var k=ns(it.keyword); if(!vol[k]) vol[k]={total:it.total,comp:it.comp,src:KWT}; }); });
      (A.keywordsList||[]).forEach(function(x){ var k=ns(x.keyword);
        vol[k]={total:x.monthlyTotal,comp:x.compIdx,src:KWT};
        var e=pl[k]||(pl[k]={bid:0,pos:x.bidPos||0,on:false,n:0,rnk:null,land:{}}); e.n++; e.bid=Math.max(e.bid,x.bidAmt||0); if(x.status==='ELIGIBLE') e.on=true; if(x.bidPos) e.pos=x.bidPos;
        if(x.avgRnk) e.rnk=e.rnk==null?x.avgRnk:Math.min(e.rnk,x.avgRnk);
        var g=String(x.adgroupName||''); e.land[/스마트스토어/.test(g)?'스마트스토어':/자사몰/.test(g)?'자사몰':'미확인']=1; });
      (A.kwDaily||[]).forEach(function(r){ if(r.date<f30) return; var k=ns(r.kw), e=imp[k]||(imp[k]={imp:0,clk:0,cost:0,conv:0}); e.imp+=r.imp; e.clk+=r.clk; e.cost+=r.cost; e.conv+=r.conv; });
    }
    var shop=null;
    if(A){ shop={imp:0,clk:0,cost:0,conv:0,rev:0}; (A.daily||[]).forEach(function(r){ if(r.ad==='shop'&&r.date>=f30){ shop.imp+=r.imp; shop.clk+=r.clk; shop.cost+=r.cost; shop.conv+=r.conv; shop.rev+=r.rev; } }); }
    // 쇼핑 검색어 보고서: 광고 수집(GitHub Actions)이 bundle.js의 shopTerms에 넣음. 광고 상품 번호(mallProductId)로 스마트스토어 상품과 연결
    var ST=A&&A.shopTerms, AR=null, terms={};
    if(ST&&ST.rows){ var byName={}; D.products.forEach(function(p){ byName[ns(p.name)]=p.no; }); var un=0;
      AR={range:ST.range, unmatched:0, rows:ST.rows.map(function(x){ var no=M.P[x.mall]?x.mall:M.P[x.key]?x.key:(byName[ns(x.pname)]||''); if(!no) un++; return {kw:x.kw,ad:x.ad,no:no,pname:x.pname,img:x.img||'',price:x.price||'',imp:x.imp,clk:x.clk,cost:x.cost,rs:x.rs,conv:x.conv,camt:x.camt}; })};
      AR.unmatched=un; }
    if(AR) (AR.rows||[]).forEach(function(x){ var k2=ns(x.kw), t=terms[k2]||(terms[k2]={kw:x.kw,k:k2,imp:0,clk:0,cost:0,rs:0,conv:0,camt:0,by:{}});
      ['imp','clk','cost','rs','conv','camt'].forEach(function(f){ t[f]+=x[f]||0; });
      var key=x.no||('?'+(x.pname||x.ad)), b=t.by[key]||(t.by[key]={no:x.no,pname:x.pname,img:x.img,price:x.price,imp:0,clk:0,cost:0,rs:0,conv:0,camt:0});
      ['imp','clk','cost','rs','conv','camt'].forEach(function(f){ b[f]+=x[f]||0; }); });
    var list=kwList(), changed=false;
    var rows=list.map(function(o){
      if(o.no==null||(o.no&&!M.P[o.no])){ o.no=pickProduct(o.kw,M); changed=true; }
      var p=M.P[o.no]||null, k=ns(o.kw), tags=(p&&p.tags||[]).map(ns);
      var r=(ranks[o.kw]||{}), wks=Object.keys(r).sort(), cur=r[wk], prevW=wks.filter(function(w){ return w<wk; }).pop();
      return {kw:o.kw, k:k, p:p, vol:vol[k]||null, pl:pl[k]||null, imp:imp[k]||null,
        inName:p?has(p.name,o.kw):false, inTag:(p&&p.tags||[]).some(function(t){ return has(t,o.kw); }),
        o7:p?ordersOf([p.no],addDays(today,-6),today):0, o30:p?ordersOf([p.no],addDays(today,-29),today):0,
        rank:cur, prevRank:prevW?r[prevW]:null, prevWk:prevW, wk:wk,
        term:terms[k]||null, mine:(terms[k]&&p&&terms[k].by[p.no])||null};
    });
    if(changed) lsSet('SS_KW',list);
    var goal={}; rows.forEach(function(r){ goal[r.k]=1; });
    return {rows:rows, shop:shop, hasAds:!!A, wk:wk, ar:AR, terms:terms, goal:goal};
  }
  function kwActions(K,M){
    var out=[];
    K.rows.forEach(function(r){
      var base={kw:r.kw, nos:r.p?[r.p.no]:[]};
      var put=function(o){ for(var k in base) if(o[k]==null) o[k]=base[k]; out.push(o); };
      if(!r.p){ put({id:'kw|noprod|'+r.kw, rank:1, title:'\''+r.kw+'\' 담당 상품 정하기', todo:'작전판에서 이 키워드로 1페이지에 올릴 판매중 상품을 고르세요.', why:[['판매중인 상품 중 이 키워드에 맞는 상품이 없어요',SRC]]}); return; }
      if(r.p.status!=='SALE') put({id:'kw|status|'+r.kw+'|'+r.p.no, rank:1, title:'\''+r.kw+'\' 담당 상품이 판매중이 아님', todo:'담당 상품을 판매중으로 바꾸거나 다른 판매중 상품을 담당으로 고르세요.', why:[['지금 상태: '+({SUSPENSION:'판매중지',OUTOFSTOCK:'품절'}[r.p.status]||r.p.status),SRC]]});
      if(!r.inName) put({id:'kw|name|'+r.kw+'|'+r.p.no, rank:2, title:'상품명에 \''+r.kw+'\' 넣기 · '+short(r.p.name), todo:'상품명 앞부분에 \''+r.kw+'\'를 그대로 넣으세요. 띄어쓰기는 검색어와 같게 맞춥니다.',
        why:[['지금 상품명에 이 키워드가 없어요',SRC],(r.vol?['월 검색량 '+r.vol.total.toLocaleString('ko-KR')+'회 · 경쟁 '+r.vol.comp,r.vol.src]:['이 키워드의 검색량 데이터는 아직 없어요',KWT]),['상품명과 검색어가 맞을수록 검색 결과에 노출될 가능성이 높아요',GUIDE]]});
      if(!r.inTag) put({id:'kw|tag|'+r.kw+'|'+r.p.no, rank:3, title:'태그에 \''+r.kw+'\' 추가 · '+short(r.p.name), todo:'상품 태그에 \''+r.kw+'\'를 추가하세요.',
        why:[['지금 태그에 이 키워드가 없어요',SRC],['태그는 검색어와 상품이 맞는지 판단할 때 쓰여요',GUIDE]]});
      if(r.o7===0) put({id:'kw|sales|'+r.kw+'|'+r.p.no+'|'+K.wk, rank:2, title:'\''+r.kw+'\' 담당 상품 최근 7일 판매 0건', todo:'쇼핑검색광고에 이 상품이 들어 있는지 확인하고, 없으면 추가하세요.',
        why:[['최근 7일 주문 0건 · 30일 '+r.o30+'건',SRC]].concat(K.shop&&K.shop.conv?[['쇼핑검색광고 최근 30일: 광고비 '+won(K.shop.cost)+' → 전환 '+K.shop.conv+'건, 전환 매출 '+won(K.shop.rev)+' (캠페인 합계, 상품별 수치는 없음)',ADS]]:[])});
      var land=r.pl?Object.keys(r.pl.land).join('·'):'';
      if(r.pl&&r.pl.on&&(!r.imp||r.imp.imp===0)&&r.pl.pos&&r.pl.bid<r.pl.pos) put({id:'kw|pl|'+r.kw, rank:4, hold:true, title:'파워링크 \''+r.kw+'\' 노출 0회', todo:land==='스마트스토어'?'스마트스토어로 연결되는 파워링크예요. 입찰가를 3위 예상가 가까이 올릴지, 키워드를 끌지 정하세요.':'입찰가를 올릴지, 키워드를 끌지 정하세요. 이 파워링크는 스마트스토어가 아니라 '+(land||'미확인')+' 쪽 광고그룹이라 스마트스토어 순위에는 직접 도움이 되지 않을 수 있어요.',
        why:[['최근 30일 노출 0회 · 지금 입찰가 '+r.pl.bid.toLocaleString('ko-KR')+'원, 3위 노출 예상 입찰가 '+r.pl.pos.toLocaleString('ko-KR')+'원',ADS],['연결 쇼핑몰: '+(land||'미확인')+' (광고그룹 이름 기준)',ADS]].concat(r.vol?[['월 검색량 '+r.vol.total.toLocaleString('ko-KR')+'회',r.vol.src]]:[])});
      // 광고 탭 '키워드 끄기'와 같은 기준(광고비 2만 원 이상 · 전환 0)에 걸린 목표 키워드: 끄기 전에 결정
      if(r.imp&&r.imp.cost>=20000&&r.imp.conv===0) put({id:'kw|plconf|'+r.kw, rank:3, hold:true, title:'광고 탭 \'끄기\' 제안과 겹침 · 파워링크 \''+r.kw+'\'', todo:'광고 탭은 이 키워드를 끄라고 제안해요. 1페이지 목표 키워드이므로 끌지, 입찰가를 낮춰 유지할지 정하세요.',
        why:[['최근 30일 광고비 '+won(r.imp.cost)+' · 클릭 '+r.imp.clk+'번 · 전환 0건',ADS],['광고 탭의 끄기 기준과 같아요 (광고비 2만 원 이상, 전환 0)','광고 탭']]});
      if(K.ar&&r.mine&&r.mine.cost>=20000&&r.mine.conv===0) put({id:'kw|shconf|'+r.kw+'|'+r.p.no, rank:3, hold:true, title:'쇼핑광고 \''+r.kw+'\' 광고비만 나감', todo:'제외 키워드로 막을지, 1페이지 목표라서 유지할지 정하세요. 유지한다면 상세페이지·가격을 먼저 점검하세요.',
        why:[['최근 30일 광고비 '+won(r.mine.cost)+' · 클릭 '+r.mine.clk+'번 · 전환 0건 · 평균 '+(r.mine.rs/r.mine.imp).toFixed(1)+'위',ADS],['광고 탭의 끄기 기준과 같아요 (광고비 2만 원 이상, 전환 0)','광고 탭']]});
      if(K.ar&&r.p.status==='SALE'&&!r.mine){
        var oth=r.term?Object.keys(r.term.by).map(function(n){ return r.term.by[n]; }).sort(function(a,b){ return b.imp-a.imp; })[0]:null;
        put({id:'kw|shop0|'+r.kw+'|'+r.p.no, rank:3, title:'쇼핑광고에서 \''+r.kw+'\' 검색 시 담당 상품 노출 0회', todo:oth?'다른 상품이 대신 노출되고 있어요. 담당 상품을 바꿀지, 담당 상품을 쇼핑검색광고에 넣을지 정하세요.':'담당 상품이 쇼핑검색광고 광고그룹에 들어 있는지 확인하고, 없으면 추가하세요.',
          why:[['최근 30일 이 검색어로 담당 상품 광고 노출 0회',ADS]].concat(oth?[['대신 노출된 상품: '+short(oth.no&&M.P[oth.no]?M.P[oth.no].name:oth.pname||'확인 불가')+' · 평균 '+(oth.rs/oth.imp).toFixed(1)+'위 · 노출 '+oth.imp.toLocaleString('ko-KR')+'회',ADS]]:[]).concat(r.vol?[['월 검색량 '+r.vol.total.toLocaleString('ko-KR')+'회',r.vol.src]]:[])});
      }
    });
    // 목표가 아닌 검색어: 주문이 나온 것은 목표 후보, 광고비만 나간 것은 제외 키워드 후보 (각 3개)
    var tl=Object.keys(K.terms).map(function(k){ return K.terms[k]; }).filter(function(t){ return !K.goal[t.k]; });
    var topBy=function(t){ return Object.keys(t.by).map(function(n){ return t.by[n]; }).sort(function(a,b){ return b.imp-a.imp; })[0]; };
    var pn=function(b){ return short(b.no&&M.P[b.no]?M.P[b.no].name:b.pname||'확인 불가'); };
    tl.filter(function(t){ return t.conv>=2; }).sort(function(a,b){ return b.camt-a.camt; }).slice(0,3).forEach(function(t){ var b=topBy(t);
      out.push({id:'kw|cand|'+t.k, kw:t.kw, nos:b.no?[b.no]:[], rank:4, title:'\''+t.kw+'\' 목표 키워드 후보', todo:'쇼핑광고에서 주문이 나온 검색어예요. 작전판에 목표 키워드로 추가하고, 노출된 상품의 상품명·태그에 이 검색어가 들어 있는지 확인하세요.',
        why:[['최근 30일 전환 '+t.conv+'건 · 전환 매출 '+won(t.camt)+' · 광고비 '+won(t.cost),ADS],['주로 노출된 상품: '+pn(b)+' · 평균 '+(b.rs/b.imp).toFixed(1)+'위',ADS]].concat(has(b.no&&M.P[b.no]?M.P[b.no].name:'',t.kw)?[]:[['이 상품명에는 아직 이 검색어가 없어요',SRC]])}); });
    tl.filter(function(t){ return t.cost>=20000&&t.conv===0; }).sort(function(a,b){ return b.cost-a.cost; }).slice(0,3).forEach(function(t){ var b=topBy(t);
      out.push({id:'kw|neg|'+t.k, kw:t.kw, nos:[], rank:4, title:'\''+t.kw+'\' 제외 키워드 등록', todo:'쇼핑검색광고 광고그룹에 \''+t.kw+'\'를 제외 키워드로 등록하세요.',
        why:[['최근 30일 광고비 '+won(t.cost)+' · 클릭 '+t.clk+'번 · 전환 0건',ADS],['주로 노출된 상품: '+pn(b),ADS],['광고 탭의 끄기 기준과 같아요 (광고비 2만 원 이상, 전환 0)','광고 탭']]}); });
    var nr=K.rows.filter(function(r){ return r.p&&r.rank==null; }).map(function(r){ return r.kw; });
    if(nr.length) out.push({id:'kw|rank|'+K.wk, rank:5, title:'이번 주 순위 기록 · 키워드 '+nr.length+'개', todo:'네이버 쇼핑에서 '+nr.map(function(k){ return '\''+k+'\''; }).join(', ')+'를 검색해 담당 상품이 몇 위인지 작전판 \'일반 순위\' 칸에 적으세요. 광고 표시 상품은 세지 않습니다.',
      nos:[], why:[['광고 순위는 자동으로 들어오지만, 광고가 아닌 일반 검색 순위는 가져올 수 있는 API가 없어 매주 직접 기록해야 변화를 볼 수 있어요','측정']]});
    return out;
  }
  function kwBoard(K){
    var sale=D.products.filter(function(p){ return p.status==='SALE'; });
    var mark=function(ok,t){ return "<span class='chip "+(ok?'good':'bad')+"' style='margin-right:4px'>"+(ok?'✓ ':'✕ ')+t+"</span>"; };
    var h="<div class='panel' id='ssWar' style='margin-bottom:14px'><h2 style='margin:0 0 4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap'>1페이지 작전판 "+
      "<span style='font-size:12px;font-weight:400;color:var(--muted)'>목표 키워드마다 담당 상품 1개를 정하고, 상품·광고·순위를 한 줄에서 봅니다 · 최근 30일 기준</span></h2>";
    if(!K.hasAds) h+="<div class='hint' style='margin-bottom:8px'>검색광고 데이터를 아직 불러오지 못해 검색량·광고 칸은 비어 있어요.</div>";
    h+="<div style='overflow-x:auto'><table class='ss-tbl ss-war' style='width:100%'><thead><tr><th>목표 키워드</th><th>월 검색량</th><th>담당 상품</th><th>상품 준비</th><th>주문 7일 / 30일</th><th class='ttp' data-tip='쇼핑검색광고에서 이 검색어로 담당 상품이 노출된 평균 광고 순위 (광고 순위 합 ÷ 노출) · 출처: 검색광고 보고서' style='cursor:help'>쇼핑광고 순위 ⓘ</th><th>파워링크 30일</th><th class='ttp' data-tip='광고를 뺀 네이버 쇼핑 검색 순위 · 가져올 API가 없어 주 1회 직접 입력' style='cursor:help'>일반 순위 ⓘ</th><th></th></tr></thead><tbody>"+
      K.rows.map(function(r,i){
        var vol=r.vol?"<b>"+r.vol.total.toLocaleString('ko-KR')+"</b><br><small style='color:var(--muted)'>경쟁 "+esc(r.vol.comp)+"</small>":"<small style='color:var(--muted)'>데이터 없음</small>";
        var sel="<select class='rv-sort ss-kwp' data-i='"+i+"' style='max-width:230px"+(r.p?"":";border-color:var(--red)")+"'><option value=''"+(r.p?'':' selected')+">담당 상품 고르기</option>"+sale.map(function(p){ return "<option value='"+p.no+"'"+(r.p&&r.p.no===p.no?' selected':'')+">"+esc(short(p.name))+"</option>"; }).join('')+(r.p&&r.p.status!=='SALE'?"<option value='"+r.p.no+"' selected>"+esc(short(r.p.name))+" (판매중 아님)</option>":"")+"</select>";
        var prep=r.p?mark(r.inName,'상품명')+mark(r.inTag,'태그')+(r.p.status==='SALE'?'':mark(false,'판매중')):'—';
        var pl=!r.pl?"<small style='color:var(--muted)'>미등록</small>":(r.imp&&r.imp.imp?r.imp.imp.toLocaleString('ko-KR')+"회 · 클릭 "+r.imp.clk:"<span style='color:var(--red)'>노출 0</span>")+"<br><small style='color:var(--muted)'>입찰 "+r.pl.bid.toLocaleString('ko-KR')+" / 3위 "+(r.pl.pos?r.pl.pos.toLocaleString('ko-KR'):'—')+"</small>";
        if(r.pl) pl+=(r.pl.rnk?" · 평균 "+r.pl.rnk+"위":"")+"<br><small style='color:var(--muted)'>→ "+esc(Object.keys(r.pl.land).join('·'))+"</small>";
        var sa=!K.ar?"<small style='color:var(--muted)'>수집 전</small>":r.mine?"<span class='ss-pk'"+peekAttr(r.kw,r.mine)+"><b class='ss-pkl'>평균 "+(r.mine.rs/r.mine.imp).toFixed(1)+"위 🔍</b></span><br><small style='color:var(--muted)'>노출 "+r.mine.imp.toLocaleString('ko-KR')+" · 클릭 "+r.mine.clk+" · 전환 "+r.mine.conv+"</small>":
          (r.term?"<span style='color:var(--red)'>담당 상품 노출 0</span><br><small style='color:var(--muted)'>다른 상품 평균 "+(r.term.rs/r.term.imp).toFixed(1)+"위</small>":"<span style='color:var(--red)'>노출 0</span>");
        var dl=(r.rank!=null&&r.prevRank!=null)?(r.prevRank-r.rank):null;
        var rk="<input type='number' min='1' max='999' class='ss-rank' data-kw='"+esc(r.kw)+"' value='"+(r.rank!=null?r.rank:'')+"' placeholder='위' style='width:58px;padding:5px 6px;border:1px solid var(--line);border-radius:8px;font:inherit;text-align:right'>"+
          (r.prevRank!=null?"<br><small style='color:"+(dl>0?'var(--green)':dl<0?'var(--red)':'var(--muted)')+"'>지난 기록 "+r.prevRank+"위"+(dl?(dl>0?' ▲':' ▼')+Math.abs(dl):'')+"</small>":"");
        return "<tr><td style='text-align:left'><b>"+esc(r.kw)+"</b></td><td>"+vol+"</td><td style='text-align:left'>"+sel+"</td><td style='text-align:left'>"+prep+"</td><td>"+r.o7+" / "+r.o30+"</td><td>"+sa+"</td><td>"+pl+"</td><td>"+rk+"</td><td><button type='button' class='ss-kwdel' data-i='"+i+"' title='키워드 빼기' aria-label='키워드 빼기' style='border:0;background:none;color:var(--muted);cursor:pointer;font-size:14px'>✕</button></td></tr>";
      }).join('')+"</tbody></table></div>"+
      "<div style='display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap'><input id='ssKwNew' placeholder='목표 키워드 추가 (예: 사과즙 50팩)' style='flex:1;min-width:200px;max-width:320px;padding:7px 10px;border:1px solid var(--line);border-radius:9px;font:inherit'><button type='button' class='seg' id='ssKwAdd'>추가</button>"+
      "<span class='hint'>쇼핑광고 순위는 매일 자동으로 들어와요. 일반 순위는 네이버 쇼핑에서 직접 검색해 적어요 (광고 상품 제외). 기록은 이 브라우저에 저장돼요.</span></div></div>";
    h+=termPanel(K);
    return h;
  }
  var TSORT='imp', TALL=false;
  /* 마우스를 올리면 보이는 '광고 영역 노출 예시' 그림: 평균 광고 순위 자리에 우리 상품 사진·이름·가격을 넣어 그림 (실제 화면 캡처 아님) */
  function peekAttr(kw,b){
    var p=b.no&&D.products.filter(function(x){ return x.no===b.no; })[0];
    var d={kw:kw, avg:(b.rs/b.imp).toFixed(1), imp:b.imp, clk:b.clk, conv:b.conv, name:p?p.name:(b.pname||'상품 확인 불가'), img:(p&&p.img)||b.img||'', price:p?(p.dprice||p.price||''):(b.price||'')};
    return " data-peek='"+esc(JSON.stringify(d))+"'";
  }
  function peekHTML(d){
    var avg=+d.avg, n=Math.max(4,Math.min(8,Math.ceil(avg)+1)), at=Math.min(n,Math.max(1,Math.round(avg))), far=avg>8.5, rows='';
    for(var i=1;i<=n;i++){
      if(i===at&&!far||far&&i===n){
        rows+="<div class='pk-row pk-me'><span class='pk-n'>"+(far?'…':i)+"</span>"+(d.img?"<img src='"+esc(d.img)+"' alt='' loading='lazy'>":"<span class='pk-ph'></span>")+
          "<span class='pk-tx'><b>"+esc(d.name)+"</b>"+(d.price?"<em>"+Number(d.price).toLocaleString('ko-KR')+"원</em>":"")+"<small><span class='pk-ad'>광고</span> 선암파머스 · 평균 "+d.avg+"위</small></span></div>";
      } else rows+="<div class='pk-row'><span class='pk-n'>"+i+"</span><span class='pk-ph'></span><span class='pk-tx'><i></i><i style='width:55%'></i><small>다른 판매자 광고</small></span></div>";
    }
    var ctr=d.imp?(d.clk/d.imp*100).toFixed(1):'0';
    // 실제 노출 예시 화면 (assets/ad_examples/shopping.png · 출처 표시). 파일이 없으면 칸을 숨김
    var ex="<div class='pk-ex'><img src='assets/ad_examples/shopping.png' alt='쇼핑검색광고 쇼핑몰 상품형 실제 노출 예시' onerror=\"this.parentNode.style.display='none'\">"+
      "<small>실제 노출 예시 · 쇼핑몰 상품형<br>파란 테두리가 광고 자리 (다른 업체 상품)<br>출처: 마케팅 인사이드(ampm) 광고상품 안내</small></div>";
    return "<div class='pk-h'>'"+esc(d.kw)+"' 검색 시 쇼핑검색광고</div><div class='pk-wrap'>"+ex+
      "<div class='pk-me-col'><div class='pk-s'>우리 상품 위치 (평균 광고 순위로 그린 그림)</div>"+rows+
      "<div class='pk-f'>최근 30일 노출 "+Number(d.imp).toLocaleString('ko-KR')+"회 · 클릭 "+d.clk+"번 (클릭률 "+ctr+"%) · 전환 "+d.conv+"건"+(far?"<br>평균 "+d.avg+"위라 첫 화면 광고 자리 밖으로 밀리는 경우가 많아요.":"")+"<br>순위는 검색할 때마다 바뀌고, 광고 사이에 일반 상품도 섞여 보여요.</div></div></div>";
  }
  function bindPeek(root){
    var box=document.getElementById('ssPeek');
    if(!box){ box=document.createElement('div'); box.id='ssPeek'; document.body.appendChild(box); }
    var show=function(el,e){ try{ box.innerHTML=peekHTML(JSON.parse(el.getAttribute('data-peek'))); }catch(x){ return; } box.style.display='block';
      var r=(el.querySelector('.ss-pkl')||el).getBoundingClientRect(), w=box.offsetWidth, h=box.offsetHeight, x=r.right+12, y=r.top+r.height/2-h/2;
      if(x+w>innerWidth-8) x=Math.max(8,r.left-w-12); if(x<8) x=8; y=Math.max(8,Math.min(y,innerHeight-h-8)); box.style.left=x+'px'; box.style.top=y+'px'; };
    var hide=function(){ box.style.display='none'; };
    root.querySelectorAll('[data-peek]').forEach(function(el){
      el.addEventListener('mouseenter',function(e){ show(el,e); }); el.addEventListener('mouseleave',hide);
      el.addEventListener('click',function(e){ if(box.style.display==='block') hide(); else show(el,e); });
    });
    window.addEventListener('scroll',hide,{passive:true});
  }
  function termPanel(K){
    var h="<div class='panel' id='ssTerms' style='margin-bottom:14px'><h2 style='margin:0 0 4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap'>우리 상품이 노출된 검색어 "+
      "<span style='font-size:12px;font-weight:400;color:var(--muted)'>쇼핑검색광고 · "+(K.ar?esc(K.ar.range[0].slice(5).replace('-','.')+' ~ '+K.ar.range[1].slice(5).replace('-','.')):'최근 30일')+"</span>";
    if(!K.ar) return h+"</h2><div class='td-none'>아직 수집 전이에요. 매일 새벽 광고 데이터 수집(네이버 검색광고 API)이 한 번 돌고 나면 검색어별 광고 순위가 여기에 채워져요.</div></div>";
    h+="<select class='rv-sort' id='ssTSort' style='margin-left:auto'>"+[['imp','노출순'],['conv','전환순'],['cost','광고비순'],['rank','순위순']].map(function(o){ return "<option value='"+o[0]+"'"+(TSORT===o[0]?' selected':'')+">"+o[1]+"</option>"; }).join('')+"</select></h2>";
    var rows=[]; Object.keys(K.terms).forEach(function(k){ var t=K.terms[k]; Object.keys(t.by).forEach(function(n){ var b=t.by[n]; if(b.imp) rows.push({t:t,b:b,avg:b.rs/b.imp}); }); });
    var key={imp:function(r){ return -r.b.imp; },conv:function(r){ return -r.b.camt; },cost:function(r){ return -r.b.cost; },rank:function(r){ return r.avg; }}[TSORT];
    rows.sort(function(a,b){ return key(a)-key(b)||b.b.imp-a.b.imp; });
    if(!rows.length) return h+"<div class='td-none'>최근 30일 동안 쇼핑검색광고 노출 기록이 없어요.</div></div>";
    var show=TALL?rows:rows.slice(0,12);
    h+="<div style='overflow-x:auto'><table class='ss-tbl ss-term' style='width:100%'><thead><tr><th>검색어</th><th>노출된 상품</th><th>평균 광고 순위</th><th>노출</th><th>클릭</th><th>광고비</th><th>전환</th><th>전환 매출</th><th></th></tr></thead><tbody>"+
      show.map(function(r){ var b=r.b, nm=b.no&&D.products.some(function(p){ return p.no===b.no; })?D.products.filter(function(p){ return p.no===b.no; })[0].name:(b.pname||'상품 확인 불가');
        var g=K.goal[r.t.k];
        return "<tr class='ss-pk'"+peekAttr(r.t.kw,b)+"><td><b>"+esc(r.t.kw)+"</b></td><td title='"+esc(nm)+"'>"+esc(short(nm))+"</td><td><b class='ss-pkl'>"+r.avg.toFixed(1)+"위 🔍</b></td><td>"+b.imp.toLocaleString('ko-KR')+"</td><td>"+b.clk.toLocaleString('ko-KR')+"</td><td>"+won(b.cost)+"</td><td>"+(b.conv||'')+"</td><td>"+(b.camt?won(b.camt):'')+"</td><td>"+
          (g?"<span class='chip good'>목표</span>":"<button type='button' class='seg ss-tadd' data-kw='"+esc(r.t.kw)+"' data-no='"+esc(b.no||'')+"' style='padding:3px 9px;font-size:12px'>+ 목표</button>")+"</td></tr>"; }).join('')+
      "</tbody></table></div>"+(rows.length>12?"<button type='button' class='td-more' id='ssTMore'>"+(TALL?'접기':(rows.length-12)+'개 더 보기')+"</button>":"")+
      "<div class='hint' style='margin-top:8px'>평균 광고 순위 = 광고 순위 합 ÷ 노출 (네이버 검색광고 보고서). 광고 영역 안의 위치라서 광고가 아닌 일반 검색 순위와는 달라요. 행에 마우스를 올리면(모바일은 누르면) 노출 위치 예시 그림이 보여요."+(K.ar.unmatched?" 상품을 찾지 못한 광고 "+K.ar.unmatched+"건은 광고 이름으로 표시했어요.":"")+"</div></div>";
    return h;
  }
  function bindWar(){
    document.querySelectorAll('.ss-kwp').forEach(function(s){ s.addEventListener('change',function(){ var l=kwList(); l[+s.dataset.i].no=s.value; lsSet('SS_KW',l); render(); }); });
    document.querySelectorAll('.ss-kwdel').forEach(function(b){ b.addEventListener('click',function(){ var l=kwList(); l.splice(+b.dataset.i,1); lsSet('SS_KW',l); render(); }); });
    document.querySelectorAll('.ss-rank').forEach(function(x){ x.addEventListener('change',function(){ var r=ls('SS_RANK',{}), k=x.dataset.kw, w=weekKey(iso(new Date())); r[k]=r[k]||{}; if(x.value==='') delete r[k][w]; else r[k][w]=+x.value; lsSet('SS_RANK',r); render(); }); });
    var ts=document.getElementById('ssTSort'); if(ts) ts.addEventListener('change',function(){ TSORT=ts.value; render(); });
    var tm=document.getElementById('ssTMore'); if(tm) tm.addEventListener('click',function(){ TALL=!TALL; render(); });
    document.querySelectorAll('.ss-tadd').forEach(function(b){ b.addEventListener('click',function(){ var l=kwList(); if(l.some(function(o){ return ns(o.kw)===ns(b.dataset.kw); })) return; var no=b.dataset.no; l.push({kw:b.dataset.kw,no:no&&D.products.some(function(p){ return p.no===no; })?no:null}); lsSet('SS_KW',l); render(); }); });
    var add=function(){ var v=(document.getElementById('ssKwNew').value||'').trim(); if(!v) return; var l=kwList(); if(l.some(function(o){ return ns(o.kw)===ns(v); })) return; l.push({kw:v,no:null}); lsSet('SS_KW',l); render(); };
    document.getElementById('ssKwAdd').addEventListener('click',add);
    document.getElementById('ssKwNew').addEventListener('keydown',function(e){ if(e.key==='Enter') add(); });
  }

  /* ---------- 화면 ---------- */
  function css(){
    if(document.getElementById('ssCss')) return;
    var st=document.createElement('style'); st.id='ssCss';
    st.textContent=
      '#ssPanel .ss-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px}'+
      '#ssPanel .ss-head h2{font-size:17px;margin:0}'+
      '#ssPanel .ss-note{background:var(--amber-soft);color:#92400e;border-radius:14px;padding:9px 16px;margin-bottom:14px;font-size:12.5px}'+
      '#ssPanel .ss-cal{border-collapse:separate;border-spacing:3px}#ssPanel .ss-cal td,#ssPanel .ss-cal th{text-align:center;padding:6px 4px;font-size:12px;border-bottom:1px solid var(--line)}'+
      '#ssPanel .ss-cal td:first-child,#ssPanel .ss-cal th:first-child{text-align:left;font-weight:700;white-space:nowrap;padding-right:10px}'+
      '#ssPanel .ss-cal td.c{border-radius:6px;color:#027a38;font-weight:700}#ssPanel .ss-cal th.now{color:var(--blue)}'+
      '#ssPanel .ss-tbl td,#ssPanel .ss-tbl th{padding:8px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}'+
      '#ssPanel .ss-tbl td:nth-child(2),#ssPanel .ss-tbl th:nth-child(2){text-align:left;white-space:normal;min-width:180px}#ssPanel .ss-tbl td:first-child{color:var(--muted)}'+
      '#ssPanel .ss-tbl th{font-size:12px;color:var(--muted);font-weight:600}'+
      '#ssPanel .ss-off td{color:#a3aba7}'+
      '#ssPanel .ss-war td,#ssPanel .ss-war th{vertical-align:middle;white-space:nowrap;text-align:left!important;min-width:0!important}#ssPanel .ss-war td:nth-child(5),#ssPanel .ss-war th:nth-child(5){text-align:right!important}#ssPanel .ss-term td,#ssPanel .ss-term th{vertical-align:middle;min-width:0!important}#ssPanel .ss-term td:nth-child(-n+2),#ssPanel .ss-term th:nth-child(-n+2){text-align:left!important}#ssPanel .ss-term td:first-child{color:inherit}#ssPanel .ss-war small{font-size:11px}#ssPanel .ss-bd{display:flex;gap:6px;margin-bottom:10px}#ssPanel .td .td-btns{display:flex;gap:6px}#ssPanel .td .td-st{font-size:11.5px;color:var(--muted);margin-top:6px}#ssPanel .td .td-kw{display:inline-block;font-size:11px;font-weight:700;color:var(--blue);background:#eef4ff;border-radius:6px;padding:1px 6px;margin-right:6px}'+
      '#ssPanel .ss-filter{display:flex;gap:6px;margin-left:auto}'+
      '#ssPanel .ss-pk{cursor:help}#ssPanel tr.ss-pk:hover td{background:#f6faf8}#ssPanel .ss-pkl{border-bottom:1px dashed var(--muted)}'+
      '#ssPeek{position:fixed;z-index:9999;display:none;width:540px;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.16);padding:12px 12px 10px;font-size:12px;pointer-events:none}'+
      '#ssPeek .pk-h{font-weight:700;font-size:13px}#ssPeek .pk-s{color:var(--muted);font-size:11px;margin:2px 0 8px}'+
      '#ssPeek .pk-row{display:flex;gap:8px;align-items:center;padding:6px;border-radius:9px;border:1px solid transparent}'+
      '#ssPeek .pk-me{background:#eefbf3;border-color:#03c75a}#ssPeek .pk-n{width:14px;color:var(--muted);font-weight:700;text-align:center}#ssPeek .pk-me .pk-n{color:#03a64b}'+
      '#ssPeek img,#ssPeek .pk-ph{width:46px;height:46px;border-radius:8px;object-fit:cover;flex:none;background:#eef0ef}'+
      '#ssPeek .pk-tx{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}#ssPeek .pk-tx i{display:block;height:7px;width:85%;background:#eef0ef;border-radius:4px}'+
      '#ssPeek .pk-tx b{font-size:11.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}#ssPeek .pk-tx em{font-style:normal;font-weight:700}'+
      '#ssPeek .pk-tx small{color:var(--muted);font-size:10.5px}#ssPeek .pk-ad{display:inline-block;border:1px solid #b8c0bc;border-radius:3px;padding:0 3px;margin-right:3px;font-size:9.5px}'+
      '#ssPeek .pk-wrap{display:flex;gap:12px;margin-top:8px}#ssPeek .pk-ex{flex:0 0 190px}#ssPeek .pk-ex img{width:100%;height:auto;border-radius:10px;display:block}#ssPeek .pk-ex small{display:block;color:var(--muted);font-size:10px;line-height:1.45;margin-top:4px}#ssPeek .pk-me-col{flex:1;min-width:0}'+'@media(max-width:620px){#ssPeek{width:calc(100vw - 16px)!important}#ssPeek .pk-ex{flex-basis:110px}}'+
      '#ssPeek .pk-f{border-top:1px solid var(--line);margin-top:8px;padding-top:7px;color:var(--ink-2);line-height:1.5;font-size:11px}'+
      '#ssPanel .ss-goal{margin-bottom:14px}#ssPanel .sg-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}'+
      '#ssPanel .sg-in{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--ink-2)}#ssPanel .sg-in input{width:96px;padding:6px 8px;border:1px solid var(--line);border-radius:9px;font:inherit;text-align:right}'+
      '#ssPanel .sg-bar{position:relative;height:10px;background:#eef0ef;border-radius:6px;margin:12px 0 8px}#ssPanel .sg-bar i{position:absolute;left:0;top:0;bottom:0;background:#03c75a;border-radius:6px}#ssPanel .sg-bar em{position:absolute;top:-4px;width:2px;height:18px;background:var(--ink-2)}'+
      '#ssPanel .sg-nums{display:flex;flex-wrap:wrap;gap:6px 22px;font-size:13px;color:var(--ink-2);margin-top:8px}#ssPanel .sg-nums small{color:var(--muted)}'+
      '#ssPanel .td-test{display:inline-block;background:#ede9fe;color:#5b21b6;border-radius:6px;padding:1px 6px;font-size:11px;margin-right:6px}'+
      '#revPanel .ch-tabs .rv-tab{white-space:nowrap;flex:none}'+
      '@media(max-width:760px){#ssPeriodBar{padding:8px 10px;gap:6px;border-radius:12px}#ssPeriodBar .pb-label{min-width:0;flex:1;font-size:12.5px;padding:0 8px}#ssPeriodBar .pb-nav{flex:1 1 100%}}'+
      '@media(max-width:900px){#ssPanel .kpis{grid-template-columns:repeat(2,1fr)}#ssPanel .grid2{grid-template-columns:1fr}}';
    document.head.appendChild(st);
  }
  function box(){
    var el=document.getElementById('ssPanel'); if(el) return el;
    css(); el=document.createElement('div'); el.id='ssPanel'; el.style.display='none';
    document.querySelector('.wrap').appendChild(el); return el;
  }
  function pill(s){ var m={SALE:['판매중','s-OK'],SUSPENSION:['판매중지','s-unknown'],OUTOFSTOCK:['품절','s-PAUSED'],DELETED:['삭제','s-REJECTED']}[s]||[s,'s-unknown']; return "<span class='status-pill "+m[1]+"'>"+m[0]+"</span>"; }

  var TV=null, DON=null, SORT='amt', SHOW='act', BTAB='todo';
  var COLS=['#03c75a','#2563eb','#f59e0b','#7c3aed','#e11d48','#0ea5e9','#84cc16'];
  function man(v){ return Math.abs(v)>=10000?+(v/10000).toFixed(1)+'만':Math.round(v).toLocaleString('ko-KR'); }
  function sub(t){ return "<span style='font-size:12px;font-weight:400;color:var(--muted)'>"+t+"</span>"; }
  function render(){
    var el=box();
    if(TV){ try{ TV.destroy(); }catch(e){} TV=null; }
    if(DON){ DON.destroy(); DON=null; }
    if(!D){ el.innerHTML="<div class='panel'><div class='td-none'>"+(ERR?esc(ERR):'스마트스토어 데이터를 불러오는 중이에요…')+"</div></div>"; return; }
    var M=model(), K=kwModel(M), G=goalModel(M), items=todos(M).concat(kwActions(K,M)).concat(mdChecks(M,K,G)).sort(function(a,b){ return a.rank-b.rank; }), saleN=D.products.filter(function(p){ return p.status==='SALE'; }).length;
    var BD=ls('SS_BOARD',{}), live={}; items.forEach(function(x){ live[x.id]=x; });
    var todoL=items.filter(function(x){ return !x.hold&&!BD[x.id]; }), holdL=items.filter(function(x){ return x.hold&&!BD[x.id]; });
    var pick=function(st){ return Object.keys(BD).filter(function(id){ return BD[id].st===st; }).sort(function(a,b){ return BD[b].t-BD[a].t; }).map(function(id){ return live[id]||BD[id].x; }).filter(Boolean); };
    var doingL=pick('doing'), doneL=pick('done'), open=todoL;
    var stale=(Date.now()-new Date(D.generatedAt))/3600e3>36;
    var pr=periodRange(), f=pr[0], t=pr[1], len=nd(f,t), pc=cmpRange(f,t,len), pf=pc[0], pt=pc[1];
    var C=sum(f,t), Pv=sum(pf,pt), aov=C.n?C.amt/C.n:0, paov=Pv.n?Pv.amt/Pv.n:0;
    var per="선택 기간 <b style='color:var(--ink-2);font-weight:700'>"+f.slice(5).replace('-','.')+' ~ '+t.slice(5).replace('-','.')+"</b>";
    var h="";
    if(stale) h+="<div class='ss-note'>데이터가 하루 넘게 갱신되지 않았어요. 사무실 Mac의 수집 프로그램을 확인해 주세요.</div>";
    if(D.errors&&D.errors.length) h+="<div class='ss-note'>주문 일부를 받지 못한 날이 "+D.errors.length+"일 있어요. 수치가 실제보다 적을 수 있어요.</div>";
    h+=goalPanel(G);
    h+=periodBar(f,t,len,pf,pt);
    var kp=function(label,val,tip,chips){ return "<div class='kpi'><div class='label'>"+label+"</div><div class='value ttp' data-tip='"+esc(tip)+"' style='cursor:help'>"+val+"</div><div class='deltas'>"+chips+"</div></div>"; };
    h+="<div class='kpis'>"+
      kp('매출',won(C.amt),'기간 내 결제된 금액 합계 · 출처: 스마트스토어 API',chipP(C.amt,Pv.amt))+
      kp('주문',C.n.toLocaleString('ko-KR')+'건','취소·반품을 뺀 상품 주문 수 · 출처: 스마트스토어 API',chipP(C.n,Pv.n))+
      kp('객단가',C.n?won(aov):'—','매출 ÷ 주문 · 출처: 스마트스토어 API',C.n?chipP(aov,paov):'')+
      kp('취소·반품',C.x.toLocaleString('ko-KR')+'건','기간 내 취소·반품된 상품 주문 수 · 출처: 스마트스토어 API',chipP(C.x,Pv.x,true))+
    "</div>";
    h+=kwBoard(K);
    // 추이 + 작업 보드 (광고 탭과 같은 배치)
    h+="<div class='grid2' id='ssTrendGrid' style='align-items:start'>"+
      "<div class='panel' id='ssTrendPanel'><h2 style='margin:0 0 12px'>매출·주문 추이 "+sub('스마트스토어 · '+per)+"</h2><div id='ssTrendView'></div></div>"+
      "<div class='panel' id='ssTodoPanel' style='display:flex;flex-direction:column'><div class='td-head'><h2 style='margin:0'>작업 보드</h2><span class='hint'>오늘 기준 · 작전판·재고·시즌·태그 점검</span>"+
      "<a href='https://sell.smartstore.naver.com/' target='_blank' rel='noopener' style='margin-left:auto;font-size:12px;font-weight:700;color:var(--blue);text-decoration:none'>판매자센터 ↗</a></div>"+
      "<div class='ss-bd'>"+[['todo','할 일',todoL.length],['doing','진행 중',doingL.length],['done','완료',doneL.length]].map(function(x){ return "<button type='button' class='seg"+(BTAB===x[0]?' active':'')+"' data-bt='"+x[0]+"'>"+x[1]+" "+x[2]+"</button>"; }).join('')+"</div>"+
      "<div class='opinions' id='ssTodos'></div></div>"+
    "</div>";
    // 상품 분석 (자사몰 탭과 같은 배치)
    var LYS=lyOk(f)?sum(addDays(f,-LYD),addDays(t,-LYD)):null;
    var rows=D.products.map(function(p){ return {p:p,b:C.by[p.no]||{n:0,amt:0,last:''},ly:LYS?((LYS.by[p.no]||{}).amt||0):null}; });
    var byAmt=rows.filter(function(r){ return r.b.amt>0; }).sort(function(x,y){ return y.b.amt-x.b.amt; });
    var cmap={}; byAmt.slice(0,7).forEach(function(r,i){ cmap[r.p.no]=COLS[i]; });
    h+="<div class='panel' style='margin-bottom:14px'><h2 style='margin:0 0 10px'>상품 분석 "+sub(per+' · 판매중 '+saleN+'개 / 등록 '+D.products.filter(function(p){return p.status!=='DELETED';}).length+'개')+"</h2>"+
      "<div class='grid2' style='grid-template-columns:minmax(0,5fr) minmax(0,7fr)'>"+
      "<div><div style='font-weight:700;font-size:13px;margin-bottom:6px'>매출 비중 (TOP7)</div><div style='height:300px;margin-top:56px;position:relative;min-width:0;overflow:hidden'>"+(byAmt.length?"<canvas id='ssDonut'></canvas>":"<div class='td-none'>선택 기간에 판매가 없어요.</div>")+"</div></div>"+
      "<div><div style='display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px'><span style='font-weight:700;font-size:13px'>상품별 판매</span><span style='display:flex;gap:6px'>"+
        "<select class='rv-sort' id='ssShow'><option value='act'"+(SHOW==='act'?' selected':'')+">판매 있음·판매중</option><option value='all'"+(SHOW==='all'?' selected':'')+">전체 "+D.products.length+"개</option></select>"+
        "<select class='rv-sort' id='ssSort'><option value='amt'"+(SORT==='amt'?' selected':'')+">매출순</option><option value='n'"+(SORT==='n'?' selected':'')+">주문순</option><option value='last'"+(SORT==='last'?' selected':'')+">최근 판매순</option></select></span></div>"+
        "<div class='scroll' style='max-height:356px'>"+table(rows,C,cmap)+"</div></div>"+
      "</div><div class='hint' style='margin-top:8px'>매출 = 결제 금액 합 · 작년 대비 = 52주 전 같은 요일 기간과 비교 · 재고 0 = 사용 중인 옵션 중 재고가 0인 개수 · 회색 행 = 판매중지·품절 상품</div></div>";
    // 품종 시즌 달력
    h+="<div class='panel' style='margin-bottom:14px'><h2 style='margin:0 0 10px'>품종 시즌 달력 "+sub('최근 12개월 품종별 판매 수량 · 기간 선택과 관계없음')+"</h2><div style='overflow-x:auto'>"+calendar(M)+"</div><div class='hint' style='margin-top:6px'>진할수록 많이 팔린 달이에요. 작년 이맘때 판매가 시작된 품종은 '할 일'에 미리 알려 드려요.</div></div>";
    el.innerHTML=h; bindBar(el);

    // 추이 차트: 대시보드 공용 부품(makeTrendView)
    var host=document.getElementById('ssTrendView');
    if(host&&typeof window.makeTrendView==='function'){
      var row=function(a,z){ var o=sum(a,z); return {date:a,rev:o.amt,ord:o.n,aov:o.n?o.amt/o.n:null}; };
      var gen=iso(new Date(D.generatedAt)), last=(t>=gen&&addDays(gen,-1)>=f)?addDays(gen,-1):t, days=[];
      for(var d=f; d<=last; d=addDays(d,1)) days.push(row(d,d));
      try{
        TV=window.makeTrendView(host,{height:'270px',store:'SS_METRIC',metrics:[
          {k:'rev',t:'매출',f:won,s:man,good:1},
          {k:'ord',t:'주문',f:function(v){ return Math.round(v).toLocaleString('ko-KR')+'건'; },s:man,good:1},
          {k:'aov',t:'객단가',f:won,s:man,good:1}]});
        TV.set({days:days,last:t,total:row(f,t),prev:row(pf,pt),events:{},eventHelp:'',keyRow:false,prevWord:CMP.mode==='week'?'전주 대비':'전기 대비',hint:last<t?'집계가 끝난 날까지만 그렸어요':''});
      }catch(e){ host.innerHTML="<div class='td-none'>추이 차트를 그리지 못했어요.</div>"; }
    }
    // 할 일 패널 높이를 추이 패널에 맞춤 (광고 탭과 같음)
    var tp=document.getElementById('ssTrendPanel'), op=document.getElementById('ssTodoPanel');
    var fit=function(){ if(tp&&op) op.style.height=(window.innerWidth>900?tp.offsetHeight+'px':'auto'); };
    fit(); setTimeout(fit,200);
    // 도넛
    var cv=document.getElementById('ssDonut');
    if(cv&&window.Chart){
      var top=byAmt.slice(0,7), etc=C.amt-top.reduce(function(s2,r){ return s2+r.b.amt; },0);
      var labels=top.map(function(r){ return short(r.p.name); }), data=top.map(function(r){ return r.b.amt; }), cols=top.map(function(r){ return cmap[r.p.no]; });
      if(etc>0){ labels.push('기타 ('+(byAmt.length-top.length)+'개)'); data.push(etc); cols.push('#e3e8e5'); }
      var tot=C.amt;
      DON=new Chart(cv,{type:'doughnut',plugins:window.ChartDataLabels?[ChartDataLabels]:[],
        data:{labels:labels,datasets:[{data:data,backgroundColor:cols,borderColor:'#fff',borderWidth:2}]},
        options:{responsive:true,maintainAspectRatio:false,cutout:'52%',layout:{padding:8},plugins:{legend:{display:false},
          datalabels:window.ChartDataLabels?{color:'#fff',font:{weight:'700',size:12},formatter:function(v){ var q=tot>0?v/tot*100:0; return q>=5?q.toFixed(0)+'%':null; }}:{display:false},
          tooltip:{callbacks:{label:function(c){ return c.label+': '+won(c.parsed)+' ('+(tot>0?(c.parsed/tot*100).toFixed(1):'0')+'%)'; }}}}}});
    }
    document.getElementById('ssSort').addEventListener('change',function(e){ SORT=e.target.value; render(); });
    document.getElementById('ssShow').addEventListener('change',function(e){ SHOW=e.target.value; render(); });

    var tb=document.getElementById('ssTodos');
    el.querySelectorAll('.ss-bd .seg').forEach(function(x){ x.addEventListener('click',function(){ BTAB=x.dataset.bt; render(); }); });
    var setSt=function(x,st){ var bd=ls('SS_BOARD',{}); if(!st) delete bd[x.id]; else bd[x.id]={st:st,t:Date.now(),x:{id:x.id,title:x.title,todo:x.todo,why:x.why,kw:x.kw,nos:x.nos||[],test:x.test||null}}; lsSet('SS_BOARD',bd); render(); };
    var effect=function(x){
      var e=BD[x.id]; if(!e) return '';
      var d0=iso(new Date(e.t)), parts=['완료 '+md(d0)];
      var nos=x.nos||[];
      if(nos.length){ var bA=amtOf(nos,addDays(d0,-14),addDays(d0,-1)), bN=ordersOf(nos,addDays(d0,-14),addDays(d0,-1)), ready=addDays(d0,14)<=M.today;
        parts.push(ready?'효과: 완료 전 14일 '+bN+'건·'+won(bA)+' → 후 14일 '+ordersOf(nos,d0,addDays(d0,13))+'건·'+won(amtOf(nos,d0,addDays(d0,13))):'효과 측정 중 · 완료 전 14일 '+bN+'건·'+won(bA)+', '+md(addDays(d0,14))+'에 비교'); }
      parts.push(live[x.id]?'데이터에는 아직 그대로예요':'데이터에서도 해결 확인 ✓');
      return parts.join(' · ');
    };
    var card=function(x,st){
      var c=document.createElement('div'); c.className=(st==='todo'&&!x.hold)?'td td-act':'td';
      var btn=function(t,cls){ return "<button type='button' class='td-done "+cls+"'>"+t+"</button>"; };
      var btns=st==='todo'?(x.hold?btn('시작','b-go'):btn('시작','b-go')+btn('했어요','b-done')):st==='doing'?btn('했어요','b-done')+btn('되돌리기','b-back'):btn('되돌리기','b-back');
      c.innerHTML="<div class='td-top'><b>"+(x.test?"<span class='td-test'>테스트 제안</span>":"")+(x.kw?"<span class='td-kw'>"+esc(x.kw)+"</span>":"")+esc(x.title)+"</b><span class='td-btns'>"+btns+"</span></div>"+
        "<dl><dt>제안</dt><dd class='do'>"+esc(x.todo)+"</dd>"+(x.test?"<dt>테스트</dt><dd>기간 "+esc(x.test.period)+" · 성공 기준: "+esc(x.test.ok)+" · "+esc(x.test.undo)+"</dd>":"")+"<dt>근거</dt><dd><ul>"+(x.why||[]).map(function(w){ return "<li>"+esc(w[0])+" <small>("+esc(w[1])+")</small></li>"; }).join('')+"</ul></dd></dl>"+
        (st==='doing'&&BD[x.id]?"<div class='td-st'>"+md(iso(new Date(BD[x.id].t)))+" 시작</div>":"")+(st==='done'?"<div class='td-st'>"+esc(effect(x))+"</div>":"");
      var on=function(cls,f){ var b2=c.querySelector('.'+cls); if(b2) b2.addEventListener('click',f); };
      on('b-go',function(){ setSt(x,'doing'); }); on('b-done',function(){ setSt(x,'done'); }); on('b-back',function(){ setSt(x,null); });
      tb.appendChild(c);
    };
    var none=function(t){ var n=document.createElement('div'); n.className='td-none'; n.textContent=t; tb.appendChild(n); };
    var more=function(label,fn){ var m=document.createElement('button'); m.className='td-more'; m.type='button'; m.textContent=label; m.addEventListener('click',fn); tb.appendChild(m); };
    if(BTAB==='todo'){
      if(!todoL.length) none('지금 바꿀 것이 없어요.');
      todoL.slice(0,6).forEach(function(x){ card(x,'todo'); });
      if(todoL.length>6){ var rest=todoL.slice(6); more('할 일 '+rest.length+'건 더 보기 (중요한 순서로 6건만 먼저 보여요)',function(){ this.remove(); rest.forEach(function(x){ card(x,'todo'); }); if(holdL.length){ var hb=tb.querySelector('.td-more'); if(hb) tb.appendChild(hb); } }); }
      if(holdL.length) more('검토할 것·테스트 제안 '+holdL.length+'건 보기',function(){ this.remove(); holdL.forEach(function(x){ card(x,'todo'); }); });
    } else if(BTAB==='doing'){ if(!doingL.length) none('진행 중인 작업이 없어요. 할 일에서 \'시작\'을 누르세요.'); doingL.forEach(function(x){ card(x,'doing'); }); }
    else { if(!doneL.length) none('완료한 작업이 없어요.'); doneL.forEach(function(x){ card(x,'done'); }); }
    var gs=function(){ var v=+(document.getElementById('ssGoal').value||0), g=ls('SS_GOAL',{}); if(v>0) g[G.m]=v*10000; else delete g[G.m]; lsSet('SS_GOAL',g); render(); };
    document.getElementById('ssGoalSave').addEventListener('click',gs);
    document.getElementById('ssGoal').addEventListener('keydown',function(e){ if(e.key==='Enter') gs(); });
    bindWar(); bindPeek(el);
  }
  function calendar(M){
    var ms=[], d=new Date(M.today+'T00:00:00+09:00'); d.setDate(1);
    for(var i=11;i>=0;i--){ var x=new Date(d); x.setMonth(x.getMonth()-i); ms.push(iso(x).slice(0,7)); }
    var vs=Object.keys(M.varMonth).filter(function(v){ return ms.some(function(m){ return M.varMonth[v][m]; }); });
    var mx=1; vs.forEach(function(v){ ms.forEach(function(m){ mx=Math.max(mx,M.varMonth[v][m]||0); }); });
    vs.sort(function(a,b){ var fa=ms.findIndex(function(m){return M.varMonth[a][m];}), fb=ms.findIndex(function(m){return M.varMonth[b][m];}); return fa-fb; });
    if(!vs.length) return "<div class='td-none'>품종별 판매 기록이 아직 없어요.</div>";
    return "<table class='ss-cal'><thead><tr><th>품종</th>"+ms.map(function(m,i){ return "<th"+(i===11?" class='now'":"")+">"+(+m.slice(5))+"월</th>"; }).join('')+"</tr></thead><tbody>"+
      vs.map(function(v){ return "<tr><td>"+esc(v)+"</td>"+ms.map(function(m){ var q=M.varMonth[v][m]||0, a=q?0.12+0.78*q/mx:0;
        return q?"<td class='c' title='"+esc(v+' '+m+' '+q+'개')+"' style='background:rgba(3,199,90,"+a.toFixed(2)+");color:"+(a>0.55?'#fff':'#027a38')+"'>"+q+"</td>":"<td></td>"; }).join('')+"</tr>"; }).join('')+"</tbody></table>";
  }
  function table(rows,C,cmap){
    var key={amt:function(r){ return r.b.amt; },n:function(r){ return r.b.n; },last:function(r){ return r.b.last||''; }}[SORT];
    var list=rows.filter(function(r){ return SHOW==='all'||r.b.n>0||r.p.status==='SALE'; })
      .sort(function(x,y){ var a=key(x),b=key(y); return (a<b?1:a>b?-1:0)||(y.b.amt-x.b.amt)||((x.p.status==='SALE'?0:1)-(y.p.status==='SALE'?0:1)); });
    if(!list.length) return "<div class='td-none'>표시할 상품이 없어요.</div>";
    return "<table class='ss-tbl'><thead><tr><th>#</th><th>상품명</th><th>상태</th><th>주문</th><th>매출</th><th>비중</th><th title='작년 같은 기간(52주 전, 같은 요일) 매출과 비교'>작년 대비</th><th>마지막 판매</th><th>재고 0</th></tr></thead><tbody>"+
      list.map(function(r,i){ var p=r.p,b=r.b, z=(p.options||[]).filter(function(o){ return o.use!==false&&o.stock!=null&&o.stock<=0; }).length;
        var dot="<span style='display:inline-block;width:9px;height:9px;border-radius:3px;background:"+(cmap[p.no]||'transparent')+";margin-right:6px'></span>";
        return "<tr"+(p.status!=='SALE'?" class='ss-off'":"")+"><td>"+(i+1)+"</td><td title='"+esc(p.name)+"'>"+dot+esc(short(p.name))+"</td><td>"+pill(p.status)+"</td><td>"+(b.n||'')+"</td><td>"+(b.amt?won(b.amt):'')+"</td><td>"+(b.amt&&C.amt?(b.amt/C.amt*100).toFixed(1)+'%':'')+"</td><td>"+(r.ly==null?'':r.ly?"<span class='chip "+(b.amt>=r.ly?'good':'bad')+"' title='작년 "+won(r.ly)+"'>"+sgn(pct(b.amt,r.ly))+"</span>":(b.amt?"<span class='hint'>작년 0</span>":''))+"</td><td>"+esc(b.last?md(b.last):'')+"</td><td>"+(z?"<span class='chip bad'>"+z+"</span>":'')+"</td></tr>"; }).join('')+
      "</tbody></table>";
  }

  /* ---------- 불러오기 / 모드 ---------- */
  function load(){
    if(D||loading) return; loading=true;
    var pws=[]; try{ ['GATE_PW','REV_PW'].forEach(function(k){ var v=sessionStorage.getItem(k); if(v&&pws.indexOf(v)<0) pws.push(v); }); }catch(e){}
    fetch(DATA_URL,{cache:'no-store'}).then(function(r){ if(!r.ok) throw new Error('data/smartstore.json.enc 없음'); return r.json(); })
      .then(function(o){ var i=0; var next=function(){ if(i>=pws.length) throw new Error('비밀번호로 열리지 않아요'); return decrypt(pws[i++],o).catch(next); }; return next(); })
      .then(function(d){ D=d; loading=false; if(inSS){ header(true); render(); } })
      .catch(function(e){ ERR='스마트스토어 데이터를 불러오지 못했어요 — '+(e&&e.message||'원인 미상'); loading=false; if(inSS) render(); });
  }
  /* 자사몰 운영 > 하위 탭(통합 · B2C 자사몰 · B2B 비즈몰 · 스마트스토어) 맨 오른쪽 */
  var HDR=null;
  function header(on){
    var sub=document.getElementById('headerSub'), lu=document.getElementById('lastUpdate');
    if(on){
      if(!HDR) HDR={sub:sub&&sub.innerHTML, lu:lu&&lu.innerHTML};
      if(sub) sub.innerHTML='네이버 스마트스토어 · 사무실 Mac에서 매일 수집'+(D?' · 데이터 기간 <b>'+esc(D.range[0])+' ~ '+esc(D.range[1])+'</b>':'');
      if(lu) lu.innerHTML=D?'데이터 수집 <b>'+esc(new Date(D.generatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+'</b> (한국시간)':'—';
    } else if(HDR){
      if(sub) sub.innerHTML=HDR.sub; if(lu) lu.innerHTML=HDR.lu; HDR=null;
    }
  }
  function rp(){ return document.getElementById('revPanel'); }
  function tabs(){ var r=rp(); return r&&r.querySelector('.ch-tabs'); }
  var fixing=false;
  function hideRev(){
    var r=rp(), t=tabs(), el=box(); if(!r||!t) return;
    fixing=true;
    Array.prototype.forEach.call(r.children,function(c){
      if(c===t||c===el||c.tagName==='STYLE'||c.dataset.ssHidden==='1') return;
      c.dataset.ssPrev=c.style.display||''; c.dataset.ssHidden='1'; c.style.display='none';
    });
    var nv=document.getElementById('revNav'); if(nv&&nv.dataset.ssHidden!=='1'){ nv.dataset.ssPrev=nv.style.display||''; nv.dataset.ssHidden='1'; nv.style.display='none'; }
    setTimeout(function(){ fixing=false; },0);
  }
  function enter(){
    var r=rp(), t=tabs(); if(!r||!t||inSS) return;
    var el=box(); if(el.parentNode!==r||el.previousElementSibling!==t) t.insertAdjacentElement('afterend',el);
    t.querySelectorAll('.rv-tab').forEach(function(x){ x.classList.toggle('active',x.id==='ssTab'); });
    inSS=true; hideRev(); el.style.display='block'; header(true); render(); load();
    try{ history.replaceState(null,'','#smartstore'); }catch(e){}
  }
  function leave(restoreRev){
    if(!inSS) return;
    inSS=false; box().style.display='none'; header(false);
    var t=tabs(); if(t){ var me=document.getElementById('ssTab'); if(me) me.classList.remove('active'); }
    var all=[].slice.call((rp()||{children:[]}).children); var nv=document.getElementById('revNav'); if(nv) all.push(nv);
    all.forEach(function(c){ if(c.dataset&&c.dataset.ssHidden==='1'){ if(restoreRev) c.style.display=c.dataset.ssPrev||''; delete c.dataset.ssHidden; delete c.dataset.ssPrev; } });
    try{ if(restoreRev&&location.hash==='#smartstore') history.replaceState(null,'','#store'); }catch(e){}
  }
  /* 광고 탭 할 일과 연결: '키워드 끄기' 카드의 키워드가 스마트스토어 1페이지 목표면 근거에 한 줄을 덧붙인다 (규칙·판정은 그대로) */
  function linkAdsTodos(){
    var rt=window.renderTodos; if(typeof rt!=='function'||rt._ss) return;
    var w=function(items){
      try{ var goals=(ls('SS_KW',null)||DEF_KW.map(function(k){ return {kw:k}; })).map(function(o){ return ns(o.kw); });
        (items||[]).forEach(function(x){ if(!x||x._ss||!/^n\|kw\|/.test(x.id||'')) return; var kw=x.id.split('|').slice(3).join('|');
          if(goals.indexOf(ns(kw))>=0){ x._ss=1; x.why=(x.why||[]).concat([['다만 스마트스토어 1페이지 목표 키워드예요. 끄기 전에 스마트스토어 탭 작전판에서 순위와 판매를 확인하세요.','스마트스토어 탭']]); } }); }catch(e){}
      return rt.apply(this,arguments); };
    w._ss=1; window.renderTodos=w;
    try{ if(typeof TODO_LAST!=='undefined'&&TODO_LAST) window.renderTodos.apply(null,TODO_LAST); }catch(e){}
  }
  function init(){
    linkAdsTodos();
    var t=tabs(); if(!t) return;
    if(!document.getElementById('ssTab')){
      var b=document.createElement('button'); b.id='ssTab'; b.className='rv-tab'; b.type='button'; b.textContent='스마트스토어';
      b.addEventListener('click',enter); t.appendChild(b);
    }
    // 다른 하위 탭을 누르면 스마트스토어를 닫고 자사몰 화면을 되살림 (그 탭의 원래 동작은 그대로)
    t.querySelectorAll('.rv-tab[data-rt]').forEach(function(x){ x.addEventListener('click',function(){
      if(inSS) leave(true);
    },true); });
    // 상단 모드 전환(광고 운영 · AI 사무실)이면 자사몰 패널째 닫히므로 표시 상태만 원래대로
    ['modeAds','modeOffice'].forEach(function(id){ var x=document.getElementById(id); if(x) x.addEventListener('click',function(){ leave(true); },true); });
    // 자사몰 화면이 다시 그려지며 숨긴 영역이 보이면 다시 숨김
    if(window.MutationObserver) new MutationObserver(function(){ if(inSS&&!fixing) hideRev(); }).observe(rp(),{subtree:false,childList:true,attributes:true,attributeFilter:['style']});
    if(wantSS){
      var tries=0, asked=false, iv=setInterval(function(){
        tries++; var r=rp();
        if(r&&r.style.display==='block'){ clearInterval(iv); enter(); return; }
        if(!document.getElementById('gate')&&!asked&&tries>3){ asked=true; var mr=document.getElementById('modeRev'); if(mr) mr.click(); }
        if(tries>100) clearInterval(iv);
      },300);
    }
  }
  document.addEventListener('keydown',function(e){
    if(!inSS||!D||(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey) return;
    var t=e.target; if(t&&(/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)||t.isContentEditable)) return;
    e.preventDefault(); shift(e.key==='ArrowLeft'?-1:1);
  });
  window.__ssReload=function(){ D=null; load(); };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
