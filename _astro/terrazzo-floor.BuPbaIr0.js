const H=["cloud","sky","royal"],z=`#version 300 es
in vec2 a; out vec2 p; void main(){ p = vec2((a.x*.5+.5)*1080., (.5-a.y*.5)*780.); gl_Position = vec4(a,0.,1.); }`,j=`#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 p; out vec4 o;
uniform sampler2D mask; uniform sampler2DArray chips, shine;
uniform vec4 base[16];   // centre x, y, poured radius, tile
uniform vec4 sel[16];    // origin x, y, poured radius, strength
uniform vec3 epoxy[3]; uniform vec2 light; uniform float gloss;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
// one coat: wet epoxy runs out first, the chips settle in behind it, then it is ground to a polish
void coat(inout vec3 c, inout vec4 s, vec4 st, float tile, float k){
  float e = distance(p, st.xy) + (n(p*.035)-.5)*58. + (n(p*.11)-.5)*16. - st.z;
  float wet = smoothstep(2., -2., e)*k, set = smoothstep(-14., -80., e)*k;
  vec3 uv = vec3(p/600. + tile*.37, tile);
  vec3 body = mix(epoxy[int(tile)], texture(chips, uv).rgb, smoothstep(-14., -80., e));
  body += .20*smoothstep(-16., -4., e)*smoothstep(2., -4., e);
  c = mix(c, body, wet);
  s = mix(s, vec4(texture(shine, uv).rgb, 1.), set);
}
void main(){
  int id = int(texture(mask, vec2(p.x/1080., p.y/780.)).r*15.9375 + .5);
  if (id == 0) discard;
  vec4 b = base[id], q = sel[id];
  vec3 c = vec3(.80,.81,.82) + (n(p*.5)-.5)*.05;
  vec4 s = vec4(.5,.5,0.,0.);
  coat(c, s, b, b.w, 1.);
  if (q.w > .001) coat(c, s, q, 2., q.w);
  vec2 t = (s.xy - .50196)*2.;
  vec3 N = normalize(vec3(t*1.5, 1.));
  vec3 L = normalize(vec3(light - p, 300.)), Hv = normalize(L + vec3(0.,0.,1.));
  float tilt = step(.05, length(t)), flash = pow(max(dot(N, Hv), 0.), 46.);
  float mirror = smoothstep(.75, .95, s.b), pearl = smoothstep(.3,.45,s.b)*(1.-smoothstep(.6,.75,s.b));
  c *= .97 + .09*max(L.z, 0.);
  c += s.a*gloss*(mirror*(.12 + 1.1*flash) + tilt*(1.-mirror)*.45*flash);
  c += s.a*gloss*pearl*.24*(.5+.5*cos(6.283*(vec3(0.,.33,.67)+dot(N,Hv)*3.+t.x*2.)))*(.4+flash);
  // the light tubes overhead, seen in the polish
  vec2 r = mat2(.94,.34,-.34,.94)*(p - light);
  float tube = 0.; for (int i=-1;i<2;i++){ vec2 d = abs(r - vec2(0., float(i)*92.)) - vec2(150., 13.); tube += smoothstep(26., -8., max(d.x*.45, d.y)); }
  c += s.a*gloss*.11*tube;
  o = vec4(clamp(c, 0., 1.), 1.);
}`,K=[.855,.875,.885,.5,.63,.8,.11,.36,.6];async function J(g,L,v){const i=g.querySelector("canvas"),u=[...g.querySelectorAll(".tmap__fill path")],e=i.getContext("webgl2",{alpha:!0,antialias:!1,premultipliedAlpha:!0});if(!e)return null;const m=e.createProgram();for(const[o,t]of[[e.VERTEX_SHADER,z],[e.FRAGMENT_SHADER,j]]){const s=e.createShader(o);e.shaderSource(s,t),e.compileShader(s),e.attachShader(m,s)}if(e.linkProgram(m),!e.getProgramParameter(m,e.LINK_STATUS))return console.error(e.getProgramInfoLog(m)),null;e.useProgram(m),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(e.getAttribLocation(m,"a"),2,e.FLOAT,!1,0,0);const a=o=>e.getUniformLocation(m,o),Y=o=>fetch(`${g.dataset.tiles}${o}.webp`).then(t=>{if(!t.ok)throw new Error(o);return t.blob()}).then(t=>createImageBitmap(t,{colorSpaceConversion:"none"})),U=e.getExtension("EXT_texture_filter_anisotropic"),S=async(o,t,s)=>{const r=await Promise.all(t.map(Y));e.activeTexture(e.TEXTURE0+o),e.bindTexture(e.TEXTURE_2D_ARRAY,e.createTexture()),e.texStorage3D(e.TEXTURE_2D_ARRAY,Math.log2(s)+1,e.RGBA8,s,s,t.length),r.forEach((n,D)=>e.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,D,s,s,1,e.RGBA,e.UNSIGNED_BYTE,n)),e.generateMipmap(e.TEXTURE_2D_ARRAY),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),U&&e.texParameterf(e.TEXTURE_2D_ARRAY,U.TEXTURE_MAX_ANISOTROPY_EXT,4)};await S(1,H,1024),await S(2,H.map(o=>`${o}-shine`),512);const R=document.createElement("canvas"),q=e.createTexture(),X=()=>{const o=Math.min(1800,Math.round(i.clientWidth*Math.min(devicePixelRatio,2)));if(!o||i.width===o)return;i.width=R.width=o,i.height=R.height=Math.round(o*780/1080);const t=R.getContext("2d");t.scale(o/1080,o/1080),u.forEach((s,r)=>{t.fillStyle=`rgb(${(r+1)*16},0,0)`,t.fill(new Path2D(s.getAttribute("d")))}),e.viewport(0,0,i.width,i.height),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,q),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,R),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),h()};e.uniform1i(a("mask"),0),e.uniform1i(a("chips"),1),e.uniform1i(a("shine"),2),e.uniform3fv(a("epoxy"),K);const x={base:a("base"),sel:a("sel"),light:a("light"),gloss:a("gloss")},w=new Float32Array(64),d=new Float32Array(64),M=760,W=o=>u.findIndex(t=>t.dataset.ab===o)+1,P=u.map(o=>{const t=o.getBBox();return Math.hypot(t.width,t.height)+130}),b=o=>u[o-1].dataset.c.split(",").map(Number);u.forEach((o,t)=>{const[s,r]=b(t+1);w.set([s,r,v?M:-80,o.classList.contains("has-work")?1:0],(t+1)*4)});let p=[];const c=[1080*.62,780*.3],l=[...c];let N=v?1:0,_=0,E=!0;const F=()=>{e.uniform4fv(x.base,w),e.uniform4fv(x.sel,d),e.uniform2f(x.light,c[0],c[1]),e.uniform1f(x.gloss,N),e.drawArrays(e.TRIANGLES,0,3)},G=o=>{_=0,p=p.filter(r=>{const n=Math.min(1,Math.max(0,(o-r.at)/r.ms));return r.run(n),n<1});const t=l[0]-c[0],s=l[1]-c[1];c[0]+=t*.09,c[1]+=s*.09,F(),E&&(p.length||Math.abs(t)+Math.abs(s)>.5)&&h()};function h(){_||(_=requestAnimationFrame(G))}const A=(o,t,s)=>{const r=W(o),n=performance.now();for(let f=1;f<=u.length;f+=1){const k=d[f*4+3];if(f!==r&&k>0){const B=f*4+3;v?d[B]=0:p.push({at:n,ms:420,run:V=>{y!==f&&(d[B]=k*(1-V))}})}}y=r;const[D,O]=b(r),C=P[r-1];d.set([t??D,s??O,v?M:-20,1],r*4),v||p.push({at:n,ms:1150,run:f=>{y===r&&(d[r*4+2]=-20+(C+20)*(1-(1-f)**2.4))}}),h()};let y=0;if(i.addEventListener("webglcontextlost",()=>{E=!1,g.classList.remove("is-poured")}),new ResizeObserver(X).observe(i),X(),F(),g.classList.add("is-poured"),v)return A(L()),A;const T=i.parentElement;T.addEventListener("pointermove",o=>{const t=T.getBoundingClientRect();l[0]=(o.clientX-t.left)/t.width*1080,l[1]=(o.clientY-t.top)/t.height*780-40,h()}),matchMedia("(hover: none)").matches&&addEventListener("scroll",()=>{if(!E)return;const o=T.getBoundingClientRect(),t=(o.top+o.height/2)/innerHeight;l[0]=1080*(1.15-t*1.1),l[1]=780*(.2+t*.5),h()},{passive:!0}),new IntersectionObserver(o=>{E=o[o.length-1].isIntersecting,E&&h()}).observe(T);let I=!1;const $=()=>{if(I)return;I=!0;const o=performance.now();u.map((t,s)=>s+1).sort((t,s)=>b(t)[0]-b(s)[0]).forEach((t,s)=>{const r=P[t-1];p.push({at:o+s*85,ms:1300,run:n=>{w[t*4+2]=-80+(r+80)*(1-(1-n)**2.2)}})}),p.push({at:o+1500,ms:900,run:t=>{N=t}}),c[0]=-200,l[0]=-200,window.setTimeout(()=>{l[0]=1080*.62,h()},1500),window.setTimeout(()=>A(L()),1900),h()};return new IntersectionObserver((o,t)=>{o.some(s=>s.isIntersecting)&&(t.disconnect(),$())},{threshold:.3}).observe(T),(o,t,s)=>{I&&A(o,t,s)}}export{J as startFloor};
