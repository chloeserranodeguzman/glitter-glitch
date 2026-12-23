// The glitter in the air: real flakes in 3D, drawn by three.js into the canvas visuals.js already uses.
// draw() gives back three pictures: the flakes behind the tag, the ones in front, and the glow of the brightest.
// Returns null when three.js or WebGL 2 is missing, and visuals.js then draws its flat glitter instead.
const Air = (gl, canvas) => {
  if (typeof Three === 'undefined' || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return null;
  const T = Three, small = matchMedia('(pointer: coarse)').matches;
  const DRIFT = small ? 1000 : 2600, THROWN = small ? 500 : 1400, COUNT = DRIFT + THROWN;
  const TALL = 4.663; // how much of the world fits the height of the screen where the tag is, 5 away from the camera

  const VERTEX = `precision highp float;
    uniform mat4 viewMatrix,projectionMatrix;uniform float t,travel,side,wide,aperture,pixel,room;
    in vec2 position;in vec3 start,speed,ink;in vec4 seed;in vec2 born; // born: when, and for how long. 0 long means it drifts forever
    out vec2 at;out vec3 colour,normal_,eye;out float soft,fade,sharp;
    void main(){
      vec3 p;fade=1.;
      if(born.y>0.){ // thrown: a push that the air slows down, then it falls
        float age=t-born.x,k=1.3,e=(1.-exp(-k*age))/k;
        p=start+speed*e;p.y-=1.7*(age-e)/k;
        fade=age<0.?0.:smoothstep(0.,.05,age)*(1.-smoothstep(born.y*.6,born.y,age));
      }else{
        p=start;p.z=mod(p.z+travel+7.,11.4)-7.;
        p.y=mod(p.y-t*(.05+.1*seed.x)+room,room*2.)-room;
        p.xy+=vec2(sin(t*.5+seed.x*40.),cos(t*.4+seed.y*40.))*.18;
        fade=smoothstep(-7.,-5.,p.z);
      }
      vec4 view=viewMatrix*vec4(p,1.);float deep=-view.z;
      fade*=smoothstep(.35,1.,deep);
      if((p.z>0.?1.:-1.)*side<0.||fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      // Tumble around its own axis
      vec3 axis=normalize(seed.xyz-.5+.001);float a=t*(1.+seed.w*3.4)+seed.x*60.,c=cos(a),s=sin(a),o=1.-c;
      mat3 turn=mat3(o*axis.x*axis.x+c,o*axis.x*axis.y+axis.z*s,o*axis.z*axis.x-axis.y*s,
        o*axis.x*axis.y-axis.z*s,o*axis.y*axis.y+c,o*axis.y*axis.z+axis.x*s,
        o*axis.z*axis.x+axis.y*s,o*axis.y*axis.z-axis.x*s,o*axis.z*axis.z+c);
      normal_=turn*vec3(0.,0.,1.);eye=normalize(-view.xyz);
      // Focus: sharp at the tag, soft discs closer and further away
      float size=.013+.027*seed.w*seed.w*seed.w,blur=aperture*abs(deep-5.)/5.,least=pixel*deep;
      soft=smoothstep(.4,1.6,blur/size);
      float r=max(size+blur,least);
      sharp=clamp(size*size/(r*r)*2.4,.05,1.);
      vec3 corner=mix(turn*vec3(position,0.),vec3(position,0.),soft)*r;
      at=position;colour=ink;
      gl_Position=projectionMatrix*(view+vec4(corner,0.));
    }`;
  const FRAGMENT = `precision highp float;
    uniform float high,glow;in vec2 at;in vec3 colour,normal_,eye;in float soft,fade,sharp;out vec4 result;
    float lamp(vec3 r,vec3 l,float k){return pow(max(dot(r,normalize(l)),0.),k);}
    void main(){
      vec2 q=abs(at);float hex=max(q.x*.866+q.y*.5,q.y),disc=length(at),edge=mix(hex*1.12,disc,soft);
      float w=fwidth(edge)+.02+.12*soft,shape=1.-smoothstep(1.-w*1.5,1.,edge);
      if(shape<=0.)discard;
      vec3 n=normalize(normal_);if(dot(n,eye)<0.)n=-n;
      vec3 r=reflect(-eye,n);
      // Three lamps to catch. A flake flashes only while it faces one
      float flash=lamp(r,vec3(.5,.8,.6),22.)+lamp(r,vec3(-.8,.3,.5),22.)+.7*lamp(r,vec3(.1,-.6,.8),16.);
      vec3 foil=mix(colour,colour.gbr,.3*(.5+.5*sin(r.x*5.+r.y*4.)));
      vec3 c=foil*(.42+.5*n.z*n.z)+mix(foil,vec3(1.),.65)*flash*(2.4+2.4*high);
      float a=shape*fade*sharp*mix(1.,.75+.35*smoothstep(.55,.95,disc),soft);
      result=glow>.5?vec4(mix(foil,vec3(1.),.25)*flash*(5.+5.*high)*a,1.):vec4(c*a,min(a,1.));
    }`;

  let renderer, far, near, hot, blur;
  try {
    renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false });
    renderer.setClearColor(0, 0);
    const kind = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? T.HalfFloatType : T.UnsignedByteType;
    [far, near, hot] = [0, 1, 2].map(() => new T.WebGLRenderTarget(2, 2, { type: kind, depthBuffer: false }));
    blur = new T.MipmapBlurPass(); blur.levels = 6; blur.radius = .72; blur.initialize(renderer, true, kind);
  } catch (e) { return null; }

  const INKS = [[1, .25, .6], [.72, 1, .22], [.2, .9, 1], [.66, .42, 1], [1, .85, .2], [1, .95, 1]];
  const shape = new T.InstancedBufferGeometry(), data = {};
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  Object.entries({ start: 3, speed: 3, ink: 3, seed: 4, born: 2 }).forEach(([name, n]) => {
    data[name] = new T.InstancedBufferAttribute(new Float32Array(COUNT * n), n).setUsage(T.DynamicDrawUsage);
    shape.setAttribute(name, data[name]);
  });
  // Thrown flakes come first, so a slow device can stop drawing the last of the drifting ones
  const ROOM = 5;
  for (let i = 0; i < COUNT; i++) {
    const close = Math.random() < .4, r = Math.random;
    data.seed.setXYZW(i, r(), r(), r(), r());
    data.ink.setXYZ(i, ...INKS[r() * INKS.length | 0]);
    data.start.setXYZ(i, (r() - .5) * (close ? 8 : 20), (r() - .5) * ROOM * 2, r() * 11.4 - 7);
    data.born.setXY(i, -99, i < THROWN ? .01 : 0);
  }

  const u = Object.fromEntries(['t', 'travel', 'side', 'wide', 'aperture', 'pixel', 'room', 'high', 'glow'].map((k) => [k, { value: 0 }]));
  u.room.value = ROOM;
  const paint = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
  const shine = paint.clone(); shine.uniforms = { ...u, glow: { value: 1 }, side: { value: 0 } }; shine.blendDst = shine.blendDstAlpha = T.OneFactor; // side 0 draws both
  const mesh = new T.Mesh(shape, paint); mesh.frustumCulled = false;
  const world = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, .1, 30); world.add(mesh);

  let next = 0, travel = 0, wide = 1, now = 0, easy = false, changed = false;
  function toss(x, y, z, vx, vy, vz, c, life) {
    data.start.setXYZ(next, x, y, z); data.speed.setXYZ(next, vx, vy, vz); data.ink.setXYZ(next, ...c); data.born.setXY(next, now, life);
    next = (next + 1) % THROWN; changed = true;
  }
  const raw = (target) => renderer.properties.get(target.texture).__webglTexture;

  return {
    // A kick: a handful thrown from around the tag towards the camera
    burst() {
      for (let i = 0; i < (easy || small ? 50 : 150); i++) {
        const a = Math.random() * 6.283, d = Math.sqrt(Math.random()), x = Math.cos(a) * d * Math.min(2.6, wide * 2), y = Math.sin(a) * d * 1.3;
        toss(x, y, Math.random() * .4, x * (.4 + Math.random()), y * (.6 + Math.random()) + 1.1, 1.5 + Math.random() * 6, INKS[Math.random() * INKS.length | 0], 1.2 + Math.random() * 1.3);
      }
    },
    // The visitor's can: x and y go from 0 to 1 across the screen
    toss(x, y, c, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = .3 + Math.random() * 1.6;
        toss((x - .5) * TALL * wide, (y - .5) * TALL, .1, Math.cos(a) * v, Math.sin(a) * v + .7, .5 + Math.random() * 4, c, .9 + Math.random() * 1.2);
      }
    },
    ease() { easy = true; }, // the device is struggling: fewer flakes, no focus blur
    get eased() { return easy; },
    draw(W, H, t, dt, { bass, high }, look) {
      renderer.resetState();
      if (near.width !== W || near.height !== H) {
        far.setSize(W, H); near.setSize(W, H);
        hot.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); blur.setSize(hot.width, hot.height);
      }
      now = t; wide = W / H; travel += dt * (.18 + 1.5 * bass);
      camera.aspect = wide; camera.position.set(-look[0] * .56, -look[1] * .56, 5); camera.updateProjectionMatrix();
      if (changed) { ['start', 'speed', 'ink', 'born'].forEach((k) => { data[k].clearUpdateRanges(); if (t > 0) data[k].addUpdateRange(0, THROWN * data[k].itemSize); data[k].needsUpdate = true; }); changed = false; }
      shape.instanceCount = easy ? THROWN + DRIFT * .6 | 0 : COUNT;
      Object.entries({ t, travel, wide, high, aperture: easy ? 0 : .05, pixel: 1.1 * TALL / 5 / H }).forEach(([k, v]) => { u[k].value = v; });
      const shot = (target, material, side) => { u.side.value = side; mesh.material = material; renderer.setRenderTarget(target); renderer.render(world, camera); };
      shot(far, paint, -1); shot(near, paint, 1); shot(hot, shine, 0);
      blur.render(renderer, hot, null);
      const out = { far: raw(far), near: raw(near), glow: renderer.properties.get(blur.texture).__webglTexture };
      renderer.setRenderTarget(null); renderer.resetState();
      return out;
    },
  };
};
