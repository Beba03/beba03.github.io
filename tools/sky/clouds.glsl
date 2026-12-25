#version 300 es
// Thin clouds that repeat sideways. `kind` 0 is the high veil, 1 the haze above the horizon.
// Only wide shapes and soft edges: fine folds and bright rims make a sky look like crumpled cloth.
precision highp float;out vec4 o;uniform vec2 res;uniform float kind;
vec2 dir(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);float a=6.2832*fract((p.x+p.y)*p.x*7.13);return vec2(cos(a),sin(a));}
// smooth noise around .5 that repeats every P across
float n(vec2 p,float P){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 #define G(a) dot(dir(vec2(mod(i.x+a.x,P),i.y+a.y)),f-a)
 return .5+.72*mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y);}
float f(vec2 p,float P,int K){float v=0.,a=.5,s=0.;for(int k=0;k<K;k++){v+=a*n(p+float(k)*vec2(0.,17.3),P);s+=a;p*=2.;P*=2.;a*=.48;}return v/s;}
void main(){vec2 q=gl_FragCoord.xy/res;float t=6.2832*q.x;bool high=kind<.5;float P=high?5.:4.;
  vec2 p=vec2(q.x*P,q.y*(high?3.6:2.6)+.22*sin(t+1.)+.10*sin(2.*t+4.)); // long bends
  p+=(vec2(f(p*vec2(1.,.8)+vec2(0.,31.),P,2),f(p*vec2(1.,.8)+vec2(0.,57.),P,2))-.5)*vec2(1.5,.7);
  float body=f(p,P,3),comb=f(vec2(p.x*2.,p.y*3.6),P*2.,2); // where there is cloud at all, and how the wind has combed it
  float a=smoothstep(.34,.82,body*.80+comb*.20)*mix(.80,1.,smoothstep(.25,.75,comb));
  a*=smoothstep(0.,.32,q.y)*smoothstep(1.,.50,q.y)*(high?.62:.50);
  o=vec4(vec3(1.,.952,.83)*a,a);}
