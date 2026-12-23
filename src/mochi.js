// Peekaboo mascots in the Mochi style. Needs three.js r128.
// const m = Mochi(canvas, 'pe' | 'eka' | 'boo'); m.set(value); m.play();
// pe: value = how often a habit repeats (20-95). eka: cards packed (0-3). boo: surprise score (0-5).
window.Mochi=(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const INK='#22162b',CREAM='#fff3e0',PINK='#ff9fa8',SKIN={pe:'#ff7d6c',eka:'#f7b267',boo:'#8570b5'};
const mat=(h,r=.62)=>new THREE.MeshStandardMaterial({color:new THREE.Color(h).convertSRGBToLinear(),roughness:r});
const SPH=new THREE.SphereGeometry(1,48,32);
const wide=y=>y<0?1+.13*Math.sin(-y*Math.PI*.8):1;
const BLOB=(()=>{const g=SPH.clone(),a=g.attributes.position;for(let i=0;i<a.count;i++){const y=a.getY(i),k=wide(y);a.setXYZ(i,a.getX(i)*k,y<0?y*.8:y,a.getZ(i)*k)}g.computeVertexNormals();return g})();
const add=(p,g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const ball=(p,h,c,s,r)=>{const o=add(p,SPH,mat(h,r),...c);o.scale.set(...s);return o};
const drop=(r,h)=>{const q=[];for(let i=0;i<=16;i++){const u=i/16;q.push(new THREE.Vector2(r*Math.sqrt(1-u)*(1-.25*u),h*u))}return new THREE.LatheGeometry(q,28)};
const group=(p,x=0,y=0,z=0,rz=0)=>{const g=new THREE.Group();g.position.set(x,y,z);g.rotation.z=rz;p.add(g);return g};
const texture=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.paint=()=>{const x=c.getContext('2d');x.clearRect(0,0,w,h);paint(x);t.needsUpdate=true};t.paint();return t};
const pill=(x,a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.fill()};

// Body and face shared by all three. "keep" holds features that must not stretch with the body.
const base=(g,kind,R)=>{
 const w=group(g),keep=[],C=[0,.75,0],body=add(w,BLOB,mat(SKIN[kind]),...C);body.scale.set(...R);
 const on=(a,b,lift=0)=>{const d=V(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)),j=wide(d.y),n=V(d.x/R[0],d.y/R[1],d.z/R[2]).normalize();
  const f=group(w,C[0]+d.x*R[0]*j+n.x*lift,C[1]+d.y*R[1]*(d.y<0?.8:1)+n.y*lift,C[2]+d.z*R[2]*j+n.z*lift);f.quaternion.setFromUnitVectors(V(0,0,1),n);keep.push(f);return f};
 const eyes=[-1,1].map(s=>{const e=on(s*.38,.04,.01);ball(e,INK,[0,0,0],[.105,.135,.06],.12);ball(e,'#fff',[-.032,.05,.052],[.036,.036,.015],.3);ball(e,'#fff',[.032,-.045,.052],[.017,.017,.01],.3);
  ball(on(s*.66,-.14,.005),PINK,[0,0,0],[.125,.075,.025],.8);return e});
 const m=on(0,-.06,.02),lips=group(m);for(const s of[-1,1]){const o=add(lips,new THREE.TorusGeometry(.058,.016,10,20,Math.PI),mat(INK,.5),s*.058,.02,.01);o.rotation.z=Math.PI}
 return{w,on,keep,eyes,lips,mouth:m,group:(...a)=>{const x=group(w,...a);keep.push(x);return x},
  scale(x,y){w.scale.set(x,y,x);keep.forEach(k=>k.scale.set(1/x,1/y,1/x))}}};

const make={
pe(g){
 const b=base(g,'pe',[1.02,.94,.92]);b.lips.visible=false;
 for(const s of[-1,1])ball(b.on(s*.38,.04,-.035),CREAM,[0,0,0],[.27,.3,.065],.7);
 const k=b.on(0,-.07,.05),jaw=group(k,0,-.06,-.04);ball(k,'#ffb03a',[0,.03,.02],[.16,.115,.17],.35);ball(jaw,'#ef8f1c',[0,-.02,.03],[.115,.06,.13],.4);
 for(const a of[-1,0,1]){const e=b.group(a*.14,1.62,-.02,-a*.5);add(e,drop(.1,a?.3:.42),mat('#ffcb3d'))}
 const wings=[-1,1].map(s=>{const o=group(b.w,s*.98,.98,0);ball(o,'#5b9bea',[s*.05,-.3,0],[.14,.42,.3]);ball(g,'#ffb03a',[s*.3,.07,.72],[.2,.075,.22],.6);return o});
 const tex=texture(320,220,x=>{x.fillStyle='#fffaf0';pill(x,6,6,308,140,40);x.beginPath();x.moveTo(130,140);x.lineTo(190,140);x.lineTo(160,196);x.fill();x.fillStyle='#2a1c33';x.font='72px "Bagel Fat One",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('A site!',160,80)});
 const talk=[[-.95,2.5],[1,2.62],[-.9,3.28],[.95,3.4]].map(([x,y])=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));s.position.set(x,y,.6);g.add(s);return s});
 return{...b,texs:[tex],start:75,turn:.0,pose(v,t,p){const hop=p>0?Math.abs(Math.sin(p*9)):0,q=still?0:Math.sin(t*2.4)*.02;b.w.position.y=hop*.3;b.scale(1-q-hop*.05+(p>0?(1-hop)*.07:0),1+q+hop*.08-(p>0?(1-hop)*.11:0));
  jaw.position.y=-.06-(p>0?hop*.09:.02);wings.forEach((o,i)=>o.rotation.z=(i?1:-1)*(.28+hop*1.1));
  const n=(v-15)/20;talk.forEach((s,i)=>{const z=Math.min(1,Math.max(0,n-i+.5));s.visible=z>.05;const u=z*(p>0?1+.12*hop:1);s.scale.set(1.2*u,.82*u,1)})}}},
eka(g){
 const b=base(g,'eka',[1.02,.94,.92]);
 for(const s of[-1,1]){const e=b.group(s*.68,1.42,-.05,-s*.4);ball(e,SKIN.eka,[0,0,0],[.21,.21,.11]);ball(e,PINK,[0,-.01,.07],[.13,.13,.06],.8);ball(g,PINK,[s*.34,.07,.8],[.2,.085,.24],.7)}
 const belly=b.on(0,-.66,-.05);ball(belly,CREAM,[0,0,0],[.46,.26,.1]);
 const ch=[-1,1].map(s=>ball(b.w,SKIN.eka,[s*.7,.56,.38],[.3,.3,.3]));
 const teeth=group(b.mouth,0,-.065,.02);for(const s of[-1,1])add(teeth,new THREE.BoxGeometry(.036,.055,.02),mat('#fff',.3),s*.02,0,0);
 let label='Card 2';const tex=texture(256,300,x=>{x.fillStyle='#fff';x.fillRect(0,0,256,300);x.fillStyle='#0d7a7a';x.fillRect(0,0,256,96);x.fillStyle='#fff';x.font='800 60px Figtree,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(label,128,51);x.fillStyle='#d3c6d8';pill(x,32,130,192,24,12);pill(x,32,186,192,24,12);pill(x,32,242,120,24,12)});
 const hold=group(g),card=group(hold),m=mat('#fff',.6);add(card,new THREE.BoxGeometry(.48,.56,.05),[m,m,m,m,new THREE.MeshStandardMaterial({map:tex,roughness:.6}),m]);for(const s of[-1,1])ball(hold,SKIN.eka,[s*.27,.36,1.17],[.13,.11,.12]);
 return{...b,texs:[tex],start:1,label(t){label=t;tex.paint()},pose(v,t,p){const q=still?0:Math.sin(t*2.4)*.018,c=Math.max(0,v),e=p>0?Math.sin(Math.min(1,p/.9)*Math.PI):0;b.scale(1+c*.085-q+e*.05,1+c*.03+q-e*.06);ch.forEach((o,i)=>{const r=.26+c*.075;o.scale.set(r,r*.95,r);o.position.x=(i?1:-1)*(.7+c*.05)});
  hold.position.z=c*.1;card.position.set(0,.4+e*.42,1.12);card.scale.setScalar(Math.max(.01,1-e));card.rotation.x=-.1}}},
boo(g){
 const b=base(g,'boo',[.92,.86,.82]);b.lips.position.y=.0;
 const ears=[-1,1].map(s=>{const e=b.group(s*.52,1.3,0,-s*.4),o=add(e,drop(.3,.56),mat(SKIN.boo));o.scale.z=.55;const n=add(e,drop(.18,.37),mat(PINK,.8),0,.05,.085);n.scale.z=.5;return e});
 const gasp=ball(b.mouth,'#7a2744',[0,-.02,.0],[.08,.11,.04],.5);
 const box=group(g),X=1.12,Z=1.04,H=.74,c=mat('#e3aa68',.85),paws=[];for(const s of[-1,1]){add(box,new THREE.BoxGeometry(X*2+.08,H,.08),c,0,H/2,s*Z);add(box,new THREE.BoxGeometry(.08,H,Z*2),c,s*X,H/2,0);const f=add(box,new THREE.BoxGeometry(.4,.06,Z*1.9),mat('#f3c78c',.85),s*(X+.16),H-.09,0);f.rotation.z=-s*.5;paws.push(ball(box,SKIN.boo,[s*.6,H+.02,Z+.02],[.18,.14,.17]))}
 add(box,new THREE.BoxGeometry(.32,H,.02),mat('#fbe0b5',.6),0,H/2,Z+.05);
 const bang=group(g);const top=add(bang,drop(.13,.46),mat('#ff6f61',.4),0,.62,0);top.rotation.x=Math.PI;ball(bang,'#ff6f61',[0,.02,0],[.095,.095,.095],.4);
 return{...b,box,bang,start:4.3,pose(v,t,p,flat){const s=Math.max(0,Math.min(6,v)),q=still?0:Math.sin(t*2.4)*.015,y=flat?1:.98+s*.055,up=flat?0:-.12+s*.115;b.w.position.y=up;b.scale(1.02-s*(flat?0:.014)-q,y+q);
  const o=THREE.MathUtils.smoothstep(s,2.2,3.2);b.lips.visible=o<.4;gasp.visible=o>=.4;gasp.scale.set(.05+s*.009,.05+s*.017,.04);b.eyes.forEach(e=>{e.wide=.85+s*.09});ears.forEach((e,i)=>e.rotation.z=(i?-1:1)*(.62-s*.075));
  const z=THREE.MathUtils.smoothstep(s,3.2,3.9);bang.visible=z>.02;bang.position.set(0,(.75+.86)*y+up+.3,.2);bang.scale.setScalar(z);bang.rotation.z=still?0:Math.sin(t*5)*.12}}}};

return(canvas,kind)=>{
 const r=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});r.outputEncoding=THREE.sRGBEncoding;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
 const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(20,1,.1,60),home=()=>{cam.fov=20;cam.position.set(0,3.6,12.6);cam.lookAt(0,1.72,0)};home();
 sc.add(new THREE.HemisphereLight(0xffffff,0xffd9c4,.68));const l=new THREE.DirectionalLight(0xfff4e6,.66);l.position.set(-1.8,9,5);l.castShadow=true;l.shadow.mapSize.set(1024,1024);Object.assign(l.shadow.camera,{left:-3,right:3,top:4,bottom:-3,near:1,far:20});l.shadow.normalBias=.04;l.shadow.radius=7;sc.add(l);
 const back=new THREE.DirectionalLight(0xffffff,.35);back.position.set(4,4,-5);sc.add(back);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,14),new THREE.ShadowMaterial({opacity:.2}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;sc.add(floor);
 const g=group(sc),m=make[kind](g);let want=m.start,x=want,v=0,turn=0,look=[0,0],lx=0,ly=0,play=0,hide=0,see=true,last=0,at=null;
 const render=t=>{const blink=!still&&(t+want*.3)%3.9<.12?.12:1;m.pose(kind==='boo'?x:Math.max(0,x),t,play);m.eyes.forEach(e=>{const k=e.wide||1;e.scale.x*=k;e.scale.y*=k*blink});g.rotation.set(ly*.25,turn+lx*.6+(still?0:Math.sin(t*.7)*.08),0);r.render(sc,cam)};
 const now=()=>{x=want;v=0;play=0;render(1)};
 const size=()=>{const w=canvas.clientWidth||360,h=canvas.clientHeight||400;r.setPixelRatio(Math.min(devicePixelRatio||1,2));r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();if(still)now()};
 const tick=ms=>{requestAnimationFrame(tick);const t=ms/1000,dt=Math.min(.04,t-last);last=t;if(!see)return;play=Math.max(0,play-dt);hide=Math.max(0,hide-dt);const to=hide>0?0:want;
  for(let i=0;i<2;i++){v+=((to-x)*130-v*8)*dt/2;x+=v*dt/2}lx+=(look[0]-lx)*.12;ly+=(look[1]-ly)*.12;render(t)};
 canvas.onpointerdown=e=>{at=e.clientX;canvas.setPointerCapture(e.pointerId)};canvas.onpointerup=canvas.onpointercancel=()=>at=null;canvas.onpointerleave=()=>look=[0,0];
 canvas.onpointermove=e=>{const b=canvas.getBoundingClientRect();look=[(e.clientX-b.left)/b.width-.5,(e.clientY-b.top)/b.height-.5];if(at!==null){turn+=(e.clientX-at)*.012;at=e.clientX}if(still)now()};
 canvas.onkeydown=e=>{const d={ArrowLeft:-.3,ArrowRight:.3}[e.key];if(d){e.preventDefault();turn+=d;if(still)now()}};
 const api={set(n){want=n;if(still)now()},play(){if(still)return now();if(kind==='boo')hide=.75;else play=kind==='pe'?1.4:.9},label:t=>m.label&&m.label(t),
  repaint(){(m.texs||[]).forEach(t=>t.paint());if(still)now()},
  // small round-badge picture of Boo's surprised face
  badge(){m.box.visible=m.bang.visible=floor.visible=false;r.setPixelRatio(1);r.setSize(260,260,false);cam.aspect=1;cam.fov=11.5;cam.position.set(0,1.6,12.6);cam.lookAt(0,1.02,0);cam.updateProjectionMatrix();m.pose(4.3,0,0,true);m.bang.visible=false;m.eyes.forEach(e=>{e.scale.x*=1.25;e.scale.y*=1.25});r.render(sc,cam);const u=canvas.toDataURL('image/png');m.box.visible=floor.visible=true;home();size();return u}};
 const ro=new ResizeObserver(size);ro.observe(canvas);const io=new IntersectionObserver(e=>see=e[e.length-1].isIntersecting);io.observe(canvas);size();render(1);if(!still)requestAnimationFrame(tick);return api};
})();
