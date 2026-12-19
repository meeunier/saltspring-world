import { finishes as gpuFinishes } from '../gpu/bindings.ts';
import * as THREE from 'three';

// Estimated stations, beam, heights and moored pole positions. Shallow display hull.
// Metres, +Z forward, +Y up. Origin at mid-length on the waterline.
export function fishingBoat(): THREE.Group {
  type Point = [number, number, number];
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const finishes: number[] = [];
  const paint = new THREE.Color();
  const hull = 0xcddade, white = 0xe0e5e1, sky = 0x4babe4, blue = 0x143b85;
  const black = 0x1c2832, glass = 0x183746, wood = 0x81452c, rail = 0x4c3024;
  const alloy = 0x99a7a8, steel = 0x526268, red = 0xc14332, orange = 0xf66531;
  const tau = 2 * Math.PI;
  // Each vertex keeps its own finish so all fittings render in one pass.
  const deckPaint=0x9baead, roof=0xbcc7c5, rubber=0x212b31, rope=0xb2986c;
  function finish(color:number){
    if(color===hull) return 1;
    if(color===wood || color===rail) return 2;
    if(color===alloy || color===steel || color===black) return 3;
    if(color===glass) return 4;
    if(color===roof) return 5;
    if(color===deckPaint) return 6;
    if(color===sky) return 7;
    return 0;
  }
  function vertex(p:Point, color:number, shade=1) {
    positions.push(...p);
    finishes.push(finish(color));
    paint.setHex(color);
    colors.push(paint.r*shade,paint.g*shade,paint.b*shade);
  }
  function face(color: number, ...points: Point[]) {
    const start = positions.length / 3;
    for (const p of points) vertex(p, color);
    for (let i = 2; i < points.length; ++i) indices.push(start, start + i - 1, start + i);
  }
  function strip(color: number, a: Point[], b: Point[], closed = false) {
    for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % a.length;
      face(color, a[i], a[j], b[j], b[i]);
    }
  }
  function solid(color: number, a: Point[], b: Point[]) {
    strip(color, a, b, true);
    face(color, ...a.reverse());
    face(color, ...b);
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, l: number) {
    const rim = (v: number): Point[] => [[x-w/2,v,z-l/2],[x-w/2,v,z+l/2],[x+w/2,v,z+l/2],[x+w/2,v,z-l/2]];
    solid(color, rim(y-h/2), rim(y+h/2));
  }
  function tube(color: number, a: Point, b: Point, r: number, end = r, n = 6) {
    const axis = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u = new THREE.Vector3(Math.abs(axis.y) > .9 ? 1 : 0, Math.abs(axis.y) > .9 ? 0 : 1, 0);
    u.cross(axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis,u);
    const ring = (p: Point, radius: number): Point[] => Array.from({length:n}, (_,i) => {
      const c = radius*Math.cos(i*tau/n), s = radius*Math.sin(i*tau/n);
      return [p[0]+c*u.x+s*v.x,p[1]+c*u.y+s*v.y,p[2]+c*u.z+s*v.z];
    });
    const low=ring(a,r), high=ring(b,end);
    skin(color,[low,high],true);
    face(color,...low.reverse());
    face(color,...high);

  }
  const wire = (a: Point, b: Point) => tube(steel,a,b,.014,.014,3);

  // Shared vertices give each curved sheet continuous normals. At hard chines,
  // mouldings and pane boundaries the sheets are deliberately separate.
  function skin(color:number, rows:Point[][], closed=false, shade=(i:number,j:number)=>1) {
    const start=positions.length/3, n=rows[0].length;
    rows.forEach((row,i)=>row.forEach((p,j)=>vertex(p,color,shade(i,j))));
    for(let i=1;i<rows.length;i++) for(let j=0;j<n-(closed?0:1);j++){
      const a=start+(i-1)*n+j,b=start+(i-1)*n+(j+1)%n;
      indices.push(a,b,b+n,a,b+n,a+n);
    }
  }
  const steps=(n:number)=>Array.from({length:n+1},(_,i)=>i/n);
  const sides=[-1,1];
  const pi=Math.PI;
  const clamp=(x:number)=>Math.min(1,Math.max(0,x));
  const path=(color:number,pts:Point[],r:number,n=6)=>{
    for(let i=1;i<pts.length;i++) tube(color,pts[i-1],pts[i],r,r,n);
  };
  // Half breadths and sheer. Centripetal interpolation rounds the quarters
  // without widening the stem. The water sections tuck under the counter.
  const spline=new THREE.CatmullRomCurve3([
    [-8.305,1.80,1.602],[-8.201,2.061,1.59],[-7.82,2.248,1.563],
    [-6.42,2.397,1.494],[-4,2.49,1.477],[-1.4,2.512,1.556],
    [.46,2.477,1.758],[1.9,2.376,2.036],[3.4,2.183,2.455],
    [4.89,1.852,2.745],[6,1.445,2.985],[7.14,.871,3.166],
    [7.84,.414,3.262],[8.305,.074,3.312]
  ].map(([z,w,h])=>new THREE.Vector3(z,w,h)));
  const stations=spline.getPoints(78);
  function station(s:number,i:number,y:number,margin=0):Point {
    const {x:z,y:w,z:h}=stations[i];
    const depth=clamp((h-y)/h);
    const fall=depth**1.85, tuck=Math.max(0,-y);
    const x=w*(1-(.112+.063*Math.sin((z+8)*.235))*fall-.232*tuck*tuck);
    return [s*(x+margin), y,z-(z>0?.222:.304)*z/8.305*(fall+.69*tuck)];
  }
  const row=(s:number,height:(h:number)=>number,d=0):Point[]=>stations.map(({z:h},i)=>station(s,i,height(h),d));
  for (const s of sides) {
    const rows=steps(16).map(t=>row(s,h=>.148+(h-.148)*t));
    const bow=rows.map(r=>r.slice(-5)), stem=rows.map(r=>r.slice(-2));
    skin(hull,rows.map(r=>r.slice(0,-4)),false,(i)=>.76+.24*Math.min(i/3,1));
    skin(wood,bow.map(r=>r.slice(0,-1)));
    skin(white,stem);
    skin(0x883a2d,[-.68,-.39,-.17,.034].map(h=>row(s,()=>h)));
    skin(blue,[row(s,()=>.034),rows[0]]);
    function band(color:number,level:(h:number)=>number,thick:number,out:number,end=78){
      const lip=(dy:number,w:number)=>row(s,h=>level(h)+dy,w).slice(0,end+1);
      const a=lip(0,out), b=lip(thick,out);
      skin(color,[lip(-.012,-.011),a],false,()=>.47);
      skin(color,[a,b]);
      skin(color,[b,lip(thick+.015,-.014)],false,()=>1.12);
      face(color,a[end],b[end],lip(thick,-.014)[end],lip(0,-.014)[end]);
    }
    band(rail,h=>h-.615,.088,.039);
    band(0x432616,h=>.667+.766*(h-1.47),.169,.088,56);
    band(wood,h=>h-.068,.063,.023);
    const rim=row(s,h=>h), inside=row(s,h=>h,-.125).slice(0,-1);
    const floor=stations.map((_,i)=>station(s,i,1.009,-.162)).slice(0,69);
    skin(wood,[rim.slice(0,-1),inside]);
    skin(deckPaint,[inside.slice(0,69),floor],false,i=>i?.54:.93);
    skin(deckPaint,[inside.slice(68),stations.map(({z:h},i)=>station(s,i,h-.468,-.145)).slice(68,-1)]);
    for(let j=6;j<34;j+=3) {
      const [x,y,z]=rim[j];
      box(0x91a5aa,x-s*.154,(1+y)*.5,z,.078,y-1,.075);
    }
    for(const i of [9,15,20,25,30,35]){
      const {z:h}=stations[i];
      const [x,y,z]=station(s,i,h-.309,.015);
      box(black,x,y,z,.028,.078,.231);
      box(alloy,x+s*.014,y-.046,z,.034,.019,.245);
    }
    for (const i of [12,29,44,53]) {
      const p=station(s,i,stations[i].z-.36,.043);
      tube(steel,[p[0]-s*.043,p[1],p[2]],p,.104,.104,12);
      tube(black,p,[p[0]+s*.014,p[1],p[2]],.067,.067,10);
    }
  }
  for(const i of [0,78]) {
    const sec=(s:number)=>[-.68,-.39,-.17,.034,.148,...steps(16).slice(1).map(t=>.148+(stations[i].z-.148)*t)].map(y=>station(s,i,y));
    const a=sec(-1),b=sec(1);
    for(let j=0;j<a.length-1;j++)face(j<3?0x883a2d:j===3?blue:hull,a[j],b[j],b[j+1],a[j+1]);
  }
  skin(0x883a2d,sides.map(s=>row(s,()=>-.68)));
  skin(deckPaint,sides.map(s=>stations.map((_,i)=>station(s,i,1.009,-.162)).slice(0,69)));
  skin(deckPaint,sides.map(s=>stations.map(({z:h},i)=>station(s,i,h-.466,-.145)).slice(65,-1)));
  box(wood,0,1.59,-8.26,3.69,.075,.12);
  box(wood,0,.795,-8.238,3.55,.156,.17);
  box(black,0,3.154,8.134,.424,.336,.359);
  for(const s of sides){
    box(black,s*.199,3.3,8.079,.064,.237,.443);
    tube(steel,[s*.185,3.407,8.109],[s*.185,3.407,7.76],.057);
    tube(steel,[s*.411,2.734,6.965],[s*.411,3.025,6.965],.083);
    tube(rail,[s*.411,2.987,6.82],[s*.411,2.987,7.126],.036);
  }
  tube(steel,[-.25,3.339,8.15],[.25,3.339,8.15],.083);
  tube(black,[0,2.574,7.15],[0,2.909,7.15],.197);
  tube(alloy,[0,2.901,7.15],[0,3.12,7.15],.121,.156,14);
  tube(steel,[0,3.12,7.15],[0,3.157,7.15],.185,.185,14);
  path(steel,[[0,3.01,7.18],[0,3.114,7.6],[0,3.325,8.11]],.035);

  // Round-front house with recessed timber lights. Make the cabin below the
  // windows a separate solid so the glazing never overlaps the fascia.
  const arc=(t:number,y:number,d=0):Point=>[(1.555+d)*Math.sin(t),y,4.066+(1.58+d)*Math.cos(t)];
  const front=(y:number,d=0)=>steps(40).map(t=>arc((t-.5)*pi,y,d));
  const house=(y:number,d=0):Point[]=>[[-1.555-d,y,-2.6-d],...front(y,d),[1.555+d,y,-2.6-d]];
  function moulding(c:number,y:number,h:number,a:number,b=a) {
    const low=house(y,a), high=house(y+h,b);
    skin(c,[low,high],true);
    face(c,...low.reverse());
    face(c,...high);
  }
  moulding(white,1.01,1.702,.008,0);
  moulding(white,2.712,.078,-.086,-.086);
  moulding(black,3.853,.074,.096,.171);
  moulding(blue,3.927,.142,.195,.211);
  moulding(white,4.069,.702,.194,.181);
  moulding(rail,4.771,.055,.192,.192);
  moulding(roof,4.826,.025,.157,.12);
  // Glazing is its own plane within a deep reveal, with a reflective gasket.
  function light(p:(u:number,v:number,d:number)=>Point, w:number,h:number) {
    const frame=(inset:number,d:number):Point[]=>{
      const u=w/2-inset,v=h/2-inset;
      return [p(-u,-v,d),p(u,-v,d),p(u,v,d),p(-u,v,d)];
    };
    const edge=frame(.049,.061), gasket=frame(.073,.023);
    strip(rail,frame(0,-.084),frame(0,.049),true);
    strip(wood,frame(0,.049),edge,true);
    strip(rail,edge,gasket,true);
    strip(black,gasket,frame(.086,.011),true);
    face(glass,...frame(.086,.011));
    tube(0xb67e51,p(-w*.47,-h/2+.027,.059),p(w*.47,-h/2+.027,.059),.012);
  }
  for(let i=0;i<7;i++){
    const a=(i/7-.5)*pi, b=((i+1)/7-.5)*pi;
    const start=arc(a,3.321), end=arc(b,3.321);
    const w=Math.hypot(start[0]-end[0],start[2]-end[2]), mid=(a+b)/2;
    light((u,v,d)=>[(start[0]+end[0])/2+Math.cos(mid)*u+Math.sin(mid)*d,3.321+v,
      (start[2]+end[2])/2-Math.sin(mid)*u+Math.cos(mid)*d],w,1.071);
    tube(white,arc(a,2.724,.056),arc(a,3.881,.056),.049);
  }
  tube(white,arc(pi/2,2.724,.056),arc(pi/2,3.881,.056),.049);
  for(const i of [-1,0,1]){
    const a=i*pi/7;
    tube(black,arc(a+.123,3.817,.075),arc(a-.105,3.027,.092),.013);
    tube(black,arc(a-.128,2.993,.104),arc(a-.019,3.482,.092),.015);
  }
  for(const s of sides){
    const panel=(z:number,y:number,w:number,h:number)=>light((u,v,d)=>[s*(1.555+d+(z===1.307?.089:z<0?.031:0)),y+v,z+u],w,h);
    for(const [z,w] of [[-1.993,.963],[-1.051,.91]]) panel(z,3.093,w,1.267);
    for(const z of [2.938,3.69]) panel(z,3.321,.752,1.071);
    box(white,s*1.515,3.31,1.01,.08,1.142,3.11);
    box(white,s*1.515,3.31,-2.554,.08,1.142,.093);
    box(white,s*1.516,3.31,-.593,.08,1.142,.102);
    box(wood,s*1.61,2.45,-1.542,.067,.058,1.959);
    box(white,s*1.511,2.77,1.005,.081,.242,3.077);
    box(0xc4d1cd,s*1.583,2.668,1.321,.047,2.249,1.037);
    box(white,s*1.609,2.649,1.314,.026,2.163,.951);
    panel(1.307,3.31,.786,.923);
    for(const y of [2.13,3.53])box(alloy,s*1.659,y,1.798,.038,.184,.069);
    tube(alloy,[s*1.685,2.663,.921],[s*1.685,2.428,.921],.023);
    for(const y of [2.663,2.428])tube(steel,[s*1.613,y,.921],[s*1.692,y,.921],.027);
    for(const y of [1.954,3.771])box(rail,s*1.621,y,.695,.072,.086,1.076);
    box(wood,s*1.6,2.797,.661,.056,1.773,.064);
    box(black,s*1.786,4.47,3.312,.202,.202,.764);
    box(s<0?0x168b59:red,s*1.865,4.47,3.662,.121,.141,.157);
    const ring=(i:number,r=.37):Point=>[s*1.692,2.982+r*Math.cos(i*tau/32),.009+r*Math.sin(i*tau/32)];
    for(let i=0;i<32;i++){
      tube(i%8<2?white:orange,ring(i),ring(i+1),.078,.078,8);
      tube(rope,ring(i,.475),ring(i+1,.475),.012,.012,4);
      if(i%8===0)tube(rope,ring(i,.37),ring(i,.48),.024);
    }
    tube(alloy,[s*1.456,3.01,-2.755],[s*1.456,3.79,-2.755],.031);
  }
  box(white,0,3.317,-2.562,3.1,1.078,.086);
  for(let i=0;i<11;i++){
    const point=(j:number,y:number,d:number)=>arc((j/11-.5)*pi,y,d);
    face(sky,point(i,4.825,.163),point(i,5.221,.31),point(i+1,5.221,.31),point(i+1,4.825,.163));
    tube(black,point(i,5.221,.31),point(i+1,5.221,.31),.021);
    tube(black,point(i,4.825,.163),point(i,5.221,.31),.023);
  }
  tube(black,arc(pi/2,4.825,.163),arc(pi/2,5.221,.31),.023);
  // Inverted red tender, raft canister, radar and forward aerials.
  // The upturned skiff has a tucked stern, sweeping quarters and a keel strip.
  function skiff(t:number,k:number):Point{
    const taper=1-.82*t**3;
    return [-.814+.642*taper*Math.cos(k),4.948+.511*Math.sin(k)+.126*t**3,-2.21+3.736*t];
  }
  skin(red,steps(14).map(t=>steps(12).map(v=>skiff(t,pi*v))));
  for (const t of [0,1])face(red,...steps(12).map(v=>skiff(t,pi*v)));
  for(const k of [0,pi])path(rail,steps(9).map(t=>skiff(t,k)),.036);
  path(0x912c20,steps(8).map(t=>skiff(t,pi/2)),.031);
  for(const t of [.19,.65]){
    box(wood,-.814,4.923,skiff(t,0)[2],1.49,.136,.111);
    path(rope,steps(12).map(v=>skiff(t,v*pi)),.026);
  }
  tube(white,[.818,5.237,-1.99],[.818,5.237,-.22],.355,.355,10);
  for(const z of [-1.67,-.55]) tube(steel,[.818,5.237,z],[.818,5.237,z+.08],.367,.367,10);
  tube(steel,[-.64,4.88,3.33],[-.64,5.91,3.33],.063);
  tube(blue,[-.64,5.836,3.33],[-.64,5.961,3.33],.31,.405,10);
  tube(white,[-.64,5.961,3.33],[-.64,6.134,3.33],.419,.393,10);
  for(const s of sides) tube(black,[s*1.21,4.82,2.1],[s*1.21,6.64+s*.37,2.1],.03,.012);

  // Open work deck, hatch covers and paired trolling gurdies.
  box(steel,0,2.452,-2.63,1.24,2.88,.1);
  box(black,0,2.278,-2.708,1.002,2.532,.08);
  box(0x4d686f,0,2.323,-2.756,.869,2.37,.044);
  box(glass,0,2.968,-2.794,.68,.77,.038);
  box(white,0,3.858,-3.15,3.53,.105,1.13);
  for(const z of [-4.69,-6.6]){
    box(steel,0,1.245,z,2.45,.485,1.795);
    box(white,0,1.505,z,2.51,.11,1.837);
    for(const x of [-.575,.575]) {
      box(0xc4d3cf,x,1.58,z,1.09,.052,1.56);
      box(black,x,1.616,z,.249,.029,.056);
    }
  }
  for(const s of sides) {
    box(steel,s*1.91,1.404,-6.55,.54,.798,2.4);
    tube(0x345154,[s*1.91,1.969,-7.53],[s*1.91,1.969,-5.44],.238,.238,8);
    for(let i=0;i<=4;i++) {
      const z=-7.55+.526*i;
      tube(alloy,[s*1.91,1.969,z],[s*1.91,1.969,z+.064],.311,.311,8);
    }
    tube(steel,[s*1.93,1.59,-7.91],[s*1.97,2.893,-7.71],.045);
    tube(steel,[s*1.97,2.893,-7.71],[s*1.38,2.95,-7.94],.044);
    tube(black,[s*1.38,2.95,-7.94],[s*1.38,2.786,-7.94],.077);
    wire([s*1.38,2.81,-7.94],[s*1.91,2.01,-7.36]);
  }
  // Mast, work lights, short loading boom and raised trolling poles.
  tube(steel,[0,1,-3.344],[0,10.891,-3.344],.155,.084,8);
  tube(black,[0,10.85,-3.344],[0,13.716,-3.344],.038,.014);
  box(steel,0,6.16,-3.344,3.37,.093,.139);
  box(steel,0,10.36,-3.344,3.96,.074,.096);
  box(black,0,10.322,-3.344,1.08,.16,.77);
  tube(rail,[0,4.831,-3.344],[.42,5.19,2.99],.117,.089);
  tube(alloy,[0,4.49,-3.344],[0,4.33,-6.47],.106,.077);
  wire([0,4.33,-6.47],[0,8.33,-3.344]);
  for(const s of sides){
    box(black,s*.34,8.169,-3.344,.52,.293,.307);
    box(white,s*.34,8.169,-3.51,.413,.202,.038);
    box(black,s*1.02,6.01,-3.344,.353,.23,.23);
    const foot:Point=[s*2.397,1.49,-3.95], tip:Point=[s*1.72,14.407,-4.274];
    const along=(t:number):Point=>[s*(2.397-.677*t),1.49+12.917*t,-3.95-.324*t];
    tube(wood,foot,along(.354),.103,.082);
    tube(alloy,along(.354),tip,.082,.044);
    for(const f of [.05,.35,.72,.89,.99]) tube(black,along(f),along(f+.009),.086);
    wire([s*1.32,10.36,-3.34],tip);
    wire([s*2.398,1.58,-3.68],[s*.27,10.33,-3.344]);
    wire([s*1.51,4.86,3.134],[0,10.86,-3.344]);
    wire([s*1.89,1.6,-7.61],along(.875));
    wire([s*1.75,1.6,-7.88],along(.705));
    wire([s*1.9,2.12,-5.69],tip);
    wire([s*1.77,1.62,-7.83],[s*.32,10.3,-3.344]);
  }
  // Rails, blocks, raised fishing gear, deck drainage and working hardware.
  for(const s of sides){
    const x=1.91*s;
    for(const z of [-7.47,-6.98,-6.46,-5.94]){
      for(let i=0;i<6;i++){
        const f=z+.058*i;
        tube(i%3===0?0x61716b:0x4b5e57,[x,1.969,f],[x,1.969,f+.043],.253,.249,12);
      }
    }
    for(const z of [-7.62,-5.35]){
      tube(alloy,[x,1.969,z],[x,1.969,z+.12],.124,.124,10);
      box(steel,x,1.816,z,.137,.366,.105);
    }
    for(const z of [-7.46,-6.46,-5.54]){
      tube(steel,[x-.17,1.783,z],[x-.17,2.392,z],.024);
      tube(black,[x-.17,2.39,z],[x-.17,2.48,z],.043);
    }
    for (let i=0;i<4;i++){
      const z=-7.118+.83*i;
      box(0x526564,s*1.21,1.45,z,.133,.196,.12);
      box(alloy,s*1.27,1.465,z,.057,.068,.071);
    }
    tube(steel,[s*1.508,1.586,-3.576],[s*1.508,3.839,-3.576],.039);
    tube(steel,[s*1.508,3.364,-3.576],[s*1.508,3.865,-3.035],.033);
    tube(steel,[s*1.446,3.401,-2.75],[s*1.446,3.881,-2.75],.027);
    box(black,s*1.295,3.783,-3.479,.306,.058,.169);
    box(white,s*1.295,3.744,-3.481,.24,.032,.114);
    // Pole hinges and triangular braces.
    tube(steel,[s*2.362,1.33,-3.95],[s*2.362,1.928,-3.95],.162,.143,12);
    tube(black,[s*2.175,1.731,-3.95],[s*2.558,1.731,-3.95],.086);
    tube(steel,[s*2.384,1.578,-4.584],[s*2.362,1.906,-3.95],.043);
    for(const z of [-2.296,.275,2.848]){
      const y=1.543+.087*Math.max(0,z+1.058)**1.6;
      tube(steel,[s*1.53,y+.184,z],[s*1.75,y+.184,z],.061);
      tube(steel,[s*1.716,y+.154,z],[s*1.716,y+.285,z],.044);
    }
    for(const z of [-2.37,-.25,1.78,3.4]){
      tube(alloy,[s*1.55,4.828,z],[s*1.55,5.011,z],.019);
    }
    tube(alloy,[s*1.55,5.011,-2.37],[s*1.55,5.011,3.4],.024);
    tube(steel,[s*.167,4.158,-3.493],[s*.167,10.37,-3.493],.024);
    for (const z of [-1.9,1.621]){
      const ix=z<0?37:45;
      const [u,y,v]=station(s,ix,stations[ix].z,0);
      tube(steel,[u,y+.005,v-.15],[u,y+.005,v+.15],.048);
    }
  }
  for(let j=0;j<18;j++){
    const y=4.537+.312*j;
    tube(steel,[-.167,y,-3.49],[.167,y,-3.49],.014,.014,4);
  }
  for (const y of [4.13,4.57,6.13,8.15,10.26]){
    tube(black,[0,y,-3.344],[0,y+.087,-3.344],.163,.163,10);
  }
  tube(steel,[0,6.16,-3.34],[-1.53,5.022,-2.382],.038);
  tube(steel,[0,6.16,-3.34],[1.53,5.022,-2.382],.038);
  tube(alloy,[0,10.334,-3.344],[0,10.673,-3.344],.137);
  tube(white,[0,10.673,-3.344],[0,10.827,-3.344],.101);
  for(const z of [-6.47,-5.487]){
    tube(steel,[0,4.34,z],[0,4.065,z],.064);
    tube(black,[-.064,4.021,z],[.064,4.021,z],.11,.11,8);
    wire([0,4.001,z],[0,3.412,z]);
  }
  // A vent and a low glazed hatch on the fore part of the pilothouse roof.
  box(steel,0,4.889,2.033,1.044,.093,.734);
  box(white,0,4.96,2.033,1.078,.078,.777);
  box(glass,0,5.012,2.033,.904,.035,.623);
  for(const s of sides){
    tube(white,[s*.91,4.853,1.189],[s*.91,5.135,1.189],.14,.14,12);
    tube(alloy,[s*.91,5.135,1.189],[s*.91,5.245,1.189],.219,.164,12);
    tube(black,[s*1.21,4.85,2.1],[s*1.21,5.082,2.1],.073);
  }
  // Three fenders on the side next to the float at Grace Point.
  for(const i of [24,38,52]){
    const [x,y,a]=station(-1,i,stations[i].z,0);
    const fx=x-.143;
    path(rope,[[x+.182,y-.22,a],[x+.045,y+.061,a],[fx,1.277,a+.02]],.019);
    tube(rubber,[fx,1.244,a],[fx,1.315,a],.057);
    tube(blue,[fx,1.107,a],[fx,1.269,a],.165,.066,10);
    tube(0xd8ded6,[fx,.436,a],[fx,1.107,a],.165,.165,10);
    tube(blue,[fx,.436,a],[fx,.318,a],.166,.087,10);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('finish', new THREE.Float32BufferAttribute(finishes,1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.82,
  });
  // The harbour shadow map covers about a kilometre. Rasterize this boat's
  // sunlight depth once, in local metres, for centimetre-scale self-shadow.
  // Daylight direction transformed by the .135 rad Grace Point berth heading.
  const sun=new THREE.Vector3(-.892,.84,.474).normalize();
  const axisX=new THREE.Vector3().crossVectors(sun,new THREE.Vector3(0,1,0)).normalize();
  const axisY=new THREE.Vector3().crossVectors(axisX,sun).normalize();
  const projection=new THREE.Matrix3().set(...axisX.toArray(),...axisY.toArray(),...sun.toArray());
  const resolution=768;
  const scale=resolution/20;
  const depth=new Uint8Array(resolution*resolution*4);
  const projected:THREE.Vector3[]=[];
  for(let i=0;i<positions.length;i+=3) {
    const v=new THREE.Vector3().fromArray(positions,i).applyMatrix3(projection);
    projected.push(v.set((v.x+10)*scale-.5,(v.y+6)*scale-.5,(v.z+10)*2048));
  }
  for(let i=0;i<indices.length;i+=3){
    const a=projected[indices[i]], b=projected[indices[i+1]], c=projected[indices[i+2]];
    const dx=b.x-a.x, dy=b.y-a.y, ex=c.x-a.x, ey=c.y-a.y, det=dx*ey-dy*ex;
    if(Math.abs(det)<.001)continue;
    const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(resolution-1,Math.max(a.x,b.x,c.x));
    const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),y1=Math.min(resolution-1,Math.max(a.y,b.y,c.y));
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const u=((x-a.x)*ey-(y-a.y)*ex)/det, v=((y-a.y)*dx-(x-a.x)*dy)/det;
      if(u<0 || v<0 || u+v>1)continue;
      const z=Math.round(a.z+u*(b.z-a.z)+v*(c.z-a.z));
      const j=4*(y*resolution+x);
      if(z>depth[j]*256+depth[j+1]){
        depth[j]=z>>8;
        depth[j+1]=z&255;
      }
    }
  }
  const shadeMap=new THREE.DataTexture(depth,resolution,resolution);
  shadeMap.needsUpdate=true;
  material.addEventListener('dispose',()=>shadeMap.dispose());
  // Procedural weathering in boat space. Keep the standard light, fog,
  // colour-management and shadow passes, including the map's dusk/night presets.
  gpuFinishes.set(material, { type: 'trawler', shadeMap, projection });
  material.onBeforeCompile = shader => {
    shader.uniforms.ppDepth={value:shadeMap};
    shader.uniforms.ppSun={value:projection};
    const varying = 'varying vec3 pp; varying float surfaceKind;\n';
    shader.vertexShader = varying+'attribute float finish;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npp=position; surfaceKind=finish;');
    shader.fragmentShader = varying + `
      uniform sampler2D ppDepth;
      uniform mat3 ppSun;
      float sunVisibility(vec3 p) {
        vec3 v=ppSun*p;
        vec2 pos=(v.xy+vec2(10.,6.))*.05;
        vec3 slope=cross(dFdx(v),dFdy(v));
        float nz=max(.000001,abs(slope.z));
        vec2 grad=clamp(-slope.xy*sign(slope.z)/nz,vec2(-4.),vec2(4.));
        vec2 samplePos=pos*768.-.5;
        float total=0.,shadow=0.;
        for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){
          vec2 delta=vec2(float(x),float(y))-fract(samplePos);
          float weight=max(0.,1.75-length(delta));
          vec2 st=(samplePos+delta+.5)/768.;
          float z=dot(texture2D(ppDepth,st).rg,vec2(65280.,255.))/2048.-10.;
          float gap=z-(v.z+dot(delta,grad)*(20./768.));
          shadow+=weight*smoothstep(.013,.043,gap);
          total+=weight;
        }
        return 1.-.84*shadow/total;
      }
      float deckHash(vec2 a) {
        vec3 b=fract(a.xyx*vec3(.1031,.11369,.13787));
        b+=dot(b,b.yzx+19.19);
        return fract((b.x+b.y)*b.z);
      }
      float mottling(vec2 p) {
        vec2 a=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(deckHash(a),deckHash(a+vec2(1.,0.)),f.x),
                   mix(deckHash(a+vec2(0.,1.)),deckHash(a+1.),f.x),f.y);
      }
      float contact(vec2 p, vec2 halfSize, float w) {
        return 1.-smoothstep(0.,w,length(max(abs(p)-halfSize,0.)));
      }
      float caulk(float phase) {
        float f=fwidth(phase);
        return (1.-smoothstep(.006,.028+.46*f,abs(fract(phase)-.5)))*(1.-smoothstep(.21,.77,f));
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=pp;
      vec2 uv=vec2(p.z+.48*p.x,p.y+.08*p.x);
      float salt=mottling(uv*vec2(11.,2.4))*.56+mottling(uv*vec2(39.,3.7))*.44;
      float scuff=mottling(uv*vec2(41.,36.));
      float seam=caulk((p.y-.010*pow(max(0.,p.z+2.4),2.)-.0029*p.z*p.z)*7.67);
      float grain=mottling(uv*vec2(3.2,143.)+1.6*salt);
      float rough=.59;
      float occlusion=1.;
      int k=int(surfaceKind+.5);
      if(k==1) {
        float foot=smoothstep(.09,.82,p.y-.26*salt);
        float wale=.673+.0091*pow(max(0.,p.z+3.5),2.);
        occlusion*=1.-.34*exp(-abs(p.y-wale)*15.)*(1.-smoothstep(3.5,4.6,p.z));
        diffuseColor.rgb*=mix(vec3(.52,.61,.57),vec3(1.),foot)
          *(1.09-.17*salt-.13*seam+.05*(grain-.5));
        diffuseColor.rgb*=1.-vec3(.03,.115,.148)*smoothstep(.68,.89,salt);
        rough=.44+.23*scuff;
      } else if(k==2) {
        float timber=mottling(vec2(p.y*3.,(p.z+p.x)*84.+salt));
        diffuseColor.rgb*=(.56+.47*grain+.41*timber+.21*salt);
        diffuseColor.rgb+=vec3(.093,.068,.034)*smoothstep(.71,.95,scuff);
        rough=.31+.24*grain;
      } else if(k==3) {
        diffuseColor.rgb*=.8+.32*scuff+.08*grain;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.9,.52,.29),smoothstep(.72,.88,salt)*.53);
        rough=.225+.22*salt;
      } else if(k==5) {
        occlusion*=1.-.52*contact(p.xz-vec2(-.81,-.5),vec2(.55,1.72),.33);
        occlusion*=1.-.48*contact(p.xz-vec2(.818,-1.1),vec2(.24,.78),.24);
        occlusion*=1.-.33*contact(p.xz-vec2(-.64,3.33),vec2(.10),.29);
        occlusion*=1.-.22*smoothstep(1.38,1.68,length(vec2(p.x,max(0.,p.z-4.066))));
        diffuseColor.rgb*=1.02-.06*caulk(p.x*5.8)-.12*salt;
      } else if(k==6) {
        occlusion*=.54+.33*smoothstep(0.,.34,abs(p.z+2.68));
        diffuseColor.rgb*=1.-.16*caulk(6.5*p.x)-.14*scuff;
      } else {
        diffuseColor.rgb*=1.045-.115*salt;
      }
      if((k==0 || k==4) && p.y<3.925 && p.y>1.1 && abs(p.x)<1.8 && p.z> -2.79 && p.z<5.9) {
        occlusion*=1.-.48*smoothstep(3.39,3.931,p.y);
        occlusion*=.64+.36*smoothstep(1.23,2.04,p.y);
        occlusion*=1.-.39*exp(-6.*abs(length(p.zy-vec2(.009,2.96))-.377))*step(1.49,abs(p.x))*step(abs(p.x),1.64);
      }
      if(p.z< -2.6 && p.y<1.7 && k!=1)occlusion*=.65+.35*smoothstep(1.08,1.57,p.y);
      if(k==0 && p.y>4.06 && p.y<4.77)occlusion*=1.-.14*smoothstep(4.47,4.77,p.y);
      diffuseColor.rgb*=occlusion;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=k==4 || k==7 ? .135 : rough;
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=k==3 ? .27 : 0.;
    `).replace('#include <opaque_fragment>',`
      // Reflect the bright sky, darker treeline and blue-green water.
      vec3 eyeDir=normalize(vViewPosition);
      vec3 rayDir=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
      float daylight=clamp(irradiance.b*.94,.03,1.);
      float direct=sunVisibility(p);
      outgoingLight-=smoothstep(.25,.90,daylight)*(1.-direct)*(reflectedLight.directDiffuse+reflectedLight.directSpecular);
      float profile=.019+.042*sin(13.*rayDir.x+rayDir.z*4.)+.074*mottling(rayDir.xz*33.);
      float bank=rayDir.y+.44+.26*(p.y-3.28)+.019*mottling(uv*24.);
      float skyAmount=smoothstep(profile-.038,profile+.021,bank);
      float glare=pow(1.-abs(dot(eyeDir,normal)),3.);
      vec3 mirrored=mix(mix(vec3(.019,.095,.112),vec3(.021,.047,.046),smoothstep(-.07,0.,rayDir.y)),
                        vec3(.32,.59,.74)-.21*max(0.,rayDir.y),skyAmount);
      if(k==4||k==7) {
        float fade=k==7?.94:.27+.68*glare;
        float tint=k==7?1.:.29+.56*smoothstep(2.61,3.90,p.y);
        outgoingLight=outgoingLight*.34+daylight*tint*fade*mirrored;
        if(k==4) {
          float sill=smoothstep(2.86,3.09,p.y)*(1.-smoothstep(3.58,3.83,p.y));
          outgoingLight*=.72+.28*sill;
          outgoingLight+=daylight*(vec3(.027,.016,.009)*salt+vec3(.047,.075,.097)*mottling(rayDir.xz*9.)*sill);
        }
      } else if(k==3 || k==2){
        outgoingLight+=mirrored*daylight*(k==3?.19:.034)*(.41+glare);
      } else if(k==1) {
        outgoingLight+=vec3(.012,.04,.042)*daylight*exp(-1.7*p.y);
      }
      #include <opaque_fragment>
    `);
  };

  const group = new THREE.Group();
  group.name='Fishing boat';
  const boat=new THREE.Mesh(geometry,material);
  boat.name='Fishing boat';
  boat.castShadow = boat.receiveShadow = true;
  group.add(boat);
  return group;
}
