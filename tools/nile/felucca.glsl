#version 300 es
// A felucca under sail, path traced. bake.mjs adds its paint: HULL, BAND and ROBE.
#define SUNV -.62,.62,.52   // direction of the sun
#define SUNI 2.1            // its strength
#define ELEV .20            // camera: height, side, zoom
#define AZ -.16
#define FOC 4.75
precision highp float; precision highp int; out vec4 o;
uniform vec2 res; uniform float seed; uniform sampler2D prev;
uint S_; float rnd(){S_=S_*747796405u+2891336453u;uint w=((S_>>((S_>>28u)+4u))^S_)*277803737u;w=(w>>22u)^w;return float(w)/4294967295.;}
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h3(vec3 p){p=fract(p*vec3(.1031,.1130,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-r;}
float mat_; // 0 hull paint, 1 band and flag, 2 wood, 3 sail, 4 rope, 5 robe, 6 skin, 7 turban
const vec2 T=vec2(.78,.36),K=vec2(-.30,2.12),C=vec2(-.88,.46);
float cr(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
vec3 bary(vec2 p){float A=cr(K-T,C-T);return vec3(cr(K-p,C-p),cr(C-p,T-p),cr(T-p,K-p))/A;}
float belly(vec2 p){vec3 b=max(bary(p),0.);float s=b.x*b.y*b.z*27.;return .20*pow(s,.55)+.012*sin(p.x*9.+p.y*3.)*sqrt(s)+.010*sin(dot(p,vec2(17.,-9.)))*smoothstep(.35,.0,b.y);}
float top(float x){return .17+.17*smoothstep(.25,1.05,abs(x))*abs(x)+.17*pow(max(x,0.),3.);}   // the rail is highest at the bow
float bow(float y){return 1.14-.34*pow(1.-clamp((y+.10)/.65,0.,1.),1.6);}                      // which leans forward over the water
float beam(float x,float y){float b=x>0.?x/bow(y):x/1.36;return .30*pow(max(1.-pow(abs(b),2.4),0.),.75);}
float hull(vec3 p,float s){float t=top(p.x);float k=clamp((p.y+.16)/(t+.16),0.,1.);return abs(p.z)-(beam(p.x,p.y)*pow(k,.42)-s);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
// the yard bends under the pull of the sail
vec2 bent(vec2 p){vec2 e=normalize(K-T);float h=clamp(dot(p-T,e)/length(K-T),0.,1.),l=dot(p-T,vec2(e.y,-e.x));return p-vec2(e.y,-e.x)*.052*4.*h*(1.-h)*smoothstep(-.75,-.02,l);}
float map(vec3 p){float d=1e3;mat_=0.;
  if(p.y<.8){float t=top(p.x);float o=max(max(hull(p,0.),p.y-t),max(-p.y-.10,p.x-bow(p.y)));
    float inn=max(max(hull(p,.022),.055-p.y),max(-p.x-.972,p.x-.84));      // a board closes the stern and a small deck covers the bow
    d=max(max(o,-inn)*.5,-p.x-1.);
    float z=p.y-t;mat_=z>-.080&&z<-.034||z<-.090&&z>-.132+abs(fract(p.x*10.5)-.5)*.084?1.:0.;if(-hull(p,.018)>0.)mat_=2.;
    float g=max((length(vec2(hull(p,.004),p.y-t))-.0135)*.5,max(-p.x-1.005,p.x-bow(p.y)));if(g<d){d=g;mat_=2.;}
    float stem=max((length(vec2(p.x-bow(p.y)-.004,p.z))-.019)*.6,p.y-.67);if(stem<d){d=stem;mat_=2.;}
    for(int i=0;i<3;i++){float x=-.42+.42*float(i);vec3 q=abs(p-vec3(x,.14,0.))-vec3(.045,.010,beam(x,.14)*.9);float b=(length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.));if(b<d){d=b;mat_=2.;}}
    float blade=.022+.045*smoothstep(.27,.02,p.y);float rud=(length(max(abs(p-vec3(-1.012-blade,.15,0.))-vec3(blade,.27,.009),0.))-.006)*.8;rud=min(rud,cap(p,vec3(-1.05,.385,0.),vec3(-.70,.435,.05),.0105));if(rud<d){d=rud;mat_=2.;}
    // the helmsman, one hand on the tiller
    float low=clamp((p.y-.18)/.28,0.,1.);
    float man=smin(cap(p,vec3(-.71,.20,.09),vec3(-.695,.44,.09),mix(.070,.040,low)),cap(p,vec3(-.68,.235,.10),vec3(-.55,.265,.12),.044),.04);
    man=smin(man,cap(p,vec3(-.55,.265,.12),vec3(-.515,.09,.12),.032),.03);
    man=smin(man,min(cap(p,vec3(-.70,.455,.13),vec3(-.63,.345,.165),.022),cap(p,vec3(-.63,.345,.165),vec3(-.70,.425,.07),.019)),.02)*.8;if(man<d){d=man;mat_=5.;}
    float head=min(length((p-vec3(-.680,.560,.09))*vec3(1.,.86,1.))-.042,cap(p,vec3(-.690,.47,.09),vec3(-.683,.54,.09),.019));if(head<d){d=head;mat_=6.;}
    float cloth=smin((length((p-vec3(-.690,.598,.09))*vec3(1.,1.45,1.))-.054)*.65,length(p-vec3(-.735,.592,.09))-.026,.02);if(cloth<d){d=cloth;mat_=7.;}}
  float m=cap(p,vec3(.22,0.,-.01),vec3(.19,1.36,-.02),.0165);if(m<d){d=m;mat_=2.;}
  vec2 e=normalize(K-T);vec3 pb=vec3(bent(p.xy),p.z);float y=cap(pb,vec3(T-e*.16,.012),vec3(K+e*.10,.012),.0135);if(y<d){d=y;mat_=2.;}
  vec3 fl=p-vec3(K+e*.065,.012);fl.y+=.16*fl.x-.012*sin(fl.x*17.);fl.z-=.035*sin(fl.x*13.)*smoothstep(0.,.2,fl.x);
  float flag=max(abs(fl.z)-.0025,max(abs(fl.y)-.050*(1.-fl.x/.46),max(-fl.x,fl.x-.44)))*.55;if(flag<d){d=flag;mat_=1.;}
  float bo=cap(p,vec3(T+vec2(-.02,-.02),.012),vec3(C+vec2(-.05,-.015),.012),.0105);if(bo<d){d=bo;mat_=2.;}
  float r=min(cap(p,vec3(.20,1.33,0.),vec3(-.95,.33,-.10),.0032),cap(p,vec3(.20,1.33,0.),vec3(1.13,.64,0.),.0032));r=min(r,cap(p,vec3(C,.0),vec3(-.72,.22,.05),.0035));if(r<d){d=r;mat_=4.;}
  vec2 q=pb.xy;vec3 b=bary(q);float inside=min(b.x,min(b.y,b.z));float e2=min(seg(q,T,K),min(seg(q,K,C),seg(q,C,T)));
  // the free edge of the sail is cut in a shallow curve
  float hollow=.045*4.*clamp(dot(q-K,C-K)/dot(C-K,C-K),0.,1.)*(1.-clamp(dot(q-K,C-K)/dot(C-K,C-K),0.,1.));
  float lee=dot(q-K,normalize(vec2((C-K).y,-(C-K).x)));float s2=inside>0.?-e2:e2;s2=max(s2,-abs(lee)*sign(1.)+hollow);
  float s=max(abs(p.z-.02-belly(q))-.0035,s2)*.62;if(s<d){d=s;mat_=3.;}
  return d;}
vec3 nrm(vec3 p){vec2 e=vec2(.0012,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
const vec3 SUN=normalize(vec3(SUNV));
vec3 env(vec3 d){return d.y<0.?vec3(.16,.20,.13):mix(vec3(1.0,.86,.62),vec3(.78,.76,.68),smoothstep(.0,.7,d.y));}
bool hitB(vec3 ro,vec3 rd,out float t0,out float t1){vec3 lo=vec3(-1.2,.0,-.36),hi=vec3(1.25,2.32,.36);vec3 a=(lo-ro)/rd,b=(hi-ro)/rd;vec3 mi=min(a,b),ma=max(a,b);t0=max(max(mi.x,mi.y),max(mi.z,0.));t1=min(ma.x,min(ma.y,ma.z));return t1>t0;}
float march(vec3 ro,vec3 rd){float a,b;if(!hitB(ro,rd,a,b))return -1.;float t=a;for(int i=0;i<260;i++){float d=map(ro+rd*t);if(d<.0006)return t;t+=max(d*.8,.0005);if(t>b)break;}return -1.;}
vec3 cosd(vec3 n){float a=6.2831853*rnd(),z=2.*rnd()-1.;return normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z)*.999);}
vec3 cone(vec3 d,float r){float a=6.2831853*rnd(),q=sqrt(rnd())*r;vec3 u=normalize(cross(d,vec3(0,1,.01))),v=cross(d,u);return normalize(d+(u*cos(a)+v*sin(a))*q);}
const vec3 SCOL=vec3(1.,.89,.70)*SUNI;
vec3 trace(vec3 ro,vec3 rd,out float cov){vec3 L=vec3(0),Th=vec3(1);cov=0.;
 for(int b=0;b<4;b++){float t=march(ro,rd);if(t<0.){if(b==0)return vec3(0);L+=Th*env(rd);break;}cov=1.;
  vec3 p=ro+rd*t,n=nrm(p);map(p);float m=mat_;vec3 alb;
  float grain=vn(p*vec3(9.,60.,60.));
  if(m<.5){alb=HULL*(.86+.2*vn(p*vec3(5.,26.,5.)))*(1.-.16*smoothstep(.42,.5,abs(fract((top(p.x)-p.y)*17.)-.5)));
    alb=mix(alb,vec3(.17,.17,.09),.75*smoothstep(.085,.0,p.y+.05*vn(p*vec3(14.,3.,14.))));}   // the river has stained it at the waterline
  else if(m<1.5)alb=BAND;
  else if(m<2.5)alb=mix(vec3(.30,.165,.075),vec3(.46,.28,.14),grain);
  else if(m<3.5){vec2 dir=normalize(vec2((C-K).y,-(C-K).x));float se=abs(fract(dot(p.xy,dir)*4.6)-.5);alb=vec3(.86,.80,.69)*(1.-.10*smoothstep(.468,.49,se))*(.95+.08*vn(vec3(p.xy*7.,3.)));}
  else if(m<4.5)alb=vec3(.42,.33,.22);
  else if(m<5.5)alb=ROBE*(.8+.3*vn(p*vec3(38.,9.,38.)));
  else if(m<6.5)alb=vec3(.30,.155,.085);
  else alb=vec3(.84,.80,.72)*(.75+.35*vn(p*vec3(30.,90.,30.)));
  if(dot(n,rd)>0.)n=-n;
  vec3 s=cone(SUN,.05);float nl=dot(n,s);
  if(m>2.5&&m<3.5){ // cloth glows a little when the sun is behind it
    vec3 q=p+(nl>0.?n:-n)*.012;if(march(q,s)<0.)L+=Th*alb*SCOL*(nl>0.?nl:-nl*.42);
    if(rnd()<.18)n=-n;}
  else if(nl>0.&&march(p+n*.003,s)<0.)L+=Th*alb*SCOL*nl;
  Th*=alb;ro=p+n*.006;rd=cosd(n);
 }return L;}
void main(){ivec2 px=ivec2(gl_FragCoord.xy);S_=uint(px.x)*1973u+uint(px.y)*9277u+uint(seed*26699.)*7919u|1u;rnd();rnd();vec4 acc=vec4(0);
 for(int k=0;k<SPP;k++){vec2 uv=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5-res*.5)/res.y;
  float el=ELEV;vec3 tgt=vec3(.02,1.06,0);vec3 ro=tgt+vec3(sin(AZ)*cos(el),sin(el),cos(AZ)*cos(el))*11.;vec3 f=normalize(tgt-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec3 rd=normalize(f*FOC+r*uv.x+u*uv.y);
  float cov;vec3 L=trace(ro,rd,cov);acc+=vec4(min(L,vec3(8.))*cov,cov);}
 o=texelFetch(prev,px,0)+acc;}
