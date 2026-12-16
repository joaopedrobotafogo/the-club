// =====================================================================
// FUT7 ONLINE — integração com o The Club (só liga com ?online=1, dentro do iframe da partida)
// Anfitrião: roda a partida, recebe os controles dos amigos e manda o "retrato" do jogo.
// Convidado: não simula; desenha o retrato (com interpolação) e manda os próprios controles.
// A página do The Club (pai) cuida da rede e do banco; aqui só trocamos mensagens com ela.
// =====================================================================
'use strict';
(function(){
  if(!/[?&]online=1/.test(location.search))return;
  const ON={on:true,role:null,cfg:null,myPid:null,remote:{},idxOf:{},nextIdx:2,rosterVer:0,snapAcc:0,ckAcc:0,
    snaps:[],sfxQ:[],sent:{t:0,k:''},ended:false,pstOut:{},nid:0,lastEnd:null,started:false};
  window.ON=ON;
  const origin=location.origin;
  const post=m=>{try{parent.postMessage(Object.assign({fut7:1},m),origin);}catch(e){}};
  const NEUT={mx:0,my:0,pass:false,shoot:false,sprint:false,drib:false,thru:false,passLob:false,thruLob:false};
  const r2=v=>Math.round(v*100)/100;
  for(const c of ['#ff5ad1','#9dff4a','#ffe14d','#ff7a45','#7aa7ff','#c39bff','#4dffb8','#ff4d6d','#ffffff','#b8ff3a','#3affd8','#ffb3e6'])P_COL.push(c);

  // ---------- aparência e uniforme ----------
  function applyLook(p,L){
    p.look=L||null;if(!L)return;
    p.skin=L.skin||p.skin;p.hair=L.hair||p.hair;
    p.hairStyle=L.style==='careca'?2:L.style==='espetado'?1:0;
    p.lookKey=[L.style,L.beard,L.boot].join('/');
  }
  function setKit(T,k,gk){
    const sh=(c,f)=>shade(c,f);
    T.shirt=k.primary;T.shirtDark=sh(k.primary,0.72);
    T.kit={p:k.primary,s:k.secondary||k.primary,a:k.accent||k.secondary||k.primary,pattern:k.pattern||'liso'};
    T.stripe=null;T.stripeDir='v';
    T.shorts=k.shorts||k.secondary||'#f4f4f4';T.socks=k.socks||k.primary;T.numCol=k.number||(k.secondary||'#ffffff');
    if(gk){T.gk=gk.primary;T.gkDark=sh(gk.primary,0.72);}
    T.crowd2=k.secondary||null;T.mini=k.primary;   // torcida com as duas cores do clube; bolinha do minimapa na cor da camisa
  }
  // escudo do clube (a página manda pronto, em imagem pequena): vira um selo de 10x10 no placar
  function setCrest(T,src){
    T.crestC=null;if(!src)return;
    const img=new Image();
    img.onload=()=>{const c=document.createElement('canvas');c.width=10;c.height=10;const g=c.getContext('2d');
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
      const k=Math.min(10/img.naturalWidth,10/img.naturalHeight),w=img.naturalWidth*k,h=img.naturalHeight*k;
      g.drawImage(img,(10-w)/2,(10-h)/2,w,h);T.crestC=c;};
    img.src=src;
  }

  // ---------- montagem a partir do The Club ----------
  function setup(cfg){
    ON.cfg=cfg;ON.role=cfg.role;ON.myPid=cfg.myPid||null;MATCH_MIN=cfg.minutes||40;STAT_MARK=true;
    for(const t of [0,1]){const tm=cfg.teams[t],T=TEAMS[t];
      T.name=tm.name;T.abbr=tm.abbr;setKit(T,tm.kit,tm.gk);setCrest(T,tm.crest||null);
      RESERVES[t].length=0;for(const r of tm.bench)RESERVES[t].push({pos:r.pos,name:r.name,num:r.num,vel:r.stats.vel,chute:r.stats.chute,passe:r.stats.passe,defesa:r.stats.defesa,pid:r.pid,look:r.look});}
    const imp=IMP[cfg.imp]?cfg.imp:'liga',atmo=IMP[cfg.atmo]?cfg.atmo:imp,sty=t=>STYLES[cfg.teams[t].style]?cfg.teams[t].style:'eq';
    Object.assign(SEL,{role:'jogador',mode:'1p',form:cfg.teams[0].form,style:sty(0),diff:cfg.diff||'facil',dur:cfg.halfSec*2/60,tod:cfg.tod,tv:cfg.tv,imp,serie:cfg.serie||'A'});
    startMatch();
    // depois do startMatch: formações e estilo do técnico, estádio cheio conforme o público e o peso do jogo, sem ônibus/apresentação
    G.form=[cfg.teams[0].form,cfg.teams[1].form];G.style=[sty(0),sty(1)];G.roles=[teamRoles(0),teamRoles(1)];
    G.impC=Object.assign({},IMP[atmo],{occ:atmo==='final'?Math.max(cfg.occ??0,0.85):(cfg.occ??IMP[atmo].occ)});G.occ=G.impC.occ;buildFlares(G.impC.flares);buildFlags(G.impC.flags);
    G.tvBrand=cfg.tvBrand||null;ON.solo=!!cfg.solo;
    const R=cfg.resume;
    if(R&&(R.half>1||R.clock>0||R.score[0]||R.score[1])){G.score=[R.score[0],R.score[1]];G.half=R.half;G.clock=Math.min(R.clock,G.halfLen-5);
      setKickoff(R.half===2?1:0,R.half===2?'2 TEMPO':'1 TEMPO');G.half=R.half;G.clock=Math.min(R.clock,G.halfLen-5);}
    else setKickoff(0,'1 TEMPO');
    G.state='kickoff';G.timer=2.5;
    for(const id of ['menu','end','pause','coach','locker'])document.getElementById(id)?.classList.add('hidden');
    if(QUADRA){G.occ=0;G.impC=Object.assign({},G.impC,{occ:0});FLARES.length=0;
      const encher=()=>{const k=Math.min(innerWidth/VW,innerHeight/VH),c=document.getElementById('screen');c.style.width=Math.floor(VW*k)+'px';c.style.height=Math.floor(VH*k)+'px';};
      addEventListener('resize',encher);encher();}
    ON.started=true;setHumans(cfg.humans||[]);
    if(ON.role==='client'){G.paused=false;}
    post({t:'started'});
  }
  // troca o buildTeams: os 7 de cada time vêm do The Club
  const _build=buildTeams;
  buildTeams=function(){
    if(!ON.cfg)return _build();
    G.players=[];ON.nid=0;
    for(const t of [0,1])for(const pl of ON.cfg.teams[t].players){
      const p=makePlayer(t,pl.role,{...pl.stats});p.name=pl.name;p.num=pl.num;p.pid=pl.pid;p.nid=ON.nid++;p.club=ON.cfg.teams[t].club;
      applyLook(p,pl.look);p.energy=pl.energy??1;p.e0=p.energy;G.players.push(p);}
    G.ball={x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:null,intended:null,shot:false,spin:0};
    ON.rosterVer++;
  };
  // quem é controlado por quem
  function setHumans(pids){
    ON.humans=new Set(pids);
    for(const p of G.players){
      if(ON.role==='host'){
        if(p.pid&&p.pid===ON.myPid)p.human=0;
        else if(p.pid&&ON.humans.has(p.pid)){if(!ON.idxOf[p.pid])ON.idxOf[p.pid]=ON.nextIdx++;p.human=ON.idxOf[p.pid];}
        else p.human=-1;}
    }
    // fácil só contra o computador: se tem gente dos dois lados, os times jogam iguais
    const gente=t=>G.players.some(p=>p.team===t&&p.pid&&(p.pid===ON.myPid||ON.humans.has(p.pid)));
    G.rivalT=gente(0)===gente(1)?-1:gente(0)?1:0;
    if(G.watching&&ON.role==='host')G.watching=false;
  }
  const _read=readInput;
  readInput=function(idx){
    if(!ON.started)return _read(idx);
    if(idx===0)return ON.role==='host'?_read(0):NEUT;
    for(const pid in ON.idxOf)if(ON.idxOf[pid]===idx)return ON.remote[pid]||NEUT;
    return NEUT;
  };
  // online não pausa, não tem vestiário nem prancheta (o jogo é de todos)
  togglePause=function(){};openCoach=function(){};
  // intervalo: o anfitrião avisa a página e espera a conversa do vestiário do The Club (até 45 s)
  openLocker=function(){
    if(ON.solo||ON.cfg.quadra||ON.role!=='host'){G.lockerDone=true;G.lockerOpen=false;G.timer=3;return;}
    G.lockerOpen=true;ON.htAt=performance.now();post({t:'ht'});
  };
  // conversa do The Club -> efeito do vestiário do FUT7, para os dois times
  const TALK_OF={elogio:'elogiar',raca:'raca',bronca:'bronca',ataque:'cima',calma:'calma'};
  const FECHAR={def:0.14,acc:1.06,en:0.08,style:'def'};
  function applyTalk(t,key,eff){
    if(!key)return;
    const T=TALKS.find(x=>x.id===TALK_OF[key]);
    let fx=key==='fechar'?{...FECHAR}:T?(T.id==='bronca'?(eff>=0?{spd:1.07,acc:0.86,en:0.05}:{spd:0.97,acc:1.15,def:-0.04}):T.fx()):null;
    if(!fx)return;
    // força pela conta do The Club (situação do placar, leitura do técnico, vestiário): eff em %
    const e=Number(eff)||0,k=e>=0?clamp(0.6+e/8,0.6,1.6):-clamp(-e/8,0.2,1),hc=G.hc[t];
    if(fx.spd)hc.spd*=1+(fx.spd-1)*k;if(fx.acc)hc.acc*=1+(fx.acc-1)*k;if(fx.def)hc.def+=fx.def*k;if(fx.foul)hc.foul*=fx.foul;
    if(fx.en&&k>0)for(const p of G.players)if(p.team===t)p.energy=Math.min(1,p.energy+fx.en*k);
    if(fx.style&&k>0)G.style[t]=fx.style;
  }
  function endLocker(h,a){
    if(!G.lockerOpen)return;
    if(h)applyTalk(0,h.talk,h.eff);if(a)applyTalk(1,a.talk,a.eff);
    for(const p of G.players)p.energy=Math.min(1,p.energy+0.12);
    G.lockerOpen=false;G.lockerDone=true;G.timer=3;
    const nm=x=>x&&x.talk?({elogio:'ELOGIO',raca:'RAÇA',bronca:'BRONCA',ataque:'PRA CIMA',calma:'CALMA',fechar:'FECHAR'}[x.talk]||''):'';
    if(h||a)narr('VESTIARIO: '+[nm(h)&&TEAMS[0].name+' '+nm(h),nm(a)&&TEAMS[1].name+' '+nm(a)].filter(Boolean).join(' / '),4);
  }

  // ---------- eventos para o The Club (só o anfitrião manda) ----------
  // o minuto que aparece no placar do jogo é o mesmo que vai para o site e para a narração
  const minuteNow=()=>Math.min(Math.floor(gameMinute()),(ON.cfg?.minutes||40)-1);
  const clubOf=t=>ON.cfg.teams[t].club;
  const _goal=goal;
  goal=function(team){
    const lk=G.lastKicker,lp=G.lastPass,own=lk&&lk.team!==team;
    const ast=lp&&lk&&!own&&lp.p.team===team&&lp.p!==lk&&G.t-lp.t<6?lp.p:null;
    _goal(team);
    if(ON.role==='host')post({t:'ev',k:'gol',club:clubOf(team),pid:own?null:(lk&&lk.pid||null),ast:ast&&ast.pid||null,own:!!own,
      min:minuteNow(),text:own?'Gol contra de '+(lk?lk.name:'?'):'GOL de '+(lk?lk.name:TEAMS[team].name)+(ast?' (assistência de '+ast.name+')':''),score:G.score.slice()});
  };
  const _foul=foul;
  foul=function(p,o,slide,behind){
    _foul(p,o,slide,behind);
    const F=G.foulInfo;if(ON.role!=='host'||!F||!F.card)return;
    const red=F.card==='red'||F.card==='red2';
    post({t:'ev',k:red?'cartao_vermelho':'cartao_amarelo',club:clubOf(p.team),pid:p.pid||null,min:minuteNow(),
      text:(red?'Vermelho para ':'Amarelo para ')+p.name+(F.card==='red2'?' (segundo amarelo)':'')});
  };
  // o que cada um fez em campo (quem saiu fica guardado): passes, finalizações, nota, mapa de calor, fôlego
  function keep(p){
    if(!p.pid)return;
    const s=p.pst||newPst(),a=ON.pstOut[p.pid]||(ON.pstOut[p.pid]={club:p.club,sh:0,tk:0,sv:0,ok:0,ps:0,g:0,as:0,heat:new Float32Array(160),rt:[],e0:p.e0??1,e1:p.energy??1});
    a.sh+=s.sh;a.tk+=s.tk;a.sv+=s.sv;a.ok+=s.ok;a.ps+=s.ps;a.g+=s.g;a.as+=s.as;if(s.heat)for(let i=0;i<160;i++)a.heat[i]+=s.heat[i];
    a.rt.push(rating(p));a.e1=p.energy??1;
  }
  const _sub=doSub;
  doSub=function(p,r){
    const outPid=p.pid,club=p.club,nm=p.name;
    keep(p);
    _sub(p,r);
    p.pid=r.pid||null;p.e0=1;applyLook(p,r.look);ON.rosterVer++;
    if(ON.role==='host'&&!ON.solo){
      if(!ON.quiet&&outPid&&p.pid)post({t:'sub',club,out:outPid,in:p.pid,min:minuteNow(),text:'Sai '+nm+', entra '+p.name});
    }
  };
  // troca feita pelo treinador na página (painel do técnico): entra quem ele escolheu
  function pageSub(club,outPid,inB){
    const t=ON.cfg.teams[0].club===club?0:1,p=G.players.find(x=>x.team===t&&x.pid===outPid);
    if(!p||!inB||G.players.some(x=>x.pid===inB.pid))return;
    let r=G.res[t].find(x=>x.pid===inB.pid&&!x.used);
    if(!r){r={pos:inB.pos,name:inB.name,num:inB.num,vel:inB.stats.vel,chute:inB.stats.chute,passe:inB.stats.passe,defesa:inB.stats.defesa,pid:inB.pid,look:inB.look};G.res[t].push(r);}
    ON.quiet=true;try{doSub(p,r);}finally{ON.quiet=false;}
  }
  // técnico da IA troca os cansados no 2º tempo; time com técnico de verdade só troca pela página
  aiSubs=function(){
    if(G.half!==2)return;
    for(const t of [0,1]){
      if(ON.cfg&&ON.cfg.teams[t].coach)continue;
      if(G.subs[t]>=3)continue;const k='aiSubT'+t;G[k]=(G[k]??8)-1/60;if(G[k]>0)continue;G[k]=8;
      if(G.clock<G.halfLen*(0.35+G.subs[t]*0.2))continue;
      const out=G.players.filter(p=>p.team===t&&!p.isGK&&p.human<0).sort((a,b)=>a.energy-b.energy)[0];if(!out||out.energy>0.8)continue;
      const want=out.role.startsWith('ZAG')?'ZAG':out.role.startsWith('ALA')?'ALA':out.role;const r=G.res[t].find(x=>!x.used&&x.pos===want)||G.res[t].find(x=>!x.used&&x.pos!=='GOL');
      if(r)doSub(out,r);
    }
  };
  // mapa de calor em 160 dígitos (0–9), relativo ao lugar onde ele mais ficou
  const heatStr=h=>{let mx=0;for(let i=0;i<160;i++)if(h[i]>mx)mx=h[i];let s='';for(let i=0;i<160;i++)s+=mx?Math.min(9,Math.round(h[i]/mx*9)):0;return s;};
  function finalStats(){
    const saved=ON.pstOut;ON.pstOut={};
    for(const pid in saved){const s=saved[pid];ON.pstOut[pid]={...s,heat:s.heat.slice(),rt:s.rt.slice()};}
    for(const p of G.players.concat(G.sentOff||[]))keep(p);
    const out=Object.entries(ON.pstOut).map(([pid,s])=>({pid,club:s.club,shots:s.sh,tackles:s.tk,saves:s.sv,key_passes:Math.round((s.ok||0)/6),
      goals:s.g,assists:s.as,passes:s.ps,passes_ok:s.ok,rating:Math.round(s.rt.reduce((a,b)=>a+b,0)/Math.max(1,s.rt.length)*10)/10,
      heat:heatStr(s.heat),e0:Math.round(s.e0*100)/100,e1:Math.round(s.e1*100)/100}));
    ON.pstOut=saved;
    return out;
  }
  const _finish=finishMatch;
  finishMatch=function(){
    if(!ON.started)return _finish();
    if(ON.role==='host'&&!ON.ended){ON.ended=true;post({t:'end',home:G.score[0],away:G.score[1],stats:finalStats()});}
    if(ON.cfg.trophy&&!G.trophyDone&&G.score[0]!==G.score[1]&&ON.role==='host'){
      G.trophyDone=true;G.champ=G.score[0]>G.score[1]?0:1;G.pens=null;G.state='trophy';G.trT=0;G.trPrev=true;G.crowdBoost=1;G.trConf=[];sfx('whistle');return;}
    G.state='end';
    if(!ON.cfg.quadra)try{showEnd();}catch(e){}
  };
  // som: o anfitrião anota os sons para os convidados tocarem
  const _sfx=sfx;
  sfx=function(n){if(ON.role==='host'&&ON.sfxQ.length<30)ON.sfxQ.push(n);return _sfx(n);};

  // ---------- retrato do jogo ----------
  const GKEYS=['state','timer','clock','half','halfLen','score','msg','msgT','msgSc','msgCol','subMsg','narr','restartType','crowdBoost','excite','shake',
    'att','possTeam','goalCard','cele','cf','offFlag','stats','sp','pen','foulInfo','bigCele','lined','subs','offLine','firstKick','nextKick','champ','trT','pens','style'];
  function ser(v,d){
    if(v==null||typeof v==='boolean'||typeof v==='string')return v;
    if(typeof v==='number')return Number.isFinite(v)?r2(v):0;
    if(typeof v==='function'||d>5)return undefined;
    if(v.nid!==undefined&&v.team!==undefined&&v.stats)return {'@':v.nid};
    if(ArrayBuffer.isView(v)||v instanceof HTMLElement||v instanceof HTMLCanvasElement)return undefined;
    if(Array.isArray(v))return v.map(x=>ser(x,d+1));
    if(v instanceof Set)return undefined;
    const o={};for(const k in v){const s=ser(v[k],d+1);if(s!==undefined)o[k]=s;}return o;
  }
  function des(v,byN){
    if(v==null||typeof v!=='object')return v;
    if(Array.isArray(v))return v.map(x=>des(x,byN));
    if(v['@']!==undefined)return byN[v['@']]||null;
    const o={};for(const k in v)o[k]=des(v[k],byN);return o;
  }
  function roster(){
    return G.players.concat(G.sentOff||[]).map(p=>({n:p.nid,pid:p.pid,name:p.name,num:p.num,role:p.role,isGK:p.isGK,team:p.team,stats:p.stats,look:p.look,
      skin:p.skin,hair:p.hair,hs:p.hairStyle,yellow:p.yellow,pst:{ps:p.pst.ps,ok:p.pst.ok,sh:p.pst.sh,g:p.pst.g,as:p.pst.as,tk:p.pst.tk,sv:p.pst.sv},off:!G.players.includes(p)}));
  }
  function snapshot(full){
    const b=G.ball;
    const s={T:performance.now(),v:ON.rosterVer,
      p:G.players.map(p=>[p.nid,r2(p.x),r2(p.y),r2(p.dir),r2(p.vx),r2(p.vy),r2(p.anim),r2(p.fallen),r2(p.tackle),p.slide?1:0,r2(p.dive),r2(p.diveLie),p.diveDir,
        r2(p.dribble),p.human,r2(p.stun),r2(p.energy??1),r2(p.charge),r2(p.wallT||0),p.wall?1:0,p.locked?1:0,r2(p.callPass||0),r2(p.callThru||0),r2(p.passHold),
        p.celeOn?1:0,r2(p.celeF||0),r2(p.celePh||0),p.yellow||0,p.sprinting?1:0,r2(p.headT||0)]),
      b:[r2(b.x),r2(b.y),r2(b.z),r2(b.vx),r2(b.vy),r2(b.vz),r2(b.spin||0),b.owner?b.owner.nid:-1,b.shot?1:0,b.cross?1:0],
      g:{},q:ON.sfxQ.splice(0)};
    for(const k of GKEYS){const x=ser(G[k],0);if(x!==undefined)s.g[k]=x;}
    if(full)s.r=roster();
    return s;
  }
  // ---------- convidado: aplica o retrato ----------
  const lerpA=(a,b,k)=>a+angDiff(b,a)*k;
  function byNid(){const m={};for(const p of ON.all)m[p.nid]=p;return m;}
  function applyRoster(r){
    const m=byNid();
    for(const x of r){const p=m[x.n];if(!p)continue;
      Object.assign(p,{pid:x.pid,name:x.name,num:x.num,role:x.role,isGK:x.isGK,stats:x.stats,skin:x.skin,hair:x.hair,hairStyle:x.hs,yellow:x.yellow});
      applyLook(p,x.look);p.skin=x.skin;p.hair=x.hair;p.hairStyle=x.hs;Object.assign(p.pst,x.pst);p.off=x.off;}
    G.sentOff=ON.all.filter(p=>p.off);
  }
  function onSnap(s){
    if(!ON.started||ON.role!=='client')return;
    if(s.r)applyRoster(s.r);
    s.at=performance.now();ON.snaps.push(s);if(ON.snaps.length>4)ON.snaps.shift();
    for(const n of s.q||[])try{_sfx(n);}catch(e){}
    const m=byNid();
    const was=G.state;
    for(const k in s.g)G[k]=des(s.g[k],m);
    G.players=s.p.map(a=>m[a[0]]).filter(Boolean);
    for(const a of s.p){const p=m[a[0]];if(!p)continue;
      [,,,,p.vx,p.vy,,p.fallen,p.tackle]=a;p.slide=!!a[9];p.dive=a[10];p.diveLie=a[11];p.diveDir=a[12];p.dribble=a[13];
      const h=a[14];p.human=p.pid&&p.pid===ON.myPid?0:(h===0?1:h);
      p.stun=a[15];p.energy=a[16];p.charge=a[17];p.wallT=a[18];p.wall=!!a[19];p.locked=!!a[20];p.callPass=a[21];p.callThru=a[22];p.passHold=a[23];
      p.celeOn=!!a[24];p.celeF=a[25];p.celePh=a[26];p.yellow=a[27];p.sprinting=!!a[28];p.headT=a[29];
      if(p.human===0)p.input=ON.lastIn||NEUT;else p.input=null;}
    const b=G.ball,B=s.b;b.vx=B[3];b.vy=B[4];b.vz=B[5];b.spin=B[6];b.owner=B[7]>=0?m[B[7]]||null:null;b.shot=!!B[8];b.cross=!!B[9];
    if(G.state==='end'&&was!=='end'&&!ON.cfg.quadra){try{showEnd();}catch(e){}}
  }
  // posições suaves: desenha ~100 ms atrás, entre os dois últimos retratos
  function interp(){
    const S=ON.snaps;if(S.length<1)return;
    const now=performance.now()-90;
    let a=S[S.length-1],c=null;
    for(let i=S.length-1;i>0;i--){if(S[i-1].at<=now){a=S[i-1];c=S[i];break;}}
    const k=c?clamp((now-a.at)/Math.max(1,c.at-a.at),0,1):1,src=c||a,m=byNid();
    const pa={};for(const x of a.p)pa[x[0]]=x;
    for(const x of src.p){const p=m[x[0]];if(!p)continue;const y=c?(pa[x[0]]||x):x;
      p.x=lerp(y[1],x[1],k);p.y=lerp(y[2],x[2],k);p.dir=lerpA(y[3],x[3],k);p.anim=lerp(y[6],x[6],k);}
    const b=G.ball,A=(c?a:src).b,Bn=src.b;
    if(b.owner){/* posição vem do dono */const o=b.owner;b.x=o.x+Math.cos(o.dir)*6;b.y=o.y+Math.sin(o.dir)*4.8+0.5;b.z=0;}
    else{b.x=lerp(A[0],Bn[0],k);b.y=lerp(A[1],Bn[1],k);b.z=lerp(A[2],Bn[2],k);}
    if(G.sp&&src.g.sp&&a.g.sp&&c){const C=G.sp.cam,ca=a.g.sp.cam,cb=src.g.sp.cam;if(C&&ca&&cb){C.x=lerp(ca.x,cb.x,k);C.y=lerp(ca.y,cb.y,k);C.z=lerp(ca.z,cb.z,k);C.yaw=lerpA(ca.yaw,cb.yaw,k);C.pitch=lerp(ca.pitch,cb.pitch,k);}}
  }
  // ---------- laço ----------
  // relógio para a página (anfitrião e convidados): o site mostra o mesmo tempo do jogo
  function clockOut(dt){
    ON.clkAcc=(ON.clkAcc||0)+dt;if(ON.clkAcc<0.25)return;ON.clkAcc=0;
    const gm=gameMinute();
    post({t:'clock',min:Math.min(Math.floor(gm),(ON.cfg?.minutes||40)-1),sec:Math.floor(gm*60%60),half:G.half,
      ht:G.state==='halftime'||!!G.lockerOpen,end:G.state==='end'||G.state==='trophy',home:G.score[0],away:G.score[1]});
  }
  const _step=step;
  step=function(dt){
    if(!ON.started)return _step(dt);
    clockOut(dt);
    if(ON.role==='host'){
      _step(dt);
      if(G.lockerOpen&&ON.htAt&&performance.now()-ON.htAt>45000)endLocker(null,null);   // a página não respondeu: segue o jogo
      if(ON.solo)return;
      ON.snapAcc+=dt;if(ON.snapAcc>=1/15){ON.snapAcc=0;ON.fullAcc=(ON.fullAcc||0)+1;
        const full=ON.fullAcc%30===0||ON.sentVer!==ON.rosterVer;ON.sentVer=ON.rosterVer;post({t:'snap',s:snapshot(full)});}
      ON.ckAcc+=dt;if(ON.ckAcc>=4&&!ON.ended){ON.ckAcc=0;post({t:'ck',min:minuteNow(),home:G.score[0],away:G.score[1],half:G.half,clock:G.clock});}
      return;
    }
    // convidado
    G.t+=dt;stepFx(dt);interp();
    if(G.state==='trophy'){G.trConf=G.trConf||[];const T=TEAMS[G.champ]||TEAMS[0];
      if(G.trT>2.2)for(let i=0;i<6;i++)G.trConf.push({x:rand(0,VW),y:-4,vx:rand(-10,10),vy:rand(20,45),ph:rand(0,6),c:[T.shirt,T.stripe||'#fff','#ffd21f','#ffffff'][(Math.random()*4)|0]});
      for(const c of G.trConf){c.x+=(c.vx+Math.sin(G.t*3+c.ph)*12)*dt;c.y+=c.vy*dt;c.ph+=dt*6;}G.trConf=G.trConf.filter(c=>c.y<VH+4);}
    try{updateStaff(dt);}catch(e){}
    if(((G.t*60)|0)%6===0)try{crowdUpdate();}catch(e){}
    const I=_read(0);ON.lastIn=I;
    const k=JSON.stringify(I),now=performance.now();
    if(k!==ON.sent.k||now-ON.sent.t>120){ON.sent={k,t:now};post({t:'in',I});}
    const cm=G.cam,{x:fx,y:fy}=camAlvo();
    cm.x=lerp(cm.x,clamp(fx-VW/2,-M,W+M-VW),Math.min(1,dt*5));cm.y=lerp(cm.y,clamp(fy-VH/2+8,-M,H+M-VH),Math.min(1,dt*5));
  };

  // ---------- mensagens da página do The Club ----------
  addEventListener('message',e=>{
    if(e.origin!==origin||!e.data||!e.data.fut7p)return;
    const m=e.data;
    if(m.t==='setup'){setup(m.cfg);ON.all=G.players.slice();}
    else if(m.t==='in'&&ON.role==='host'){ON.remote[m.pid]=m.I;}
    else if(m.t==='humans'&&ON.role==='host'&&ON.started){setHumans(m.pids);}
    else if(m.t==='snap')onSnap(m.s);
    else if(m.t==='sound'){soundOn=!!m.on;if(MASTER)MASTER.gain.value=soundOn?1:0;}
    else if(m.t==='talk'&&ON.role==='host'&&ON.started)endLocker(m.home,m.away);
    else if(m.t==='sub'&&ON.role==='host'&&ON.started)pageSub(m.club,m.out,m.inP);
    else if(m.t==='style'&&ON.role==='host'&&ON.started){for(const t of [0,1]){const v=m.styles&&m.styles[t];if(STYLES[v])G.style[t]=v;}}
    else if(m.t==='crest'&&ON.started){for(const t of [0,1])if(m.crests&&m.crests[t])setCrest(TEAMS[t],m.crests[t]);}
    // formação mudada pelo técnico no site: vale na hora, sem pausar
    else if(m.t==='form'&&ON.role==='host'&&ON.started){for(const t of [0,1]){const v=m.forms&&m.forms[t];if(FORMS[v]&&G.form[t]!==v){G.form[t]=v;G.roles[t]=teamRoles(t);
      narr(TEAMS[t].abbr+' AGORA NO '+v,3);}}}
  });
  post({t:'ready'});
})();
