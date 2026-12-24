export const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`;

/** Pass one: the light field, the payroll tape, and the fluted glass that seals it. Distances are CSS pixels, y up. */
export const SCENE = `#version 300 es
precision highp float;
uniform vec2 size; uniform float ratio, clock, split, rib, day; uniform vec4 band; // center y, text height, tape width, scroll
uniform sampler2D tape;
out vec4 color;
const vec3 GRAPHITE = vec3(.075, .083, .09), PALE = vec3(.91, .933, .941), VOLT = vec3(.965, .94, .14), AMBER = vec3(1., .66, .08), EMBER = vec3(1., .36, .17), ICE = vec3(.69, .87, .96), DEEP = vec3(.3, .63, .83);
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 field(vec2 p) {
  vec2 uv = p / size;
  float wave = sin(uv.x * 3.3 + clock * .21) + .55 * sin(uv.x * 6.1 - clock * .16 + uv.y * 2.4) + .3 * sin(uv.x * 11. + clock * .12);
  float h = uv.y - .42 * pow(abs(uv.x - .5), 2.) - .022 * wave;
  float top = (band.x + band.y * .62) / size.y;
  float lit = 1. - smoothstep(top - .05, top + .13, h);
  float open = 1. - smoothstep(-.13, .13, uv.x - split / size.x + .03 * sin(uv.y * 7. + clock * .3));
  vec3 warm = mix(AMBER, VOLT, smoothstep(.0, .34, uv.x + .06 * wave));
  warm = mix(EMBER, warm, smoothstep(-.02, .3, uv.x * .75 + uv.y * .8 + .03 * wave));
  vec3 cool = mix(ICE, DEEP, smoothstep(.62, 1.12, uv.x + .25 * (.3 - uv.y) + .05 * wave));
  vec3 hue = mix(cool, warm, open);
  vec3 page = mix(GRAPHITE, PALE, day);
  vec3 c = mix(page, mix(hue * hue * .34 + .02, mix(PALE, hue, .4), day), smoothstep(0., .42, lit));
  c = mix(c, hue, smoothstep(.24, .86, lit));
  return mix(c, mix(hue, vec3(1.), .42), smoothstep(.93, 1., lit) * smoothstep(.16, -.12, uv.y));
}
float ink(vec2 p) {
  float v = (band.x - p.y) / band.y + .5;
  if (v < 0. || v > 1.) return 0.;
  return texture(tape, vec2((p.x + band.w) / band.z, v)).r;
}
void main() {
  vec2 p = gl_FragCoord.xy / ratio;
  vec3 c; float x = p.x - split;
  if (x < 0.) {
    c = field(p);
    c *= 1. - .2 * exp(x / 9.) * smoothstep(.1, .5, dot(c, vec3(.33)));
    c = mix(c, vec3(.075, .083, .09), ink(p) * .97);
  } else {
    float id = floor(x / rib), u = fract(x / rib) * 2. - 1.;
    float bend = u * abs(u);
    vec2 q = vec2(split + (id + .5) * rib + bend * rib * 2.6, p.y + 26. * u * u);
    c = field(q);
    float glow = smoothstep(.12, .6, dot(c, vec3(.33)));
    // Every rib melts one thin column of the figure into a single bar, so no shape survives.
    float seal = 0., column = split + (id + .5) * rib + u * rib * .16;
    for (int i = 0; i < 9; i++) seal += ink(vec2(column, band.x + (float(i) - 5.6) / 9. * band.y * .82));
    float tall = band.y * (.17 + .25 * hash(id + 9.)), off = abs(p.y - band.x + band.y * .1);
    seal = smoothstep(.04, .3, seal / 9.) * (1. - smoothstep(tall - 1., tall + 1., off)) * (1. - smoothstep(.5, .72, abs(u + .08)));
    c = mix(c, vec3(.09, .17, .23), seal * .9);
    float seam = pow(abs(u), 7.);
    c *= 1. - .3 * seam;
    c += (.03 + .2 * glow) * exp(-pow((u + .52) / .15, 2.)) + (.02 + .08 * glow) * exp(-pow((u - .66) / .1, 2.));
    c += (.12 + .75 * glow) * exp(-pow((x - 1.5) / 1.6, 2.));
  }
  color = vec4(c + (grain(gl_FragCoord.xy + fract(clock) * 61.) - .5) * .04, 1.);
}`;

/**
 * Pass two: glass controls that bend the scene behind them.
 * The lens is adapted from refract-rain-glass (nickthelegend/nick-skills, MIT licence).
 */
export const LENS = `#version 300 es
precision highp float;
uniform vec2 size; uniform float ratio, press; uniform vec4 lens[2]; uniform sampler2D scene; // lens: centre, half size
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / ratio / size, px = uv * size;
  vec3 c = texture(scene, uv).rgb;
  for (int i = 0; i < 2; i++) {
    vec4 box = lens[i]; vec2 at = px - box.xy;
    float radius = min(box.z, box.w);
    if (radius < 1.) continue;
    vec2 spine = max(box.zw - radius, vec2(0.)), edge = at - clamp(at, -spine, spine);
    float d = length(edge), inset = radius - d;
    if (inset <= -14.) continue;
    if (inset <= 0.) { c *= 1. - .16 * exp(inset / 4.); continue; }
    float lip = clamp(radius * .62, 8., 18.), shoulder = clamp(1. - inset / lip, 0., 1.);
    float slope = shoulder * shoulder * (2.3 - 1.31 * shoulder);
    vec2 outward = edge / max(d, .0001);
    vec3 normal = normalize(vec3(outward * slope - (i == 0 ? at / radius * .3 * press : vec2(0.)), sqrt(max(.02, 1. - slope * slope))));
    vec3 ray = refract(vec3(0., 0., -1.), normal, 1. / 1.46);
    float cover = smoothstep(0., 1., inset);
    vec2 bend = lip * 2.3 * ray.xy / max(.15, -ray.z) * cover;
    vec2 q = clamp((px + bend) / size, 0., 1.), split = bend / size * .09;
    vec3 g = vec3(texture(scene, clamp(q + split, 0., 1.)).r, texture(scene, q).g, texture(scene, clamp(q - split, 0., 1.)).b);
    vec2 sun = normalize(vec2(-.56, .83));
    float facing = dot(outward, sun);
    float rim = exp(-pow((inset - 1.4) / 1., 2.)), inner = exp(-pow((inset - 3.4) / 1.7, 2.));
    g = mix(g, vec3(1.), .07);
    g *= 1. - .16 * inner * max(0., -facing);
    g += rim * (.16 + .6 * pow(max(0., facing), 2.) + .34 * pow(max(0., -facing), 4.)) + inner * .1 * max(0., facing);
    c = mix(c, g, cover);
  }
  color = vec4(c, 1.);
}`;
