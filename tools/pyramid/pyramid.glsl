#version 300 es
// The pyramid, path traced. `mode` is what to draw:
// 0 the stone, 1 the light on the ground around it, 2 the light on open ground.
#define HGT 1.6             // height
#define YAWV .60            // turn
#define NC 44.              // courses of stone
#define CAPV .80            // where the smooth casing begins
#define DR .062             // sand blown against the foot
#define ALB .575,.44,.29    // colour of the blocks
#define VAR .34             // how much it varies
#define CASE .68,.55,.385   // colour of the casing
#define SKY .80,.70,.56
#define SUNV -.80,.47,.25   // direction of the sun
#define SUNI 2.6            // its strength
#define SOFT .09            // its size, which softens the shadows
#define ELEV .12            // camera: height, target, distance, zoom
#define TX .17
#define TY .66
#define DIST 9.
#define FOC 4.0
precision highp float; precision highp int; out vec4 o;
uniform vec2 res; uniform float seed; uniform sampler2D prev; uniform float mode;
uint S_; float rnd(){S_=S_*747796405u+2891336453u;uint w=((S_>>((S_>>28u)+4u))^S_)*277803737u;w=(w>>22u)^w;return float(w)/4294967295.;}
const float B=1.0,H=HGT; const float YAW=YAWV;
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
const float CH=H*.985/NC;
float h3(vec3 p){p=fract(p*vec3(.1031,.1130,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
float drift(vec2 q){vec2 a=abs(q);float e=max(a.x,a.y)-B;float w=vn(vec3(q*3.1,2.))*.7+vn(vec3(q*8.,5.))*.3;return (DR*w+.004)*smoothstep(.34,-.02,e)*(1.-smoothstep(.0,.02,-e-.12))-.0035;}
float blockId;
float mat_; // 0 a block, 1 the casing, 2 sand
float map(vec3 p){p.xz=R(YAW)*p.xz;vec2 a=abs(p.xz);float m=max(a.x,a.y);mat_=0.;
  vec2 n=normalize(vec2(H,B));float d0=dot(vec2(m-B,p.y),n);
  float gr=p.y-drift(p.xz);
  if(d0>.09&&p.y>.09)return min(d0-.055,gr);
  bool fx=a.x>a.y;float face=fx?(p.x>0.?0.:1.):(p.z>0.?2.:3.);float u=fx?p.z:p.x;
  float d=1e3;
  if(d0<.09){
    float rec=CH*(1.5*smoothstep(.42,.85,vn(p*vec3(2.7,4.2,2.7)+7.))+.8*smoothstep(.55,.9,vn(p*9.+3.)));
    float edge=min(a.x,a.y)-m; rec+=CH*1.1*smoothstep(-.05,.0,edge)*vn(p*vec3(6.,16.,6.)+11.); // worn corners
    float c=floor(p.y/CH);
    for(float k=c-1.;k<c+1.5;k++){if(k<-.5||k>NC-1.)continue;
      float bw=CH*(1.7+1.5*h1(k*5.3+face));float x=u/bw+h1(k*1.7+face*9.1);float j=floor(x),fu=x-j;float e=min(fu,1.-fu)*bw;
      float id=h1(k*13.1+j*7.7+face*3.3),id2=h1(k*3.7+j*17.3+face);
      float gone=step(.972,id2)*CH*.9; // a few blocks are missing
      float s=B*(1.-(k+.5)*CH/H)-rec+(id-.5)*CH*.34+(h1(k*9.7+face)-.5)*CH*.5-gone-CH*.26*smoothstep(CH*.10,.0,e)-CH*.32*smoothstep(CH*.28,.0,p.y-k*CH+(vn(p*30.)-.5)*CH*.3);
      vec2 q=vec2(m-s,p.y-(k+1.)*CH+id2*CH*.14)+CH*.15;float bd=min(max(q.x,q.y),0.)+length(max(q,0.))-CH*.15;if(bd<d){d=bd;blockId=id;}}
    if(d<.03)d+=(vn(p*vec3(48.,70.,48.))-.5)*CH*.36+(vn(p*150.)-.5)*CH*.18;
    // what is left of the smooth outer casing, near the top
    float yb=H*CAPV+(vn(vec3(u*4.,face*7.,1.))-.5)*.16+(vn(vec3(u*17.,face*5.,4.))-.5)*.06;
    float cs=max(d0-.006,(yb-p.y)*.8);
    if(cs<.03){float v=u/(CH*2.6)+h1(floor(p.y/(CH*1.15)))*3.;float jy=abs(fract(p.y/(CH*1.15))-.5),ju=abs(fract(v)-.5);cs+=.0030*max(smoothstep(.45,.5,jy),smoothstep(.47,.5,ju))+(vn(p*26.)-.5)*.006+(vn(p*95.)-.5)*.0025+.013*smoothstep(.66,.8,vn(p*vec3(12.,15.,12.)+1.));}
    if(cs<d){d=cs;mat_=1.;blockId=h1(floor(p.y/(CH*1.15))*3.1+floor(u/(CH*2.6)));}
    d=max(d,p.y-H+.022+(vn(p*40.)-.5)*.02);
  }
  // fallen blocks, half buried
  if(p.y<.09){float g=.105;vec2 c=floor(p.xz/g),l=(fract(p.xz/g)-.5)*g;vec2 ctr=abs((c+.5)*g);float out_=max(ctr.x,ctr.y)-B;float hh=h1(c.x*12.7+c.y*3.1);
    float bx=1e3;if(out_>-.03&&out_<.30&&hh>.52+out_*1.1){float z=.010+.022*fract(hh*37.)*(1.-out_*2.2);vec3 q=vec3(l+vec2(fract(hh*91.)-.5,fract(hh*53.)-.5)*.03,p.y-z*.25).xzy;q.xz=R(hh*40.)*q.xz;q.xy=R((fract(hh*17.)-.5)*.9)*q.xy;q=abs(q)-z*vec3(1.25,.72,.9);bx=length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-z*.16+(vn(p*70.)-.5)*.006;}
    vec2 eb=.5*g-abs(l);float lim=max(min(eb.x,eb.y),.004)+.002;bx=min(bx,lim);if(bx<d){d=bx;mat_=0.;blockId=hh;}}
  if(gr<d){d=gr;mat_=2.;}
  return d;}
vec3 nrm(vec3 p){vec2 e=vec2(.0010,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
const vec3 SUN=normalize(vec3(SUNV));
vec3 bgc=vec3(BGL);
vec3 env(vec3 d){vec3 c=mix(bgc,vec3(SKY),.72)*mix(.62,1.0,smoothstep(-.2,.9,d.y));
  // studio: a large soft panel on the left, a thin strip on the right, darker behind the camera
  c+=vec3(1.,.93,.80)*2.4*smoothstep(.55,.80,dot(d,normalize(vec3(-.75,.62,.25))));
  c+=vec3(1.,.86,.62)*1.5*smoothstep(.90,.97,dot(d,normalize(vec3(.92,.25,.25))));
  c*=mix(1.,.45,smoothstep(.3,1.,d.z)*smoothstep(.5,.0,d.y));return c;}
bool hitB(vec3 ro,vec3 rd,out float t0,out float t1){vec3 lo=vec3(-1.9,-.004,-1.9),hi=vec3(1.9,H+.02,1.9);vec3 a=(lo-ro)/rd,b=(hi-ro)/rd;vec3 mi=min(a,b),ma=max(a,b);t0=max(max(mi.x,mi.y),max(mi.z,0.));t1=min(ma.x,min(ma.y,ma.z));return t1>t0;}
float march(vec3 ro,vec3 rd){float a,b;if(!hitB(ro,rd,a,b))return -1.;float t=a;for(int i=0;i<300;i++){float d=map(ro+rd*t);if(d<.0005)return t;t+=max(d*.62,.0004);if(t>b)break;}return -1.;}
vec3 cosd(vec3 n){float a=6.2831853*rnd(),z=2.*rnd()-1.;vec3 s=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);return normalize(n+s*.999);}
vec3 cone(vec3 d,float r){float a=6.2831853*rnd(),q=sqrt(rnd())*r;vec3 u=normalize(cross(d,vec3(0,1,.01))),v=cross(d,u);return normalize(d+(u*cos(a)+v*sin(a))*q);}
const vec3 SCOL=vec3(1.,.90,.72)*SUNI;
vec3 trace(vec3 ro,vec3 rd,bool ground,out float cov){vec3 L=vec3(0),T=vec3(1);cov=0.;
 for(int b=0;b<5;b++){float t=march(ro,rd);float tg=rd.y<0.?-ro.y/rd.y:-1.;bool py=t>0.&&(tg<0.||t<tg);
  if(b==0){bool sandHit=false;if(py){map(ro+rd*t);sandHit=mat_>1.5;}
   if(sandHit){if(!ground)return vec3(0);}else if(py){cov=1.;if(ground)return vec3(1);}else if(!ground||tg<0.)return vec3(ground?-1.:0.);}
  if(!py&&tg<0.){L+=T*env(rd);break;}
  vec3 p,n,alb;
  if(py){p=ro+rd*t;n=nrm(p);map(p);bool sandy=mat_>1.5,casing=mat_>.5&&mat_<1.5;float bi=blockId;float st=vn(p*vec3(5.,2.2,5.)),fi=vn(p*85.);
    alb=vec3(ALB)*(1.+VAR*(bi-.5))*(.80+.40*st)*(.86+.28*fi);alb=mix(alb,alb*vec3(1.08,.93,.76),smoothstep(.5,.9,vn(p*vec3(3.,7.,3.)+20.)));
    if(casing)alb=vec3(CASE)*(.84+.24*st)*(.92+.16*fi);
    if(sandy)alb=bgc*.92;}
  else{p=ro+rd*tg;n=vec3(0,1,0);alb=bgc*.92;}
  p+=n*.0015;
  T*=alb;vec3 s=cone(SUN,SOFT);float nl=dot(n,s);if(nl>0.&&march(p,s)<0.)L+=T*SCOL*nl;
  rd=cosd(n);ro=p;
  if(b>2){float q=max(T.r,max(T.g,T.b));if(rnd()>q)break;T/=q;}
 }return L;}
void main(){ivec2 px=ivec2(gl_FragCoord.xy);S_=uint(px.x)*1973u+uint(px.y)*9277u+uint(seed*26699.)*7919u|1u;rnd();rnd();
 vec4 acc=vec4(0);
 for(int k=0;k<SPP;k++){vec2 uv=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5-res*.5)/res.y;
  float el=ELEV;vec3 tgt=vec3(TX,TY,0);vec3 ro=tgt+vec3(0,sin(el),cos(el))*DIST;vec3 f=normalize(tgt-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec3 rd=normalize(f*FOC+r*uv.x+u*uv.y);
  float cov;vec3 L;
  if(mode<.5){L=trace(ro,rd,false,cov);acc+=vec4(min(L,vec3(12.))*cov,cov);}
  else if(mode<1.5){L=trace(ro,rd,true,cov);acc+=L.x<0.?vec4(0):vec4(min(L,vec3(12.)),1.);}
  else{vec3 p=vec3(0,0,0);vec3 L2=vec3(0);{vec3 s=cone(SUN,SOFT);L2+=SCOL*s.y;vec3 d=cosd(vec3(0,1,0));L2+=env(d);}acc+=vec4(L2*bgc*.92,1.);}
 }
 o=texelFetch(prev,px,0)+acc;}
