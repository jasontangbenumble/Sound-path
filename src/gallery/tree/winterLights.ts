import * as THREE from 'three'

const TAU = 2 * Math.PI

// Seeded so a remounted tree still has the same branches, lights and ornament positions.
function seeded() {
  let n = 12625
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

export function createWinterLights() {
  const random = seeded()
  const uniforms = {
    time: { value: 0 }, spread: { value: 0 }, dim: { value: 1 },
    pixels: { value: 900 }, aspect: { value: 1 }, fit: { value: 1 },
    origin: { value: new THREE.Vector2() }, heightFit: { value: 1 },
  }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 v;
      void main(){ v = position.xy; gl_Position = vec4(v, 1., 1.); }`,
    fragmentShader: `
      varying vec2 v;
      uniform float dim, aspect, spread, fit, heightFit;
      uniform vec2 origin;
      void main(){
        vec2 p=vec2(v.x*aspect, v.y)-origin;
        float center = exp(-2.1*length(p-vec2(0.,.06)));
        vec3 c = vec3(.009,.005,.005) + vec3(.062,.026,.009)*center;
        c += vec3(.011,.0035,.001)*(1.-smoothstep(0.,1.,v.y+.35));
        c += vec3(.026,.010,.003)*exp(-9.*length(p-vec2(0.,.68*heightFit)));
        vec2 base = (p/vec2(fit,heightFit)+vec2(0.,.69))*vec2(1.,6.);
        float r=length(base);
        c += (1.-spread)*vec3(.064,.021,.003)*exp(-4.0*r*r);
        c *= (1.-.52*smoothstep(.48,1.5,length(v)))*dim;
        gl_FragColor=vec4(c,1.);
      }`,
  }))
  sky.frustumCulled = false
  sky.renderOrder = -100

  // Far field snow, drifting fireflies and out-of-focus foreground lights.
  const flakes = new Float32Array(1450 * 3)
  for (let i = 0; i < flakes.length; i++) flakes[i] = random()
  const frost = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakes, 3)),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float time, pixels, aspect;
        varying float seed, strength;
        void main(){
          seed=position.z;
          float t=time*(.009+.029*seed);
          float y=1.-2.*fract(position.y+t);
          float x=position.x*2.-1.+.034*sin(3.*t+79.*seed);
          gl_Position=vec4(x,y,.9999,1.);
          float bokeh=step(.962,seed);
          float size=mix(2.+7.*pow(seed,3.),14.+44.*fract(seed*187.),bokeh);
          gl_PointSize=max(1.4,size*pixels/890.);
          strength=(.36+.2*sin(1.4*time+seed*351.)) * mix(.90,.068,bokeh);
        }`,
      fragmentShader: `
        uniform float dim;
        varying float seed, strength;
        void main(){
          float r=2.*length(gl_PointCoord-.5);
          vec3 tint = (fract(seed*67.)>.66 && seed<.96) ? vec3(1.,.94,.82) : vec3(1.,.55,.18);
          float a=seed>.962 ? (1.-smoothstep(.66,1.,r)) : exp(-5.*r*r);
          gl_FragColor=vec4(tint,a*strength*dim);
        }`,
    }),
  )
  frost.frustumCulled = false
  frost.renderOrder = -5

  const tree = new THREE.Group()
  const positions: number[] = [], scattered: number[] = [], shades: number[] = [], props: number[] = []
  const angularStep = 2.399963
  // Kinds: foliage, fairy lights, running gold wire, glass ornaments, floor glints.
  function add(kind: number, r: number, y: number, a: number, color: number, size: number, phase = random()) {
    const hue = new THREE.Color(color)
    positions.push(Math.sin(a) * r, y, Math.cos(a) * r)
    shades.push(hue.r, hue.g, hue.b)
    props.push(kind, size, phase)
    const h = 2 * random() - 1
    const theta = Math.floor(random() * 5) * TAU / 5 + r * 1.9 + random() * .86
    const rad = (1.2 + random() * 4.9) * Math.sqrt(1 - h * h)
    scattered.push(rad * Math.sin(theta), h * 3.6, rad * Math.cos(theta))
  }
  const amber = [0xffcc65, 0xffe3a6, 0xffac43, 0xfff3cb, 0xf85632, 0x60d4a3]
  const pine = [0x24865a, 0x478653, 0x2ea684, 0x86a44e, 0x30875b]
  // Layered boughs. Needles cluster near branch tips, with a little upward curl.
  for (let i = 0; i < 13500; i++) {
    const tier = Math.floor(Math.sqrt(random()) * 12)
    const t = (tier + 1) / 12
    const reach = .17 + Math.sqrt(random()) * .85
    const a = Math.floor(random() * (12 + tier * 2)) * TAU / (12 + tier * 2) + tier * angularStep
      + (.5 - random()) * .24 + .34 * reach
    const r = (t * 2.02 + .04) * reach
    const y = 2.78 - t * 5.21 + (.5 - reach) * .68 + random() * .32
    add(0, r, y, a, pine[i % pine.length], 3 + random() * 9)
  }
  for (let i = 0; i < 4100; i++) {
    const t = Math.pow(random(), .69)
    const a = t * TAU * 18 + (random() - .5) * 1.32
    const r = (.04 + 2.08 * t) * (.56 + .49 * Math.sqrt(random()))
    const index = random() < .23 ? 4 + i % 2 : i % 4
    add(1, r, 2.68 - t * 5.22 + .16 * Math.sin(4 * a), a, amber[index], 3.5 + random() ** 3 * 21)
  }
  for (let i = 0; i < 100; i++) {
    const t = .15 + .85 * Math.sqrt(i / 100)
    add(3, .1 + t * 2.05, 2.66 - t * 5.17, i * angularStep,
      [0xca2716, 0xfab23f, 0xffcf80, 0x1d7951, 0xbc2518][i % 5], 9 + random() * 14)
  }
  // Three luminous strands wind around the cone. Phase runs continuously along the wire.
  for (let i = 0; i < 3200; i++) {
    const t = i / 3200
    const a = -t * TAU * 4.7 + .46
    for (let j = 0; j < 3; j++) {
      const dy = j ? j * .048 * (1.2 + Math.sin(a * 1.6)) : 0
      add(2, .12 + t * 2.2 + j * .026, 2.56 - t * 5.09 + dy, a,
        j === 0 ? 0xffb430 : 0xffda84, j === 0 ? 10 : 5, t)
    }
  }
  for (let i = 0; i < 1600; i++) {
    const radius = random() ** 2 * 2.45 + .65
    add(4, radius, -2.89 + random() * .08, random() * TAU, 0xffbd5b, 2 + random() * 8)
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, data] of Object.entries({position: positions, target: scattered, tint: shades, attr: props})) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3))
  }
  const lights = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 target, tint, attr;
      uniform float spread, time, pixels, fit, aspect;
      varying vec3 col;
      varying float kind, pulse;
      void main(){
        kind = attr.x;
        float seed = attr.z;
        float m = smoothstep(0.,1.,spread);
        vec3 to = target;
        to.xz *= clamp(aspect*.63,.68,1.15);
        to.y += .18*sin(time*.56+seed*20.);
        vec3 pt = mix(position,to,m);
        vec4 mv = modelViewMatrix*vec4(pt,1.);
        gl_Position=projectionMatrix*mv;
        pulse = .72+.28*sin(time*(.9+seed*1.3)+seed*971.);
        float depth = 13./-mv.z;
        float size = attr.y*mix(fit, max(fit,.75),m)*pixels/890.*depth;
        gl_PointSize=max(1.35, size);
        col=tint*mix(.22,1.,smoothstep(.78,1.06,depth));
        if (kind == 2.) {
          col *= (.35+1.8*pow(.5+.5*sin(seed*94.+time*2.4),6.))*(1.-.87*m);
          pulse=1.;
        }
        if (kind == 0.) col *= mix(.22,.06,m);
        if (kind == 4.) col *= .53;
      }`,
    fragmentShader: `
      uniform float dim;
      varying vec3 col;
      varying float kind, pulse;
      void main(){
        vec2 p=(gl_PointCoord-.5)*2.;
        float r=length(p);
        if(r>1.) discard;
        float center=exp(-45.*r*r);
        float halo=exp(-4.*r*r);
        vec3 c;
        if(kind==3.) {
          float z=sqrt(max(0.,1.-r*r));
          float spec=pow(max(0.,dot(vec3(p,z),normalize(vec3(-.45,-.57,.68)))),24.);
          c=(col*(.19+.76*z-.26*p.y+.42*pow(r,8.))+vec3(2.,1.65,1.25)*spec)*(1.-smoothstep(.86,1.,r));
        } else if(kind==0.) {
          c=col*(.46*halo+center);
        } else {
          float star=pow(max(0.,1.-abs(p.x*p.y)*24.),4.)*(1.-r);
          c=col*(3.*center+.17*halo+.34*star)*pulse*pulse;
        }
        gl_FragColor=vec4(c*dim,1.);
      }`,
  }))
  lights.frustumCulled = false
  tree.add(lights)

  // Two pyramidal faces per ray, with different gold facets on front and back.
  const vertices: number[] = [], facets: number[] = []
  function tip(i: number) {
    const a = Math.PI / 2 + i * Math.PI / 5
    const r = i % 2 ? .168 : .392
    return [Math.cos(a) * r, Math.sin(a) * r, 0]
  }
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      vertices.push(0, 0, .15 * side, ...tip(i), ...tip(i + 1))
      const bright = i % 2 === 0
      facets.push(3.7, 1.8, .68, ...(bright ? [4, 2.2, .62] : [.72, .19, .01]), ...(bright ? [2.6, 1.3, .22] : [1.3, .46, .02]))
    }
  }
  const crystal = new THREE.BufferGeometry()
  crystal.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  crystal.setAttribute('color', new THREE.Float32BufferAttribute(facets, 3))
  const star = new THREE.Mesh(crystal, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: `varying vec2 p;
      void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time, dim;
      void main(){
        float r=length(p);
        float rays=pow(abs(cos(6.*atan(p.y,p.x)+time*.28)),18.);
        float glow=exp(-5.*r)*(.54+.35*rays)+.3*rays*pow(max(0.,1.-r),4.);
        gl_FragColor=vec4(vec3(1.,.46,.085)*glow*dim,1.);
      }`,
  }))
  flare.position.z = -.04
  star.add(flare)
  star.position.y = 3.015
  return { sky, frost, tree, star, uniforms }
}
