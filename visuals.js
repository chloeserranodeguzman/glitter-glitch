// Three WebGL passes per frame, and the 3D glitter from air.js between the first two:
//   1. paint  a canvas that remembers: spray dots land on it, drift outwards and fade
//   2. scene  liquid chrome (or a see-through wall when a video plays behind the canvas), the paint, the 3D tag and the glitter
//   3. lens   glitch blocks, then a VR-style lens that bends the edges and splits the colours
const Visuals = (canvas) => {
  const wants = { alpha: true, antialias: false, powerPreference: 'high-performance' };
  const gl = canvas.getContext('webgl2', wants) || canvas.getContext('webgl', wants);
  if (!gl) return null;
  const air = Air(gl, canvas);

  const NOISE = `
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    vec3 candy(float h){ // pink, lime, aqua and lilac, looping
      h=fract(h)*4.;vec3 a=vec3(1.,.25,.6),b=vec3(.72,1.,.22),c=vec3(.2,.9,1.),d=vec3(.66,.42,1.);
      return h<1.?mix(a,d,h):h<2.?mix(d,c,h-1.):h<3.?mix(c,b,h-2.):mix(b,a,h-3.);
    }`;
  const HEAD = 'precision highp float;varying vec2 v;';
  const QUAD = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p*2.-1.,0.,1.);}';

  const programs = {
    fade: [QUAD, `${HEAD}uniform sampler2D paint;uniform float t,push,keep;${NOISE}
      void main(){
        vec2 d=v-.5;
        vec2 u=.5+d*(1.-push)+vec2(0.,.0009)*(.4+noise(vec2(v.x*40.,2.))); // outwards, and dripping down
        gl_FragColor=max(texture2D(paint,u)*keep-.0012,0.);
      }`],
    spray: [`attribute vec4 dot_;attribute vec4 ink;varying vec4 c;void main(){c=ink;gl_Position=vec4(dot_.xy*2.-1.,0.,1.);gl_PointSize=dot_.z;}`,
      `precision mediump float;varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=c.a*smoothstep(1.,.35,r);gl_FragColor=vec4(c.rgb*a,a);}`],
    scene: [QUAD, `${HEAD}uniform sampler2D paint,tag,mine,far,near_,glow;uniform vec2 size,look,hand;uniform float t,bass,mid,high,kick,flow,force,clear,sparkle,deep;${NOISE}
      float star(vec2 p,float r){p=abs(p)/r;return smoothstep(1.,0.,length(p))*min(1.,.05/(p.x*p.y*6.+.02))+smoothstep(.16,.0,length(p));}
      vec3 glitter(vec2 p,float density,float cover){
        vec3 sum=vec3(0.);
        for(int k=0;k<3;k++){
          float s=density*(1.+float(k)*.8);vec2 g=p*s+float(k)*17.3+look*(1.+float(k));vec2 id=floor(g),f=fract(g)-.5;
          float h=hash(id),h2=hash(id+7.7);
          float on=pow(max(0.,sin(t*(1.2+h*2.6)+h2*40.)),14.)*step(1.-cover,h2);
          sum+=mix(vec3(1.),candy(h+t*.05),.55)*star(f-(vec2(h,h2)-.5)*.5,.22+.2*h)*on;
        }
        return sum*sparkle;
      }
      void main(){
        float wide=size.x/size.y;vec2 p=(v-.5)*vec2(wide,1.);
        // Liquid chrome, kept dark so the paint pops
        vec2 q=p*1.6+look*.25;
        for(int i=0;i<4;i++){float f=float(i)+1.;q+=vec2(sin(q.y*1.7+flow*.31*f+f),cos(q.x*1.5-flow*.27*f))*.42/f;}
        float band=.5+.5*sin(q.x*3.+q.y*4.+flow*.4);
        vec3 c=mix(vec3(.05,.015,.11),candy(q.x*.12+q.y*.09+flow*.02)*.42,smoothstep(.35,1.,band));
        c+=candy(q.y*.2+.3)*pow(band,14.)*(.16+.16*mid);
        // With a video behind, most of the wall goes see-through. solid is how much of the video is covered here.
        float solid=1.-.86*clear;c*=solid;
        // Paint, with glitter mixed into it
        vec4 s=texture2D(paint,v+look*.012)*(1.-.35*clear);
        c=c*(1.-s.a)+s.rgb;solid=solid*(1.-s.a)+s.a;
        c+=s.a*glitter(p,24.,.7+.3*high)*(.7+1.1*high);
        // Flakes behind the tag. deep is 1 when air.js draws them, 0 when the flat glitter below stands in
        if(deep>.5){vec4 f=texture2D(far,v)*sparkle;c=c*(1.-min(f.a,1.))+f.rgb;solid=solid*(1.-min(f.a,1.))+min(f.a,1.);}
        // The tag: the same hand three times in other colours, further back each time, then the fresh coat on top
        float zoom=(1.42-.1*bass-.09*kick)*max(1.,1.42/wide);
        vec2 sway=vec2(sin(flow*.5),cos(flow*.4))*.02+look*.12;
        float rough=noise(v*size*.16),patchy=noise(p*9.+4.);
        for(int i=3;i>=0;i--){
          float z=float(i)/3.;
          vec2 u=(p-vec2(0.,.05)-sway*(1.-z*2.2)-vec2(.022,-.026)*z)*zoom*(1.+z*(.05+.2*bass));
          u=vec2(u.x*.5,u.y)+.5;
          vec2 a=(u.x<0.||u.x>1.||u.y<0.||u.y>1.)?vec2(0.):texture2D(tag,u).rg;
          float on=smoothstep(.22,.62,a.r-(rough-.5)*.34); // rough edges, like a cap spitting on a wall
          if(i==0){float mist=min(1.,a.g*1.1)*(.72-.56*clear);c=mix(c,vec3(.03,.0,.07),mist);solid=mix(solid,1.,mist);}
          vec3 ink=i==0?mix(vec3(1.,.12,.52),vec3(1.,.93,.2),smoothstep(-.28,.3,-p.y+p.x*.25+(patchy-.5)*.3)):candy(z*.62+.32);
          if(i==0){ // with a video to see, the outline is a quarter see-through and the inside a little over half
            float e=.0075,inside=min(min(texture2D(tag,u+vec2(e,0.)).r,texture2D(tag,u-vec2(e,0.)).r),min(texture2D(tag,u+vec2(0.,e*2.)).r,texture2D(tag,u-vec2(0.,e*2.)).r));
            on*=mix(.86+.14*patchy,mix(.75,.45,smoothstep(.3,.9,inside)),clear);
          }else on*=(.8-.35*z)*(1.-.8*clear);
          c=mix(c,ink*(.84+.26*rough),on);solid=mix(solid,1.,on);
          if(i==0)c+=on*glitter(p+3.,30.,.5+.4*high)*(.35+high*.8);
        }
        // Whatever the visitor sprayed goes over everything, thick with glitter
        vec4 m=texture2D(mine,v);
        c=c*(1.-m.a)+m.rgb*(.88+.24*noise(v*size*.09));solid=solid*(1.-m.a)+m.a;
        c+=m.a*glitter(p+5.,22.,.95)*1.5;
        if(deep>.5){ // flakes in front, and their glow over everything
          vec4 f=texture2D(near_,v)*sparkle;float a=min(f.a,1.);c=c*(1.-a)+f.rgb;solid=solid*(1.-a)+a;
          c+=texture2D(glow,v).rgb*sparkle*1.1;gl_FragColor=vec4(c,solid);return;
        }
        vec2 near=(v-hand)*vec2(wide,1.);
        c+=glitter(p+t*.12,11.,1.)*exp(-dot(near,near)*220.)*force*2.2;
        // Loose glitter in the air
        c+=glitter(p*(1.-.05*bass)+9.,6.,.4+.35*high)*(.6+.6*high);
        gl_FragColor=vec4(c,solid);
      }`],
    lens: [QUAD, `${HEAD}uniform sampler2D scene;uniform vec2 size,hand;uniform float t,bass,glitch,force;${NOISE}
      vec4 at(vec2 u){return texture2D(scene,1.-abs(1.-abs(u)));}
      void main(){
        float wide=size.x/size.y;vec2 d=(v-.5)*vec2(min(wide,1.6),1.);float r=dot(d,d);
        vec2 u=.5+(v-.5)*(.9+(.17+.07*bass)*r);
        // A bubble in the lens under the visitor's finger
        vec2 near=(v-hand)*vec2(wide,1.);float bubble=exp(-dot(near,near)*250.)*force;
        u-=(v-hand)*bubble*.32;
        // Glitch: rows and blocks slip sideways for a few frames at a time. Things move, they do not flash.
        float tick=floor(t*9.);
        float row=floor(u.y*(10.+22.*hash(vec2(tick,3.))));
        float slip=step(1.-glitch*.32,hash(vec2(row,tick)))*(hash(vec2(tick,row))-.5)*.1;
        vec2 cell=floor(u*vec2(12.*wide,12.));
        float chunk=step(1.-glitch*.05,hash(cell+tick));
        u.x+=slip;
        if(chunk>.5){vec2 px=vec2(70.*wide,70.);u=(floor(u*px)+.5)/px+vec2(.03,-.02)*(hash(cell)-.5)*4.;}
        // The VR part: red, green and blue bend by different amounts, more towards the edge
        vec2 split=(v-.5)*(r*(.035+.05*bass)+.0012)+vec2(slip*.12+glitch*.004,0.)+(v-hand)*bubble*.16;
        vec3 c=vec3(0.),w=vec3(0.);float solid=0.;
        for(int i=0;i<5;i++){
          float k=float(i)/4.;vec3 m=vec3(max(0.,1.-k*2.),1.-abs(k*2.-1.),max(0.,k*2.-1.))+.04;
          vec4 s=at(u+split*(k*2.-1.));c+=s.rgb*m;w+=m;solid+=s.a*.2;
        }
        c/=w;
        float shade=(.94+.06*sin(v.y*size.y*1.6))*(1.-smoothstep(.22,.72,r)*.75);
        c*=shade;solid=1.-(1.-solid)*shade; // the scan lines and dark corners fall on the video too
        c+=(hash(v*size+t)-.5)*.035;
        gl_FragColor=vec4(max(c,0.),solid);
      }`],
  };

  function build([vs, fs]) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    const cache = {};
    return { p, u: (n) => cache[n] ??= gl.getUniformLocation(p, n), a: (n) => gl.getAttribLocation(p, n) };
  }
  const P = Object.fromEntries(Object.entries(programs).map(([k, v]) => [k, build(v)]));
  const quad = gl.createBuffer(), dots = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);

  function texture(w, h) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
    return t;
  }
  function target(w, h) {
    const t = texture(w, h), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h };
  }

  // If the device struggles, draw fewer pixels, and near the bottom fewer flakes. A cut that doesn't help is undone
  // (the browser may simply be holding frames back), and quality climbs again once there is room for it.
  const Pace = () => {
    let level = 0, clock = 0, pace = .016, slow = 0, skip = 0, trial = null, hold = 0, up = 0, wait = 6;
    return {
      get level() { return level; },
      pardon() { skip = 4; }, // the next frames are slow for another reason, like writing a new tag
      tick(dt) { // seconds since the last frame
        if (skip > 0 || dt > .5) { skip--; return; }
        clock += dt; pace += (dt - pace) * .06;
        if (trial) {
          if (clock < trial.end) return;
          if (pace > trial.pace * .88) { level = trial.level; hold = clock + 30; }
          trial = null; slow = 0; return;
        }
        slow = dt > .03 ? slow + 1 : Math.max(0, slow - .5);
        if (slow > 30 && level < 4 && clock > hold) {
          trial = { level, pace, end: clock + 2 + pace * 40 }; level = Math.min(4, level + 2);
          up = trial.end + wait; wait = Math.min(60, wait * 2);
        } else if (level && pace < .019 && clock > up) { level--; up = clock + 3; }
      },
    };
  };
  const pace = Pace();

  let W = 0, H = 0, paint, spare, scene, mine;
  function fit() {
    const k = Math.min(1.5, window.devicePixelRatio || 1) * .8 ** pace.level;
    const w = Math.max(2, Math.round(canvas.clientWidth * k)), h = Math.max(2, Math.round(canvas.clientHeight * k));
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    const old = [paint, spare, scene, mine], keep = (from) => { // the paint moves over to the new size
      const to = target(w, h);
      if (from) { gl.disable(gl.BLEND); use(P.fade, to, [['paint', from.t]], { t: 0, push: 0, keep: 1 }); }
      return to;
    };
    paint = keep(paint); mine = keep(mine); spare = target(w, h); scene = target(w, h);
    old.forEach((o) => { if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } });
  }

  // The tag is written by hand in 2D: red is the paint, green the mist of overspray around it.
  // Every letter gets its own size, tilt and height, then come the crown, the underline and the runs.
  const tag = texture(), FONT = (s) => `${s}px Tag, cursive`;
  function write(word) {
    pace.pardon();
    const TW = 2048, TH = 1024, c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH);
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, off = (n) => (rnd() - .5) * 2 * n;
    // The capitals look most like a tag
    const words = (word || '').toUpperCase().split(/\s+/).filter(Boolean);
    g.textBaseline = 'alphabetic'; g.lineJoin = g.lineCap = 'round';
    // Try every way to break the words into up to three lines and keep the one with the biggest letters
    g.font = FONT(100);
    let lines = [], s = 0;
    for (let cuts = 0; cuts < 2 ** Math.max(0, words.length - 1); cuts++) {
      const rows = words.reduce((r, w, i) => { if (i && !(cuts >> (i - 1) & 1)) r[r.length - 1] += ` ${w}`; else r.push(w); return r; }, []);
      const fits = Math.min(520, 152000 / Math.max(1, ...rows.map((r) => g.measureText(r).width)), 1000 / rows.length);
      if (rows.length < 4 && fits > s * (rows.length > 2 ? 1.5 : 1)) { s = fits; lines = rows; } // three lines only when it helps a lot
    }
    const strokes = [], runs = []; // everything is kept as a list so it can be drawn once as mist and once as paint
    lines.forEach((line, n) => {
      g.font = FONT(s);
      let x = TW / 2 - g.measureText(line).width / 2 + (n - (lines.length - 1) / 2) * s * .12;
      const base = TH / 2 + s * .27 + (n - (lines.length - 1) / 2) * s * .8;
      [...line].forEach((ch) => {
        const w = g.measureText(ch).width, size = s * (1.04 + off(.13)), y = base + off(s * .05), turn = off(.09);
        if (ch !== ' ') {
          strokes.push(() => { g.save(); g.translate(x0, y); g.rotate(turn); g.font = FONT(size); g.lineWidth = s * .01; g.strokeText(ch, 0, 0); g.fillText(ch, 0, 0); g.restore(); });
          const x0 = x;
          if (rnd() < .6) runs.push([x + w * (.25 + rnd() * .4), y - s * .06, s * (.16 + rnd() * .4), s * (.02 + rnd() * .018)]);
        }
        x += w * 1.01;
      });
    });
    if (lines.length) {
      const wide = Math.max(...lines.map((l) => g.measureText(l).width)), left = TW / 2 - wide / 2, top = TH / 2 - s * (.44 + .4 * (lines.length - 1)), low = TH / 2 + s * (.4 + .4 * (lines.length - 1));
      const path = (pts, lw) => strokes.push(() => { g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
      const k = s * .2, cx = left - s * .06, cy = top + s * .1; // a crown, crooked, on the first letter
      path([[-.9, .5], [-1.1, -.6], [-.4, .05], [.05, -.95], [.4, 0], [1.1, -.7], [.85, .45], [-.95, .55]].map(([x, y]) => [cx + (x * .97 + y * .2) * k, cy + (y * .97 - x * .2) * k]), s * .04);
      strokes.push(() => { g.lineWidth = s * .05; g.beginPath(); g.moveTo(left + wide * .12, low + s * .02); g.quadraticCurveTo(left + wide * .6, low - s * .1, left + wide * 1.02, low - s * .06); g.quadraticCurveTo(left + wide * .6, low + s * .02, left + wide * .34, low + s * .12); g.stroke(); });
    }
    const all = () => { strokes.forEach((f) => f()); runs.forEach(([x, y, l, w]) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + off(2), y + l); g.stroke(); g.beginPath(); g.arc(x, y + l, w * .8, 0, 7); g.fill(); }); };
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = g.fillStyle = '#0b0'; g.shadowColor = '#0f0'; g.shadowBlur = s * .16; g.shadowOffsetX = s * .02; g.shadowOffsetY = s * .03; strokes.forEach((f) => f());
    g.shadowBlur = g.shadowOffsetX = g.shadowOffsetY = 0;
    // Specks thrown off the can: only near the letters, where the mist is
    const near = lines.length ? g.getImageData(0, 0, TW, TH).data : [];
    g.strokeStyle = g.fillStyle = '#f00';
    g.globalCompositeOperation = 'lighten';
    all();
    for (let i = 0; i < 9000 && lines.length; i++) {
      const x = rnd() * TW | 0, y = rnd() * TH | 0, m = near[(y * TW + x) * 4 + 1] / 255;
      if (rnd() < m * .8) { g.globalAlpha = .4 + rnd() * .6; g.beginPath(); g.arc(x, y, .8 + rnd() ** 3 * 6, 0, 7); g.fill(); }
    }
    gl.bindTexture(gl.TEXTURE_2D, tag);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  // --- Spray cans ---
  const INKS = [[1, .25, .6], [.72, 1, .22], [.2, .9, 1], [.66, .42, 1], [1, .85, .2], [1, 1, 1]];
  let list = [], own = [], drips = [];
  const dot = (x, y, r, c, a, to = list) => { if (to.length < 8 * 2400) to.push(x, y, r * H, 0, c[0], c[1], c[2], a); };
  function puff(x, y, size, c, n) { // a cloud of paint: dense in the middle, specks outside
    dot(x, y, size * .9, c, .16);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = size * Math.sqrt(-Math.log(1 - Math.random() * .98)) * .42;
      dot(x + Math.cos(a) * r * H / W, y + Math.sin(a) * r, .003 + Math.random() * .007, c, .75);
    }
    if (Math.random() < .035) drips.push({ x: x + (Math.random() - .5) * size * .4, y, v: .1 + Math.random() * .16, left: .5 + Math.random(), c });
  }
  const cans = [0, 1, 2].map((i) => ({ i, a: i * 2.1, ink: i, x: .5, y: .5 }));
  function splat() { // a throw-up on the beat
    const x = .12 + Math.random() * .76, y = .2 + Math.random() * .65, c = INKS[Math.random() * INKS.length | 0];
    const size = .06 + Math.random() * .09;
    for (let i = 0; i < 7; i++) puff(x + (Math.random() - .5) * size * H / W, y + (Math.random() - .5) * size, size, c, 40);
    for (let i = 0; i < 3; i++) drips.push({ x: x + (Math.random() - .5) * size * H / W, y, v: .12 + Math.random() * .2, left: .6 + Math.random() * .9, c });
  }

  // Doodles: each is one line, sprayed over a third of a second
  const DOODLES = [
    [[0, 1], [.24, .32], [.95, .31], [.38, -.12], [.59, -.81], [0, -.4], [-.59, -.81], [-.38, -.12], [-.95, .31], [-.24, .32], [0, 1]], // star
    [[-.9, -.6], [-1, .6], [-.45, 0], [0, .85], [.45, 0], [1, .6], [.9, -.6], [-.9, -.6]], // crown
    [[.25, 1], [-.5, -.05], [.05, -.05], [-.3, -1], [.55, .2], [0, .2], [.25, 1]], // lightning
    [[0, -.9], [-.85, .05], [-.9, .5], [-.55, .8], [-.15, .7], [0, .35], [.15, .7], [.55, .8], [.9, .5], [.85, .05], [0, -.9]], // heart
    [[-1, -.5], [-.3, .2], [.1, -.2], [.8, .55], [.25, .6], [.8, .55], [.85, 0]], // arrow
  ];
  let doodles = [];
  function doodle() {
    const size = .1 + Math.random() * .08, turn = (Math.random() - .5) * .7;
    doodles.push({ line: DOODLES[Math.random() * DOODLES.length | 0], at: 0, size, turn, c: INKS[Math.random() * INKS.length | 0],
      x: .14 + Math.random() * .72, y: Math.random() < .5 ? .2 + Math.random() * .12 : .72 + Math.random() * .12 });
  }
  function scribble(d, dt) {
    const parts = d.line.length - 1, to = Math.min(parts, d.at + dt * parts * 3), cos = Math.cos(d.turn) * d.size, sin = Math.sin(d.turn) * d.size;
    for (let k = d.at; k < to; k += .07) {
      const i = Math.floor(k), f = k - i, [ax, ay] = d.line[i], [bx, by] = d.line[i + 1], x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
      const X = d.x + (x * cos - y * sin) * H / W, Y = d.y + x * sin + y * cos;
      dot(X, Y, .022, d.c, .7); puff(X, Y, .022, d.c, 3);
    }
    d.at = to;
    return to < parts;
  }

  let sparkle = 1, clear = 0, open = false, flow = 0, glitch = 0, last = 0, look = [0, 0];
  function use(prog, to, textures, numbers) {
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, W, H);
    textures.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u(name), i); });
    for (const k in numbers) { const n = numbers[k]; if (n.length) gl.uniform2f(prog.u(k), n[0], n[1]); else gl.uniform1f(prog.u(k), n); }
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const a = prog.a('p'); if (a >= 0) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  }

  function stamp(to, data) {
    gl.useProgram(P.spray.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    const a = P.spray.a('dot_'), b = P.spray.a('ink');
    gl.enableVertexAttribArray(a); gl.enableVertexAttribArray(b);
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(b, 4, gl.FLOAT, false, 32, 16);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.drawArrays(gl.POINTS, 0, data.length / 8);
    gl.disableVertexAttribArray(a); gl.disableVertexAttribArray(b); gl.disable(gl.BLEND);
  }
  function draw(t, dt, sound, mode, aim) { // mode: { glitch, glitter }, each true or false
    const now = performance.now(); pace.tick((now - last) / 1000); last = now;
    if (air) air.ease(pace.level > 2);
    fit();
    const { bass, mid, high, kick, beat, on } = sound;
    clear = Math.min(1, Math.max(0, clear + (open ? dt : -dt) * .8));
    flow += dt * (.35 + bass * 1.1 + mid * .5);
    look[0] += (aim[0] - look[0]) * .06; look[1] += (aim[1] - look[1]) * .06;
    if (beat) { if (Math.random() < .55) doodle(); else splat(); if (Math.random() < .55) glitch = 1; }
    glitch = mode.glitch ? Math.max(on ? 0 : .12, glitch * (1 - dt * 4.5)) : 0;
    sparkle += ((mode.glitter ? 1 : 0) - sparkle) * Math.min(1, dt * 6);
    if (air && beat && mode.glitter) air.burst();
    cans.forEach((c) => {
      const speed = .5 + mid * 1.7; c.a += dt * speed;
      const x = .5 + .44 * Math.sin(c.a * (.9 + c.i * .23) + c.i * 2), y = .54 + .36 * Math.sin(c.a * (1.27 - c.i * .17) + c.i);
      if (beat && Math.random() < .3) c.ink = Math.random() * INKS.length | 0;
      const push = on ? mid : .22, steps = 4;
      for (let k = 1; k <= steps; k++) if (push > .2) puff(c.x + (x - c.x) * k / steps, c.y + (y - c.y) * k / steps, .03 + push * .05, INKS[c.ink], 9);
      c.x = x; c.y = y;
    });
    doodles = doodles.filter((d) => scribble(d, dt));
    drips = drips.filter((d) => (d.left -= dt) > 0);
    drips.forEach((d) => { for (let k = 0; k < 3; k++) { d.y -= d.v * dt / 3; dot(d.x, d.y, (d.own ? .004 : .006) + .004 * d.left, d.c, .85, d.own ? own : list); } });

    const layer = (from, dots, push, keep) => { // fade what was there, then add this frame's dots
      gl.disable(gl.BLEND);
      use(P.fade, spare, [['paint', from.t]], { t, push, keep });
      const to = spare; spare = from;
      if (dots.length) stamp(to, dots);
      return to;
    };
    paint = layer(paint, list, .0015 + .009 * bass, .9945); list = [];
    mine = layer(mine, own, 0, .9988); own = [];
    force += ((hold ? 1 : 0) - force) * (hold ? .25 : .06);
    const flakes = air && sparkle > .01 ? air.draw(W, H, t, dt, sound, look) : null;
    use(P.scene, scene, [['paint', paint.t], ['tag', tag], ['mine', mine.t], ...(flakes ? [['far', flakes.far], ['near_', flakes.near], ['glow', flakes.glow]] : [])], { deep: flakes ? 1 : 0, size: [W, H], look, hand, force, t, bass, mid, high, kick, flow, clear: clear * clear * (3 - 2 * clear), sparkle });
    use(P.lens, null, [['scene', scene.t]], { size: [W, H], hand, force, t, bass, glitch });
  }

  // --- The visitor's can ---
  let hold = false, hand = [.5, .5], force = 0, ink = 0;
  const under = (x, y) => { // the lens bends the picture, so undo that to land right under the pointer
    const dx = x - .5, dy = y - .5, r = (dx * Math.min(W / H, 1.6)) ** 2 + dy * dy, k = .9 + .19 * r;
    return [.5 + dx * k, .5 + dy * k];
  };
  function spray(x, y, burst) {
    const [X, Y] = under(x, y), a = INKS[Math.floor(ink) % 5], b = INKS[(Math.floor(ink) + 1) % 5], f = ink % 1;
    const c = a.map((v, i) => v + (b[i] - v) * f), size = burst ? .045 : .021;
    ink += .006; // the colour drifts as you go
    dot(X, Y, size, c, .6, own); dot(X, Y, size * .6, c, .9, own);
    for (let i = 0; i < (burst ? 70 : 12); i++) {
      const n = Math.random() * 6.283, d = size * (.4 + Math.random() * (burst ? .9 : .55));
      dot(X + Math.cos(n) * d * H / W, Y + Math.sin(n) * d, .002 + Math.random() * .004, c, .9, own);
    }
    if (air && sparkle > .5) air.toss(X, Y, c, burst ? 70 : 1 + Math.round(Math.random()));
    if (Math.random() < (burst ? 1 : .045)) for (let i = 0; i < (burst ? 4 : 1); i++) drips.push({ own: true, x: X + (Math.random() - .5) * size * .7 * H / W, y: Y, v: .1 + Math.random() * .2, left: .7 + Math.random() * 1.3, c });
  }

  return {
    draw, write,
    open(yes) { open = yes; }, // let a video behind the canvas show through
    down(x, y) { hold = true; hand = [x, y]; ink = Math.floor(ink) + 1; spray(x, y, true); },
    move(x, y) { hand = [x, y]; spray(x, y); },
    up() { hold = false; },
  };
};
