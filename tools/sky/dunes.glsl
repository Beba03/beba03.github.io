#version 300 es
// The dunes on the horizon, up to where the page's own sand takes over.
#define SUN -.80,.42,.16
#define LIT 1.06            // strength of the sun and of the sky
#define AMB 1.12
#define HAZE .968,.838,.600
#define CAMH 17.            // camera: height, zoom, tilt
#define FOV 6.6
#define TILT -.085
#define PX1 4215.           // hills beyond the edges of the picture, which shade it
#define PX2 4070.
#define PX3 -4035.
precision highp float; out vec4 o; uniform vec2 res;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+7.1;a*=.5;}return v;}
// sharp crested dune: long windward slope, short slip face
float prof(float x){x=fract(x);return x<.72?pow(sin(x/.72*1.5708),1.35):pow(1.-(x-.72)/.28,1.25);}
float dunes(vec2 p){
 float w=(noise(p*.045+3.)*2.6+noise(p*.13)*.55);
 float a=prof(p.x*.035+p.y*.030+w)*(2.2+5.5*noise(p*.03+9.));
 float b=prof(p.x*.09-p.y*.035+w*1.3+.4)*1.5*noise(p*.06+2.);
 float k=smoothstep(6.,75.,p.y);return (a*1.05+b)*mix(.10,1.,k)+noise(p*.018)*4.;}
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float pyr(vec2 p,vec2 c,float h){p=R(.62)*(p-c);return h-max(abs(p.x),abs(p.y))*1.27;}
float pyrs(vec2 p){return max(pyr(p,vec2(PX1,560.),1.),max(pyr(p,vec2(PX2,640.),0.985),pyr(p,vec2(PX3,700.),0.5)));}
float map(vec2 p,out float isP){float d=dunes(p);d*=mix(1.,.55,smoothstep(120.,420.,p.y));float q=pyrs(p);isP=step(d,q);return max(d,q);}
float mh(vec2 p){float i;return map(p,i);}
const vec3 S=normalize(vec3(SUN));
float hitA;
vec3 scene(vec2 uv){
 vec3 ro=vec3(0.,CAMH,0.);ro.y+=mh(ro.xz);vec3 rd=normalize(vec3(uv.x,uv.y,FOV));rd.yz=R(TILT)*rd.yz;
 float t=.5,h,i;bool hit=false;for(int k=0;k<900;k++){vec3 p=ro+rd*t;h=p.y-map(p.xz,i);if(h<.0012*t){hit=true;break;}if(t>1100.||p.y>140.)break;t+=max(h*.33,.0015*t);}
 hitA=hit?1.:0.;if(!hit)return vec3(0.);
 vec3 p=ro+rd*t;float e=max(.03,.0012*t);map(p.xz,i);
 vec3 n=normalize(vec3(mh(p.xz-vec2(e,0))-mh(p.xz+vec2(e,0)),2.*e,mh(p.xz-vec2(0,e))-mh(p.xz+vec2(0,e))));
 vec3 alb=vec3(.90,.715,.50);
 if(i<.5){float f=exp(-t*.030);float w=noise(p.xz*.35)*2.4+noise(p.xz*1.1)*.7;
  float ph=(p.x*1.2+p.z*2.6)*3.1+w*3.2;float sl=smoothstep(.90,.985,n.y);n=normalize(n+vec3(cos(ph)*.10,0.,cos(ph)*.15)*f*sl);
  alb*=.94+.12*fbm(p.xz*.3);
 }else{alb=vec3(.86,.68,.47)*(.90+.12*step(.5,fract(p.y*.8))+.1*noise(p.xz*.3+p.y));}
 float sh=1.;{float s=.4+t*.004;for(int k=0;k<120;k++){vec3 q=p+S*s+vec3(0,.05,0);float g=q.y-mh(q.xz);sh=min(sh,12.*g/s+.5);if(sh<0.)break;s+=clamp(g*.5,.12,6.);if(s>160.)break;}sh=smoothstep(0.,1.,clamp(sh,0.,1.));}
 float df=max(dot(n,S),0.);
 vec3 c=alb*(df*sh*vec3(1.02,.88,.70)*LIT+ (0.5+.5*n.y)*vec3(.60,.50,.43)*AMB+max(dot(n,normalize(vec3(-S.x,.1,-S.z))),0.)*vec3(.12,.07,.04));
 float fg=1.-exp(-pow(t*.00175,1.25));c=c/(1.+max(c-.62,0.)*.45);c=mix(c,vec3(HAZE),clamp(fg,0.,.93));
 return c;}
void main(){vec2 fc=gl_FragCoord.xy;vec3 c=vec3(0);float A=0.;
 for(int a=0;a<4;a++){vec2 j=vec2(a%2,a/2)*.5;c+=scene((2.*(fc+j)-res)/res.y);A+=hitA;}
 if(A>0.)c/=A;A/=4.;c=pow(clamp(c,0.,1.),vec3(1.06));o=vec4(c*A,A);}
