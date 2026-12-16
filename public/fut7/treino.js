'use strict';
// Treinos de bola do CT (?treino=passes|penaltis|finalizacao|goleiro|dribles|defesa) no motor 3D da falta.
// 5 jogadas cada; no fim avisa o site: {type:'treino:fim', results:[{success,score}]}.
(function(){
  const Q=new URLSearchParams(location.search),TIPO=Q.get('treino');
  const TITULO={passes:'TREINO DE PASSES',penaltis:'TREINO DE PENALTIS',finalizacao:'TREINO DE FINALIZACAO',goleiro:'TREINO DE GOLEIRO',dribles:'TREINO DE DRIBLES',defesa:'TREINO DE DEFESA'}[TIPO];
  if(!TITULO)return;
  const skill=k=>clamp((+Q.get(k)||50)/10,1,10);
  const N1=skill('n1'),N2=skill('n2'),TOTAL=5;
  const D={i:0,res:[],fim:0,fora:0};
  let eu,outro,gk,extras,M0,origUI;

  // ---------- comum ----------
  function por(p,x,y,dir){return Object.assign(p,{x,y,vx:0,vy:0,dir,fallen:0,dive:0,diveLie:0,diveCd:0,stun:0,wall:false,wallT:0,kickCd:0,charge:-1});}
  function bola(x,y){return Object.assign(G.ball,{x,y,z:0,vx:0,vy:0,vz:0,owner:null,intended:null,shot:false,dip:0,curve:0,cross:false});}
  function sp(o){
    G.sp=Object.assign({att:0,def:1,tk:eu,gk,yaw:0,phase:'aim',t:0,charge:-1,aim:0,curve:0,kind:'shot',prevShoot:true,prevPass:true,prevMx:1,
      result:'',labelT:0,flyT:0,rt:0,q:-1,wall:[],txt:'',cam:{x:G.ball.x,y:G.ball.y,z:40,yaw:o.yaw||0,pitch:0.3}},o);
    G.state='setpiece';G.cele=null;return G.sp;
  }
  function fim(ok,pts,txt){
    const S=G.sp;if(S.phase==='done')return;
    Object.assign(S,{phase:'done',ok,txt,flyT:0});D.res.push({success:ok,score:pts});
    sfx(ok?'touch':'post');if(ok)G.crowdBoost=Math.max(G.crowdBoost,0.6);
  }
  function correr(p,x,y,v,dt){
    const dx=x-p.x,dy=y-p.y,d=hyp(dx,dy);
    if(d<2){p.vx=p.vy=0;return;}
    p.vx=dx/d*v;p.vy=dy/d*v;p.x+=p.vx*dt;p.y+=p.vy*dt;p.dir=Math.atan2(dy,dx);p.anim+=dt*11;
  }
  function mergulho(p,dt){   // mesmo pulo do goleiro da partida
    if(p.dive>0){p.dive-=dt;p.vy*=Math.pow(0.25,dt);p.y+=p.vy*dt;if(p.dive<=0){p.diveLie=0.9;p.vy=0;puff(p.x,p.y,6,'#d8e6a8',45);}}
    else p.diveLie-=dt;
  }
  function camera(x,y,z,yaw,pitch,dt){
    const C=G.sp.cam,S=G.sp,e=Math.pow(clamp(1-S.t/0.75,0,1),2);   // mesma chegada da falta
    C.x=clamp(x-Math.cos(yaw)*e*50,-36,W+36);C.y=y;C.z=z+e*40;C.yaw=yaw;C.pitch=pitch+e*0.12;
  }
  function anel(proj,x,y,r,c){for(let i=0;i<20;i++){const a=i/20*Math.PI*2+G.t,q=proj(x+Math.cos(a)*r,y+Math.sin(a)*r,0);if(q)R(Math.round(q.x)-1,Math.round(q.y)-1,2,2,c);}}
  function seta(proj,p,c){const q=proj(p.x,p.y,0);if(q)arrowDown(Math.round(q.x),Math.round(q.y-22*q.s*SP3.K-8+Math.sin(G.t*6)*2),c);}
  function barra(rotulo,v){
    const bw=140,bx0=Math.round(VW/2-bw/2),by0=VH-30;
    R(bx0-1,by0-1,bw+2,9,OUT);R(bx0,by0,bw,7,'#3a3a44');R(bx0,by0,Math.round(bw*v),7,v>0.8?'#ff8a2e':'#ffcf2e');R(bx0,by0,Math.round(bw*v),2,'rgba(255,255,255,.35)');
    text(rotulo,VW/2,by0+11,'#cfe8f0',1,'center');
  }
  function ajuda(l1,l2){R(0,47,VW,20,'rgba(10,30,36,.6)');text(l1,VW/2,50,'#ffffff',1,'center');text(l2,VW/2,59,'#ffe9a8',1,'center');}
  function topo(){
    pill(VW/2-58,4,116,15,'#e0602e','#5a2414');text(TITULO,VW/2,9,'#ffffff',1,'center');
    R(VW/2-38,20,76,11,'#0a1e24');
    for(let i=0;i<TOTAL;i++){const r=D.res[i],x=VW/2-34+i*14;R(x-1,22,12,7,OUT);R(x,23,10,5,r?(r.success?'#3dff6a':'#ff4d3a'):(i===D.i?'#ffcf2e':'#3a3a44'));}
  }

  // ---------- PASSES ----------
  const PASSES=[
    {nome:'TOQUE CURTO',bola:[520,294],de:[640,252],ate:[668,240],def:[[610,345]]},
    {nome:'INVERSAO',bola:[510,380],de:[625,215],ate:[680,190],def:[[600,355],[650,300]]},
    {nome:'ENFIADA',bola:[550,294],de:[670,336],ate:[780,322],def:[[650,240],[700,380]]},
    {nome:'POR CIMA DA ZAGA',alto:1,bola:[540,250],de:[700,300],ate:[790,318],def:[[645,283],[660,298],[648,314]]},
    {nome:'LANCAMENTO',alto:1,bola:[430,330],de:[610,235],ate:[730,222],def:[[560,285],[660,262]]},
  ];
  // força certa pra bola chegar no ponto (a faixa verde da barra)
  function ideal(S,alto){
    const b=G.ball,d=hyp(S.ate.x-b.x,S.ate.y-b.y);
    if(!alto)return clamp((d*1.3+70-150)/260,0.15,0.95);
    let p=0.5,e=1e9;for(let q=0.1;q<=1;q+=0.02){const L=spLanding(S,q),x=Math.abs(hyp(L.x-b.x,L.y-b.y)-d*0.9);if(x<e){e=x;p=q;}}return p;
  }
  const FOLGA=0.2;   // quanto pode errar a força e ainda sair perfeito (a faixa verde mostra isso)
  const passes={
    montar(){
      const c=PASSES[D.i],b=bola(c.bola[0],c.bola[1]),olha=(x,y)=>Math.atan2(b.y-y,b.x-x);
      const defs=extras.slice(0,c.def.length);G.players=[eu,outro,...defs,gk];
      por(outro,c.de[0],c.de[1],olha(...c.de));c.def.forEach((d,i)=>por(defs[i],d[0],d[1],olha(...d)));por(gk,W-4,H/2,Math.PI);
      sp({type:'pass',yaw:Math.atan2(c.ate[1]-b.y,c.ate[0]-b.x),kind:c.alto?'alto':'chao',alto:!!c.alto,ate:{x:c.ate[0],y:c.ate[1]},defs});   // já começa de frente pro passe
      spPlaceTaker();spCam(0);narr(c.nome,2.4);
    },
    passo(dt,S,I){
      const b=G.ball;
      if(S.phase==='aim'){
        if(S.t>=0.75){
          const rot=clamp(I.mx,-1,1);
          if(S.charge<0){S.yaw+=rot*dt*0.9;spPlaceTaker();}
          const clique=!!keys.Mouse0,p=I.pass&&!S.prevPass,s=I.shoot&&!clique&&!S.prevShoot;
          if(S.charge<0&&(p||s||(clique&&!S.prevClique))){   // mouse = o passe que a jogada pede
            S.charge=0;S.btn=p?'pass':s?'shoot':'mouse';S.kind=p?'chao':s?'alto':S.alto?'alto':'chao';sfx('touch');}
          S.prevClique=clique;
          if(S.charge>=0){
            const seguro=S.btn==='mouse'?clique:S.btn==='pass'?I.pass:I.shoot&&!clique;
            if(seguro)S.charge=Math.min(1,S.charge+dt/1.2);
            else if(S.charge<0.12){S.charge=-1;narr('SEGURE PARA DAR FORCA',2);}   // toquinho não desperdiça a jogada
            else{const alvoF=ideal(S,S.kind==='alto');S.certo=Math.abs(S.charge-alvoF)<FOLGA;if(S.certo)S.charge=alvoF;S.phase='run';S.rt=0;S.runFrom={x:eu.x,y:eu.y};}
          }
          S.prevPass=I.pass;S.prevShoot=I.shoot;
        }
      }else if(S.phase==='run'){
        S.rt+=dt;const k=Math.min(1,S.rt/0.3),ux=Math.cos(S.yaw),uy=Math.sin(S.yaw);
        eu.x=lerp(S.runFrom.x,b.x-ux*4+uy*4,k);eu.y=lerp(S.runFrom.y,b.y-uy*4-ux*4,k);eu.anim+=dt*14;
        correr(outro,S.ate.x,S.ate.y,105,dt);
        if(k>=1){
          const alto=S.kind==='alto',nota=alto?N2:N1,ajuste=S.certo?0.35:1,ang=S.yaw+randn()*(0.006+(10-nota)*0.0028)*ajuste;
          const v=(alto?150+190*S.charge:150+260*S.charge)*(1+randn()*(10-nota)*0.005*ajuste);
          Object.assign(b,{vx:Math.cos(ang)*v,vy:Math.sin(ang)*v,vz:alto?90+120*S.charge:0,z:alto?1:0});
          eu.dir=ang;S.phase='fly';S.flyT=0;sfx(alto?'shot':'kick');narr(eu.name+(alto?' LANCA':' TOCA'));
        }
      }else if(S.phase==='fly'){
        S.flyT+=dt;updateBall(dt);
        const perto=hyp(b.x-outro.x,b.y-outro.y)<90;
        correr(outro,perto?b.x:S.ate.x,perto?b.y:S.ate.y,135,dt);
        if(S.flyT>0.25)for(const d of S.defs){
          if(hyp(b.x-d.x,b.y-d.y)<40)correr(d,b.x,b.y,30,dt);
          if(b.z<9&&hyp(b.x-d.x,b.y-d.y)<6.5){b.vx*=-0.15;b.vy*=-0.15;fim(false,15,'CORTADO');return;}}
        if(b.z<16&&hyp(b.x-outro.x,b.y-outro.y)<18){
          const bom=S.certo||hyp(b.x-S.ate.x,b.y-S.ate.y)<28;b.vx=b.vy=b.vz=0;b.z=0;fim(true,bom?100:75,bom?'PERFEITO':'BOM PASSE');return;}
        if(b.x<0||b.x>W||b.y<0||b.y>H)fim(false,0,'SAIU');
        else if((S.flyT>0.5&&hyp(b.vx,b.vy)<30&&b.z<1)||S.flyT>4)fim(false,20,'ERROU O PASSE');
      }else{outro.vx=outro.vy=0;for(const d of S.defs)d.vx=d.vy=0;updateBall(dt);}
      spCam(dt);
    },
    ui(proj,S){
      if(S.phase==='done')return;
      const b=G.ball,col=P_COL[0];
      anel(proj,S.ate.x,S.ate.y,12,'#3ff0e6');seta(proj,outro,'#3ff0e6');
      if(S.phase==='fly'||S.t<0.75)return;
      const ux=Math.cos(S.yaw),uy=Math.sin(S.yaw);
      for(let d=14;d<=70;d+=8){const q=proj(b.x+ux*d,b.y+uy*d,0);if(q)R(Math.round(q.x)-1,Math.round(q.y)-1,2,2,col);}
      if(S.kind==='alto'&&S.charge>=0){const L=spLanding(S,S.charge);anel(proj,L.x,L.y,7,'#ffe23a');}
      barra(S.charge<0?'SOLTE NO VERDE':S.kind==='alto'?'FORCA DO LANCAMENTO':'FORCA DO PASSE',Math.max(0,S.charge));
      {const f=ideal(S,S.kind==='alto'),x=Math.round(VW/2-70),y=VH-30,a=x+Math.round(140*Math.max(0,f-FOLGA)),l=x+Math.round(140*Math.min(1,f+FOLGA))-a;R(a,y-4,l,3,'#3dff6a');R(a,y+8,l,2,'#3dff6a');}
      if(S.alto)text('ZAGA FECHADA: TOQUE POR CIMA',VW/2,72,'#ffcf2e',1,'center');
      ajuda(isTouch?'JOYSTICK: GIRA A CAMERA':'SETAS OU A/D: GIRA A CAMERA',isTouch?'SEGURE PASSE (RASTEIRO) OU CHUTE (POR CIMA) E SOLTE':'SEGURE ESPACO, E (POR CIMA) OU O MOUSE E SOLTE');
    },
  };

  // ---------- PENALTIS e FINALIZACAO: a própria cobrança do FUT7, com o goleiro do treino ----------
  const CHUTES=[
    {nome:'DE FRENTE',bola:[W-150,H/2],zaga:0},
    {nome:'PELA ESQUERDA',bola:[W-135,H/2-85],zaga:1},
    {nome:'DE LONGE',bola:[W-185,H/2+60],zaga:2},
    {nome:'PELA DIREITA',bola:[W-120,H/2+55],zaga:1},
    {nome:'COM BARREIRA',bola:[W-165,H/2-20],zaga:3},
  ];
  function chute(pen){return{
    montar(){
      const c=pen?{nome:'PENALTI '+(D.i+1),bola:[W-PEN_D,H/2],zaga:0}:CHUTES[D.i],b=bola(c.bola[0],c.bola[1]),yaw=Math.atan2(H/2-b.y,W-b.x);
      const wall=extras.slice(0,c.zaga);G.players=[eu,...wall,gk];
      por(gk,W-4,H/2,Math.PI);
      wall.forEach((p,i)=>{const off=(i-(c.zaga-1)/2)*8,ux=Math.cos(yaw),uy=Math.sin(yaw);
        por(p,b.x+ux*SP3.wallD-uy*off,b.y+uy*SP3.wallD+ux*off,yaw+Math.PI);p.wall=true;});
      sp({type:pen?'pen':'fk',yaw,wall});spPlaceTaker();spCam(0);narr(c.nome,2.4);
    },
    passo(dt,S,I){
      const b=G.ball;eu.input=I;
      for(const p of S.wall)p.wallT-=dt;
      if(S.phase==='aim'||S.phase==='run'){stepSetPiece(dt);S.t-=dt;if(S.phase==='fly')gk.stun=0;return;}   // stepSetPiece já conta o tempo
      S.labelT-=dt;mergulho(gk,dt);updateBall(dt);
      if(S.phase==='fly'){
        S.flyT+=dt;
        if(!pen&&S.flyT>0.26&&gk.dive<=0&&gk.diveLie<=0&&b.vx>20){   // goleiro lê o chute e pula
          const t=(gk.x-b.x)/b.vx,ty=b.y+b.vy*t;
          if(t>0&&t<0.4&&Math.abs(ty-gk.y)>8)startDive(gk,Math.sign(ty-gk.y),true,Math.max(3,Math.abs(ty-gk.y)*rand(0.2,0.8)-7),t);
        }
        for(const p of S.wall)if(hyp(b.x-p.x,b.y-p.y)<6&&b.z<(p.wallT>0?14:12)){b.vx*=-0.25;b.vy*=0.3;fim(false,20,'NA BARREIRA');return;}
        const solto=gk.dive>0||gk.diveLie>0;
        if(Math.abs(b.x-gk.x)<7&&Math.abs(b.y-gk.y)<(!pen?(solto?5.5:5):solto?7.5:6)&&b.z<(solto?22:18)){
          b.vx=-Math.abs(b.vx)*0.25;b.vy*=0.4;b.vz=30;sfx('save');fim(false,30,'DEFENDEU!');return;}
        if(b.x>=W){
          const dentro=Math.abs(b.y-H/2)<GOAL_H/2&&b.z<GOAL_Z;
          if(dentro){const canto=Math.abs(b.y-H/2)>GOAL_H/2-12||b.z>13;G.state='goal';fim(true,canto?100:80,canto?'GOLACO!':'GOL!');G.cele={t:3,team:0};}
          else fim(false,10,b.z>=GOAL_Z?'POR CIMA':'PRA FORA');
        }else if(b.y<0||b.y>H||(S.flyT>0.5&&hyp(b.vx,b.vy)<30&&b.z<1)||S.flyT>3.5)fim(false,10,'PRA FORA');
      }
      spCam(dt);
    },
    ui(proj,S){
      if(S.phase!=='done')origUI(proj);   // mira, força, efeito e o círculo do pênalti
      R(4,4,120,11,'#0a1e24');text(pen?'PENALTI':'FINALIZACAO',8,8,P_COL[0],1,'left');
    },
  };}

  // ---------- GOLEIRO ----------
  const BOMBAS=[{x:PEN_D,y:H/2,v:185},{x:110,y:H/2-60,v:200},{x:120,y:H/2+55,v:210},{x:150,y:H/2,v:235},{x:95,y:H/2+20,v:215}];
  const goleiro={
    montar(){
      const c=BOMBAS[D.i];bola(c.x,c.y);G.semGol=0;G.players=[eu,outro];
      por(eu,5,H/2,0);const yaw=Math.atan2(H/2-c.y,-c.x);
      por(outro,c.x-Math.cos(yaw)*34,c.y-Math.sin(yaw)*34+8,yaw);
      sp({type:'gk',att:1,def:0,yaw:0,c,espera:rand(1.1,2),foi:0});this.cam(0);narr('PREPARE-SE...',2);
    },
    cam(dt){camera(-36,H/2,34,0,0.24,dt);},
    passo(dt,S,I){
      const b=G.ball,c=S.c,aperta=(I.pass&&!S.prevPass)||(I.shoot&&!S.prevShoot);
      S.prevPass=I.pass;S.prevShoot=I.shoot;
      if(S.phase!=='done'&&S.t>0.75){
        if(aperta&&!S.foi){S.foi=1;const lado=I.mx>0.3?1:I.mx<-0.3?-1:0;
          if(lado)startDive(eu,lado,true,19+N1,0.46);else{eu.dive=0.42;eu.diveDir=1;eu.vy=0;}
          if(S.phase!=='fly')S.cedo=lado;}
        else if(!S.foi&&eu.diveLie<=0){eu.y=clamp(eu.y+clamp(I.mx,-1,1)*(34+N2*2)*dt,H/2-10,H/2+10);eu.anim+=Math.abs(I.mx)*dt*9;}
      }
      mergulho(eu,dt);
      if(S.phase==='aim'){if(S.t>S.espera){S.phase='run';S.rt=0;S.de={x:outro.x,y:outro.y};narr('');}}
      else if(S.phase==='run'){
        S.rt+=dt;const k=Math.min(1,S.rt/0.6),ux=Math.cos(outro.dir),uy=Math.sin(outro.dir);
        outro.x=lerp(S.de.x,c.x-ux*4,k);outro.y=lerp(S.de.y,c.y-uy*4,k);outro.vx=ux*40;outro.anim+=dt*14;
        if(k>=1){
          outro.vx=0;const lado=S.cedo?-S.cedo:(Math.random()<0.5?-1:1);   // pulou antes: ele manda no outro canto
          const ty=H/2+lado*rand(9,GOAL_H/2-3),tz=rand(2,GOAL_Z-4),d=hyp(c.x,ty-c.y),v=c.v,t=-Math.log(1-d*FRIC_A/v)/FRIC_A;
          const a=Math.atan2(ty-c.y,-c.x);
          Object.assign(b,{vx:Math.cos(a)*v,vy:Math.sin(a)*v,z:1,vz:(tz-1+0.5*GRAV*t*t)/t});S.phase='fly';S.flyT=0;sfx('shot');narr(outro.name+' BATE!');
        }
      }else{
        S.flyT+=dt;updateBall(dt);
        if(S.phase==='fly'){
          const solto=eu.dive>0||eu.diveLie>0;
          if(b.x<eu.x+4&&b.x>-2&&Math.abs(b.y-eu.y)<(solto?13:10)&&b.z<(solto?27:22)){
            b.vx=Math.abs(b.vx)*0.3;b.vy+=(b.y-eu.y)*8;b.vz=40;sfx('save');fim(true,100,'DEFENDEU!');G.cele={t:2,team:0};}
          else if(b.x<=0){if(Math.abs(b.y-H/2)<GOAL_H/2&&b.z<GOAL_Z){G.state='goal';fim(false,10,'GOL DELES');}else fim(true,70,'PRA FORA');}
          else if(S.flyT>3)fim(true,70,'NAO CHEGOU');
        }
      }
      this.cam(dt);
    },
    ui(proj,S){
      for(const s of [-1,1]){const y=H/2+s*GOAL_H/2;   // traves e linha do gol
        for(let z=0;z<=GOAL_Z;z+=1.5){const q=proj(0,y,z);if(q)R(Math.round(q.x)-2,Math.round(q.y)-2,4,4,'#f6f8f8');}
        for(let d=0;d<=GOAL_H/2;d+=3){const q=proj(0,H/2+s*d,0);if(q)R(Math.round(q.x)-1,Math.round(q.y)-1,3,2,'#f6f8f8');}}
      if(S.phase==='done')return;
      seta(proj,eu,P_COL[0]);
      if(S.phase!=='fly')ajuda(isTouch?'JOYSTICK: SE AJEITE NO GOL':'A/D: SE AJEITE NO GOL',isTouch?'LADO + PASSE OU CHUTE PARA PULAR NA HORA':'LADO + ESPACO OU E PARA PULAR NA HORA');
    },
  };

  // ---------- DRIBLES e DEFESA: duelo no tempo certo ----------
  function duelo(drible){return{
    montar(){
      const x0=drible?560:330,y0=H/2+rand(-60,60);bola(x0+9,y0);
      G.players=[eu,outro,gk];por(eu,x0,y0,0);por(outro,x0+(drible?120:135),y0,Math.PI);por(gk,W-4,H/2,Math.PI);
      const lado=Math.random()<0.5?-1:1;
      sp({type:'duelo',lado,finta:D.i>=3||(D.i===2&&Math.random()<0.5),T:[1.5,1.4,1.3,1.2,1.1][D.i],y0,espera:rand(0.9,1.5)});
      G.ball.x=drible?eu.x+9:outro.x-9;this.cam(0);narr(drible?'PASSE PELO MARCADOR':'ROUBE A BOLA',1.6);
    },
    cam(dt){camera(eu.x-52,H/2+(eu.y-H/2),19,0,0.14,dt);},
    passo(dt,S,I){
      const b=G.ball,lado=I.mx>0.5?1:I.mx<-0.5?-1:0,novo=lado&&lado!==S.prevMx;S.prevMx=lado;
      const janela=0.16+N1*0.01;
      if(S.phase==='aim'){if(S.t>S.espera){S.phase='run';S.rt=0;S.gap=outro.x-eu.x;}}
      else if(S.phase==='run'){
        S.rt+=dt;const k=S.rt/S.T;
        if(drible){eu.x+=45*dt;eu.vx=45;eu.anim+=dt*11;}
        outro.x=eu.x+Math.max(12,lerp(S.gap,16,k));outro.vx=-60;outro.anim+=dt*11;
        const mostra=S.finta&&k<0.5?-S.lado:S.lado;   // nas últimas, ele finta antes
        outro.y=lerp(outro.y,S.y0+mostra*7,Math.min(1,dt*8));
        if(drible){b.x=eu.x+9+Math.sin(eu.anim*2)*1.5;b.y=eu.y;}else{b.x=outro.x-9+Math.sin(outro.anim*2)*2;b.y=outro.y;}
        if(novo){
          const e=Math.abs(S.rt-S.T),certo=drible?-S.lado:S.lado;S.fui=lado;
          if(e>janela)fim(false,20,S.rt<S.T?'CEDO DEMAIS':'TARDE');
          else if(lado!==certo)fim(false,15,'LADO ERRADO');
          else{const top=e<0.085;fim(true,top?100:75,drible?(top?'CANETA!':'PASSOU!'):(top?'DESARME LIMPO!':'ROUBOU!'));}
        }else if(S.rt>S.T+janela){S.fui=0;fim(false,10,drible?'PERDEU A BOLA':'PASSOU POR VOCE');}
        if(S.phase==='done'){if(S.ok)outro.fallen=2;else if(drible)eu.fallen=2;}
      }else if(S.phase==='done'){
        eu.vx=outro.vx=0;
        if(S.ok&&drible){eu.x+=55*dt;eu.y=lerp(eu.y,S.y0+S.fui*16,Math.min(1,dt*9));eu.vx=55;eu.anim+=dt*11;b.x=eu.x+9;b.y=eu.y;}
        else if(S.ok){eu.y=lerp(eu.y,S.y0+S.fui*7,Math.min(1,dt*9));b.x=lerp(b.x,eu.x+9,Math.min(1,dt*10));b.y=lerp(b.y,eu.y,Math.min(1,dt*10));}
        else if(drible){b.x=lerp(b.x,outro.x-9,Math.min(1,dt*6));b.y=lerp(b.y,outro.y,Math.min(1,dt*6));}
        else{outro.x-=80*dt;outro.y=lerp(outro.y,S.y0+S.lado*20,Math.min(1,dt*8));outro.vx=-80;outro.anim+=dt*11;b.x=outro.x-9;b.y=outro.y;}
      }
      this.cam(dt);
    },
    ui(proj,S){
      if(S.phase==='done')return;
      const mostra=S.finta&&S.rt<S.T*0.5?-S.lado:S.lado;
      if(S.phase==='run'){
        const q=proj(outro.x,outro.y,0);
        if(q){const y=Math.round(q.y-22*q.s*SP3.K-10);text(mostra>0?'>>>':'<<<',Math.round(q.x+mostra*14),y,'#ffcf2e',2,'center');}
        const a=proj(drible?outro.x:G.ball.x,drible?outro.y:G.ball.y,drible?8:2);
        if(a){const e=S.rt-S.T,janela=0.16+N1*0.01,rr=9+40*Math.max(0,-e),c=Math.abs(e)<janela?'#3dff6a':e>0?'#ff4d3a':'#ffffff';
          ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.beginPath();ctx.arc(a.x,a.y,rr,0,7);ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle=c;ctx.beginPath();ctx.arc(a.x,a.y,rr,0,7);ctx.stroke();ctx.lineWidth=1;}
      }
      ajuda(drible?'VA PARA O LADO CONTRARIO DA SETA':'VA PARA O MESMO LADO DA SETA',(isTouch?'PUXE O JOYSTICK':'APERTE A OU D')+' QUANDO O CIRCULO FICAR VERDE');
    },
  };}

  // ---------- motor ----------
  const M={passes,penaltis:chute(true),finalizacao:chute(false),goleiro,dribles:duelo(true),defesa:duelo(false)}[TIPO];
  function proximo(){
    D.i++;
    if(D.i<TOTAL){M.montar();return;}
    D.fim=1;if(window.parent!==window)parent.postMessage({type:'treino:fim',results:D.res},location.origin);
  }
  step=function(dt){
    if(G.paused||!G.sp)return;
    G.t+=dt;G.msgT-=dt;G.narr.t-=dt;stepFx(dt);
    const S=G.sp,I=readInput(0);
    if(D.fim){   // sozinho (fora do site): aperta de novo pra repetir
      D.fora+=dt;if(window.parent===window&&D.fora>1&&(I.pass||I.shoot)){D.i=0;D.res=[];D.fim=D.fora=0;M.montar();}
      return;}
    S.t+=dt;
    const feito=S.phase==='done';
    M.passo(dt,S,I);
    if(feito){S.pausa=(S.pausa||0)+dt;if(S.pausa>1.6)proximo();}
  };
  origUI=drawSetPieceUI;
  drawSetPieceUI=function(proj){
    const S=G.sp;
    if(!D.fim)M.ui(proj,S);
    topo();
    if(G.narr.t>0&&G.narr.s){const w=G.narr.s.length*4+10,x=Math.round(VW/2-w/2);R(x,34,w,11,'rgba(10,30,36,.75)');text(G.narr.s,VW/2,37,'#ffe9a8',1,'center');}
    if(D.fim){
      R(0,VH/2-30,VW,60,'rgba(10,30,36,.85)');
      text('TREINO CONCLUIDO',VW/2,VH/2-22,'#ffcf2e',2,'center');
      text(D.res.filter(r=>r.success).length+' DE '+TOTAL+' ACERTOS',VW/2,VH/2,'#ffffff',1,'center');
      text(window.parent===window?'APERTE PASSE PARA REPETIR':'SALVANDO...',VW/2,VH/2+14,'#cfe8f0',1,'center');
    }else if(S.phase==='done')text(S.txt,VW/2,VH-44,S.ok?'#3dff6a':'#ff4d3a',2,'center');
  };

  const cor=Q.get('cor');if(/^[0-9a-f]{6}$/i.test(cor||''))TEAMS[0].shirt='#'+cor;
  togglePause=function(){};   // no treino não tem pausa (perder o foco abria o menu da partida)
  Object.assign(SEL,{imp:'amistoso',role:'jogador',p1:'VOL',tod:['dia','tarde','noite'].includes(Q.get('hora'))?Q.get('hora'):'tarde'});
  startMatch();
  const de=(t,r)=>G.players.find(p=>p.team===t&&p.role===r);
  for(const p of G.players)p.human=-1;
  if(TIPO==='goleiro'){eu=de(0,'GOL');outro=de(1,'ATA');gk=de(1,'GOL');}
  else{eu=de(0,'VOL');outro=TIPO==='passes'?de(0,'ATA'):de(1,'VOL');gk=de(1,'GOL');}
  eu.human=0;eu.stats.chute=N1;eu.stats.passe=N2;
  extras=G.players.filter(p=>p.team===1&&!p.isGK&&p!==outro).slice(0,3);
  const nome=(Q.get('nome')||'').normalize('NFD').replace(/[^A-Za-z0-9 ]/g,'').toUpperCase().slice(0,12);
  if(nome)eu.name=nome;
  G.goalCard=null;G.fx=[];
  for(const id of ['b_thru','b_sprint','b_pause','b_coach'])$(id).style.display='none';
  M.montar();
  // o treino enche a tela toda (o jogo normal só aumenta em múltiplos fechados e sobrava borda)
  const encher=()=>{const k=Math.min(innerWidth/VW,innerHeight/VH);cv.style.width=Math.floor(VW*k)+'px';cv.style.height=Math.floor(VH*k)+'px';};
  addEventListener('resize',encher);encher();
  focus();addEventListener('pointerdown',()=>focus(),true);   // o clique no campo não dava o teclado pro treino
})();
