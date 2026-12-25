// two curtains of northern light. they hang from the sky picture and move, so they are drawn anew each time
export const AURORA = /* glsl */`uniform sampler2D uNoise;uniform float uTime;uniform float uAurora;
vec3 aurora(float a,float el){vec3 c=vec3(0.);if(el<4.)return c;for(int k=0;k<2;k++){float t=float(k),q=a/360.;
 float n1=texture2D(uNoise,vec2(q+uTime*.0009+t*.17,.11+t*.3)).r,n2=texture2D(uNoise,vec2(q*2.+uTime*.0018,.37+t*.2)).g;float low=15.+t*17.+(n1-.5)*34.+(n2-.5)*5.,d=el-low,tall=9.+15.*texture2D(uNoise,vec2(q*2.,.7+t*.1)).g;
 float ray=texture2D(uNoise,vec2(q*11.+uTime*.0035,.23+el*.0011+t*.4)).b*.55+texture2D(uNoise,vec2(q*37.-uTime*.005,.81+t*.17)).a*.45;float body=smoothstep(-5.5,3.,d)*exp(-max(d,0.)/(tall*(.45+.95*ray)));
 float on=smoothstep(.42,.60,texture2D(uNoise,vec2(q*2.+uTime*.0007,.52+t*.21)).r);vec3 tone=mix(vec3(.12,.98,.78),vec3(.16,.52,.98),smoothstep(2.,20.,d));tone=mix(tone,vec3(.62,.30,.95),smoothstep(14.,34.,d)*.7);c+=tone*body*(.30+1.0*ray*ray)*on*(k==0?.95:.70);}
 return c*uAurora*smoothstep(4.,11.,el);}
`;
