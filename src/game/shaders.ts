import * as THREE from 'three';

const registeredShaders = new Set<THREE.ShaderMaterial>();
let currentShaderTime = 0;

/**
 * Updates uTime across all currently tracked live attack shader materials.
 * Expired / disposed materials clean themselves up via their patched dispose().
 */
export function updateAllShaderTimes(t: number): void {
  currentShaderTime = t;
  for (const mat of registeredShaders) {
    if (mat.uniforms?.uTime) {
      mat.uniforms.uTime.value = t;
    }
  }
}

export function getRegisteredShaderCount(): number {
  return registeredShaders.size;
}

function trackShaderMaterial(mat: THREE.ShaderMaterial): THREE.ShaderMaterial {
  registeredShaders.add(mat);
  const origDispose = mat.dispose.bind(mat);
  mat.dispose = () => {
    registeredShaders.delete(mat);
    origDispose();
  };
  return mat;
}

const GLSL_NOISE_HELPERS = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }
`;

export function createFresnelPlasmaMaterial(
  coreHex: number,
  rimHex: number,
  opacity = 0.85,
  power = 2.2,
  additive = true
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uRimCol: { value: new THREE.Color(rimHex) },
        uOpacity: { value: opacity },
        uPower: { value: power },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uRimCol;
        uniform float uOpacity;
        uniform float uPower;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, uPower);
          float n = fbm3(vUv * 6.5 + vec2(uTime * 1.4, -uTime * 1.1));
          float bands = sin(vUv.y * 20.0 - uTime * 7.5 + vUv.x * 10.0 + n * 4.0) * 0.5 + 0.5;
          float rimMix = clamp(fresnel * 0.88 + bands * 0.25 + n * 0.18, 0.0, 1.0);
          vec3 col = mix(uCoreCol, uRimCol, rimMix);
          float alpha = uOpacity * clamp(fresnel * 0.92 + 0.16 + bands * 0.12, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
  );
}

/**
 * Animated volumetric magma/flame plasma material with convective FBM turbulence & white-hot edge corona.
 */
export function createFirePlasmaMaterial(
  hotHex = 0xfef08a,
  outerHex = 0xea580c,
  opacity = 0.92
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uHotCol: { value: new THREE.Color(hotHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float disp = sin(position.x * 6.0 + uTime * 8.0) * cos(position.y * 6.0 - uTime * 6.5) * 0.055;
          vec3 displaced = position + normal * disp;
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uHotCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 1.75);
          vec2 uvFlow = vUv * vec2(5.0, 6.0) + vec2(uTime * 0.85, -uTime * 2.1);
          float f = fbm3(uvFlow + fbm3(uvFlow * 1.4 - uTime));
          float heat = clamp(f * 0.78 + fresnel * 0.55, 0.0, 1.0);
          vec3 col = mix(uOuterCol, uHotCol, smoothstep(0.28, 0.88, heat));
          float alpha = uOpacity * clamp(0.45 + heat * 0.55, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Animated molten tectonic magma vein shader for fissure interiors, gauntlet seams, and impact cores.
 */
export function createTectonicMagmaVeinMaterial(
  coreHex = 0xfef08a,
  edgeHex = 0xc2410c,
  opacity = 0.96
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uEdgeCol: { value: new THREE.Color(edgeHex) },
        uHeat: { value: 1.0 },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float throb = sin(uv.x * 12.566 + uTime * 4.2) * cos(uv.y * 12.566 - uTime * 3.1) * 0.025 * uHeat;
          vec3 displaced = position + normal * throb;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uEdgeCol;
        uniform float uHeat;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float flow = fbm3(vec2(vUv.x * 5.0 + uTime * 0.75, vUv.y * 5.0 - uTime * 0.95));
          float ridge = pow(1.0 - abs(flow - 0.5) * 2.0, 2.2);
          float pulse = 0.85 + 0.15 * sin(uTime * 6.0 + vUv.y * 8.0);
          float intensity = clamp((0.35 + ridge * 0.95) * uHeat * pulse, 0.0, 1.35);
          vec3 col = mix(uEdgeCol * 0.55, uCoreCol, smoothstep(0.28, 1.05, intensity));
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
}

/**
 * Expanding subterranean seismic shockwave ring & fissure dust wave shader.
 */
export function createTectonicShockwaveMaterial(
  innerHex = 0xfde047,
  outerHex = 0xd97706,
  opacity = 0.85
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uInnerCol: { value: new THREE.Color(innerHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uInnerCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float n = fbm3(vec2(vUv.x * 10.0 + uTime * 2.2, vUv.y * 4.0 - uTime * 3.8));
          float edgeFade = sin(vUv.y * 3.14159);
          float crack = smoothstep(0.2, 0.9, n * 0.85 + edgeFade * 0.45);
          vec3 col = mix(uOuterCol, uInnerCol, smoothstep(0.45, 0.92, crack));
          float alpha = uOpacity * edgeFade * clamp(0.42 + n * 0.72, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Fresnel amber-gold runic armor aura shell for the Tectonic Titan gauntlets and monolith spires.
 */
export function createTectonicRunicArmorMaterial(
  baseHex = 0xd97706,
  veinHex = 0xfef08a,
  opacity = 0.6
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uBaseCol: { value: new THREE.Color(baseHex) },
        uVeinCol: { value: new THREE.Color(veinHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseCol;
        uniform vec3 uVeinCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 1.7);
          float band = smoothstep(0.45, 0.9, abs(sin(vUv.y * 16.0 - uTime * 3.5)));
          float noise = fbm3(vec2(vUv.x * 6.0, vUv.y * 6.0 - uTime * 1.4));
          float energy = clamp(rim * 0.9 + band * 0.35 * noise, 0.0, 1.1);
          vec3 col = mix(uBaseCol, uVeinCol, smoothstep(0.35, 0.92, energy));
          float alpha = uOpacity * clamp(energy, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}
/**
 * Animated caustic water shader with flowing cellular wave interference + specular edge fresnel.
 */
export function createWaterCausticMaterial(
  deepHex = 0x0369a1,
  crestHex = 0xe0f2fe,
  opacity = 0.88
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uCrestCol: { value: new THREE.Color(crestHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float ripple = sin(position.x * 7.0 + uTime * 5.0) * sin(position.z * 7.0 - uTime * 4.5) * 0.04;
          vec3 p = position + normal * ripple;
          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepCol;
        uniform vec3 uCrestCol;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 1.65);
          float w1 = vnoise(vUv * 8.0 + vec2(uTime * 1.4, uTime * 0.9));
          float w2 = vnoise(vUv * 12.0 - vec2(uTime * 1.1, -uTime * 1.6));
          float caustic = pow(1.0 - abs(w1 - w2) * 2.0, 2.2);
          float mixK = clamp(caustic * 0.65 + fresnel * 0.6, 0.0, 1.0);
          vec3 col = mix(uDeepCol, uCrestCol, mixK);
          float alpha = uOpacity * clamp(0.4 + mixK * 0.6, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Faceted glacial frost & prism crystal shader with sharp angular highlights.
 */
export function createIceCrystalMaterial(
  baseHex = 0x38bdf8,
  edgeHex = 0xf0f9ff,
  opacity = 0.9
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uBaseCol: { value: new THREE.Color(baseHex) },
        uEdgeCol: { value: new THREE.Color(edgeHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseCol;
        uniform vec3 uEdgeCol;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(vViewDir);
          float fresnel = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 1.5);
          float glint = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.4, 0.85, 0.35)))), 14.0);
          float shimmer = sin(vUv.y * 26.0 - uTime * 5.0 + vUv.x * 12.0) * 0.5 + 0.5;
          vec3 col = mix(uBaseCol, uEdgeCol, clamp(fresnel * 0.85 + glint * 0.9 + shimmer * 0.14, 0.0, 1.0));
          float alpha = uOpacity * clamp(0.48 + fresnel * 0.52 + glint * 0.25, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Swirling aerodynamic wind-shear ribbon/vortex shader.
 */
export function createWindShearMaterial(
  coreHex = 0xe0f2fe,
  edgeHex = 0x38bdf8,
  opacity = 0.78
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uEdgeCol: { value: new THREE.Color(edgeHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uEdgeCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edgeFade = sin(vUv.y * 3.14159);
          float streak1 = vnoise(vec2(vUv.x * 10.0 - uTime * 8.5, vUv.y * 3.0));
          float streak2 = sin(vUv.x * 38.0 - uTime * 16.0 + vUv.y * 12.0) * 0.5 + 0.5;
          float intensity = clamp(streak1 * 0.65 + streak2 * 0.45, 0.0, 1.0);
          vec3 col = mix(uEdgeCol, uCoreCol, smoothstep(0.35, 0.92, intensity));
          float alpha = uOpacity * edgeFade * smoothstep(0.18, 0.85, intensity);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Gravitational event-horizon void singularity shader with twisted violet accretion corona.
 */
export function createVoidSingularityMaterial(
  abyssHex = 0x04010c,
  haloHex = 0xc084fc,
  opacity = 0.95
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uAbyssCol: { value: new THREE.Color(abyssHex) },
        uHaloCol: { value: new THREE.Color(haloHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uAbyssCol;
        uniform vec3 uHaloCol;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 2.3);
          float swirl = fbm3(vec2(vUv.x * 8.0 + uTime * 2.4, vUv.y * 8.0 - uTime * 1.9));
          float photonRing = smoothstep(0.2, 0.7, rim) * (0.65 + 0.55 * swirl);
          vec3 col = mix(uAbyssCol, uHaloCol, clamp(photonRing, 0.0, 1.0));
          float alpha = uOpacity * clamp(0.86 * (1.0 - ndotv * 0.25) + photonRing * 0.4, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    })
  );
}

/**
 * Animated hexagonal arcane barrier shield shader with Fresnel rim + pulsing pulse grid + hit-flash.
 */
export function createHexShieldMaterial(
  baseHex = 0x38bdf8,
  rimHex = 0xe0f2fe,
  opacity = 0.52
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uBaseCol: { value: new THREE.Color(baseHex) },
        uRimCol: { value: new THREE.Color(rimHex) },
        uOpacity: { value: opacity },
        uHitFlash: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseCol;
        uniform vec3 uRimCol;
        uniform float uOpacity;
        uniform float uHitFlash;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;

        float hexDist(vec2 p) {
          p = abs(p);
          return max(dot(p, normalize(vec2(1.0, 1.73205))), p.x);
        }

        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 1.85);

          vec2 r = vec2(1.0, 1.73205);
          vec2 h = r * 0.5;
          vec2 uv = vUv * vec2(14.0, 7.0);
          vec2 a = mod(uv, r) - h;
          vec2 b = mod(uv - h, r) - h;
          vec2 gv = dot(a, a) < dot(b, b) ? a : b;
          float hd = hexDist(gv);
          float hexEdge = smoothstep(0.41, 0.49, hd);

          float scan = sin(vUv.y * 22.0 - uTime * 4.5) * 0.5 + 0.5;
          float mixVal = clamp(fresnel * 0.8 + hexEdge * 0.45 + uHitFlash * 0.7, 0.0, 1.0);
          vec3 col = mix(uBaseCol, uRimCol, mixVal);
          float alpha = uOpacity * clamp(fresnel * 0.9 + hexEdge * (0.35 + 0.3 * scan) + uHitFlash * 0.45, 0.08, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Volumetric scrolling energy beam shader with bright white core and animated outer plasma filaments.
 */
export function createEnergyBeamMaterial(
  innerHex: number,
  outerHex: number,
  opacity = 0.85
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uInnerCol: { value: new THREE.Color(innerHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uInnerCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float edge = pow(ndotv, 0.65);
          float flow = fbm3(vec2(vUv.x * 5.0 - uTime * 11.0, vUv.y * 8.0 + uTime * 3.0));
          float w1 = sin(vUv.y * 24.0 - uTime * 16.0 + vUv.x * 12.0) * 0.5 + 0.5;
          float w2 = sin(vUv.y * 14.0 - uTime * 10.5 - vUv.x * 18.0) * 0.5 + 0.5;
          float pulse = clamp(flow * 0.55 + w1 * 0.35 + w2 * 0.3, 0.0, 1.0);
          vec3 col = mix(uOuterCol, uInnerCol, clamp(edge * 0.65 + pulse * 0.45, 0.0, 1.0));
          float alpha = uOpacity * edge * (0.52 + 0.48 * pulse);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Multi-ring radial shockwave shader for crisp blast impacts and spell detonations.
 */
export function createShockRingMaterial(colorHex: number, opacity = 0.82): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCol: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCol;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float rays = 0.72 + 0.28 * sin(ang * 16.0 + uTime * 10.0);
          float outerRing = exp(-pow((r - 0.84) / 0.075, 2.0));
          float innerRing = exp(-pow((r - 0.62) / 0.09, 2.0)) * 0.6;
          float val = (outerRing + innerRing) * rays;
          vec3 col = mix(uCol, vec3(1.0), outerRing * 0.55);
          gl_FragColor = vec4(col, uOpacity * clamp(val, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * High-energy crackling electric plasma fin shader for jagged neon beam silhouettes
 * with incandescent white core spine and serrated lightning-like violet tendrils.
 */
export function createCracklingBeamFinMaterial(
  coreHex = 0xffffff,
  midHex = 0xf0abfc,
  outerHex = 0x9333ea,
  opacity = 0.96
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float d = abs(vUv.x - 0.5) * 2.0;
          float nFast = fbm3(vec2(vUv.y * 22.0 - uTime * 28.0, (vUv.x - 0.5) * 6.5));
          float ridge1 = 1.0 - abs(vnoise(vec2(vUv.y * 32.0 - uTime * 36.0, vUv.x * 11.0 + uTime * 4.5)) * 2.0 - 1.0);
          float ridge2 = 1.0 - abs(vnoise(vec2(vUv.y * 60.0 - uTime * 52.0, vUv.x * 19.0 - uTime * 7.5)) * 2.0 - 1.0);
          float crackle = pow(clamp(ridge1 * 0.62 + ridge2 * 0.5, 0.0, 1.0), 2.5);

          float coreWidth = 0.085 + 0.02 * sin(vUv.y * 42.0 - uTime * 36.0);
          float core = exp(-pow(d / coreWidth, 2.4));
          float sheath = exp(-pow(d / (0.22 + nFast * 0.1), 1.9));
          float flameMask = smoothstep(0.95, 0.22, d + 0.42 - nFast * 0.54 - crackle * 0.46);
          float outerMist = exp(-pow(d / 0.56, 1.7)) * 0.22;

          float muzzleFade = smoothstep(0.0, 0.035, vUv.y);
          float energy = clamp(core * 1.1 + sheath * 0.6 + flameMask * (0.38 + crackle * 0.95) + outerMist, 0.0, 1.15);
          vec3 plasmaCol = mix(uOuterCol, uMidCol, clamp(sheath * 0.65 + crackle * 0.72, 0.0, 1.0));
          vec3 col = mix(plasmaCol, uCoreCol, clamp(core * 1.1, 0.0, 1.0));
          float alpha = uOpacity * muzzleFade * clamp(energy, 0.0, 1.0) * smoothstep(1.0, 0.85, d);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Radial crackling impact star-burst shader with white-hot center, neon corona,
 * and sharp high-velocity outward energy splinters.
 */
export function createCracklingImpactBurstMaterial(
  coreHex = 0xffffff,
  midHex = 0xf0abfc,
  outerHex = 0x9333ea,
  opacity = 0.96
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);

          float coreOrb = exp(-pow(r / 0.21, 2.2));
          float corona = exp(-pow(r / 0.46, 1.7)) * 0.82;

          float rayA = pow(1.0 - abs(vnoise(vec2(ang * 8.0 + uTime * 5.0, r * 3.2 - uTime * 15.0)) * 2.0 - 1.0), 3.0);
          float rayB = pow(1.0 - abs(vnoise(vec2(ang * 16.0 - uTime * 8.5, r * 5.4 - uTime * 24.0)) * 2.0 - 1.0), 3.8);
          float splinters = smoothstep(0.98, 0.16, r) * (rayA * 0.65 + rayB * 1.15);

          float intensity = clamp(coreOrb * 1.3 + corona + splinters, 0.0, 1.3);
          vec3 col = mix(uOuterCol, uMidCol, clamp(corona + splinters * 0.75, 0.0, 1.0));
          col = mix(col, uCoreCol, clamp(coreOrb * 1.2 + splinters * coreOrb * 0.5, 0.0, 1.0));
          float alpha = uOpacity * clamp(intensity, 0.0, 1.0) * smoothstep(1.0, 0.82, r);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Custom animated swirling Fire Tornado vortex funnel shader.
 * Combines helical S-curve vertex sway & radial breathing with multi-octave
 * blackbody flame tongues, crisp dark-ash pockets, and strong edge fresnel.
 */
export function createFireTornadoFunnelMaterial(opts: {
  coreHex?: number;
  midHex?: number;
  outerHex?: number;
  ashHex?: number;
  opacity?: number;
  spinSpeed?: number;
  swayAmp?: number;
  twist?: number;
  additive?: boolean;
  bandMap?: THREE.Texture | null;
} = {}): THREE.ShaderMaterial {
  const {
    coreHex = 0xfff5c0,
    midHex = 0xff9b28,
    outerHex = 0xea3a08,
    ashHex = 0x2a0c05,
    opacity = 0.92,
    spinSpeed = 2.6,
    swayAmp = 0.22,
    twist = 3.2,
    additive = false,
    bandMap = null,
  } = opts;
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uAshCol: { value: new THREE.Color(ashHex) },
        uOpacity: { value: opacity },
        uSpinSpeed: { value: spinSpeed },
        uSwayAmp: { value: swayAmp },
        uTwist: { value: twist },
        uUseMap: { value: bandMap ? 1.0 : 0.0 },
        uMap: { value: bandMap },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSpinSpeed;
        uniform float uSwayAmp;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying float vH;
        void main() {
          vUv = uv;
          vH = uv.y;
          vec3 p = position;
          // Organic rising S-curve tornado whip sway
          float swayMask = smoothstep(0.0, 0.92, uv.y);
          float whipX = sin(uv.y * 5.2 - uTime * (2.4 + uSpinSpeed * 0.45)) * uSwayAmp * swayMask;
          float whipZ = cos(uv.y * 4.6 - uTime * (2.0 + uSpinSpeed * 0.4)) * uSwayAmp * swayMask;
          // Turbulent radial billowing pulse along spiral bands
          float billow = sin(uv.y * 13.0 - uTime * (6.2 + uSpinSpeed) + uv.x * 18.8495) * 0.055;
          float breath = cos(uv.y * 7.0 + uTime * 3.8 - uv.x * 12.566) * 0.04;
          vec3 radialDir = normalize(vec3(p.x, 0.0, p.z) + vec3(0.0001, 0.0, 0.0));
          p += radialDir * (billow + breath) * (0.35 + swayMask * 0.95);
          p.x += whipX;
          p.z += whipZ;

          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uOuterCol;
        uniform vec3 uAshCol;
        uniform float uOpacity;
        uniform float uSpinSpeed;
        uniform float uTwist;
        uniform float uUseMap;
        uniform sampler2D uMap;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying float vH;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 1.6);

          // Spiraling cylindrical coordinates wrapped seamlessly around u
          float spin = uTime * uSpinSpeed * 0.42;
          float rise = uTime * (0.95 + uSpinSpeed * 0.25);
          vec2 spiralUv = vec2(vUv.x + vH * uTwist * 0.35 - spin, vUv.y * 1.15 - rise);

          // Multi-octave swirling turbulence (seamless via trig harmonics on u)
          float ang = vUv.x * 6.2831853 + vH * uTwist - uTime * uSpinSpeed * 1.6;
          vec2 polarFlow = vec2(cos(ang), sin(ang)) * (1.2 + vH * 0.65);
          float n1 = fbm3(polarFlow * 1.8 + vec2(0.0, vH * 4.4 - rise * 3.1));
          float n2 = fbm3(polarFlow * 3.4 - vec2(uTime * 1.3, vH * 6.2 - rise * 4.6));
          float bands = sin(ang * 3.0 + n1 * 4.6) * 0.5 + 0.5;
          float tongues = smoothstep(0.18, 0.88, n1 * 0.62 + n2 * 0.48 + bands * 0.34);

          float mapBoost = 1.0;
          if (uUseMap > 0.5) {
            vec4 tex = texture2D(uMap, vec2(fract(spiralUv.x * 2.0), clamp(vH, 0.0, 1.0)));
            float texLuma = dot(tex.rgb, vec3(0.35, 0.45, 0.2));
            mapBoost = mix(0.62, 1.32, texLuma * tex.a);
          }

          float heat = clamp(tongues * mapBoost * 0.88 + fresnel * 0.38 - (1.0 - n1) * 0.14, 0.0, 1.0);
          // Intense core near base throat, cooling slightly into smoky orange crown at top
          float baseHeatBoost = (1.0 - smoothstep(0.0, 0.52, vH)) * 0.26;
          heat = clamp(heat + baseHeatBoost, 0.0, 1.0);

          vec3 col = mix(uAshCol, uOuterCol, smoothstep(0.14, 0.42, heat));
          col = mix(col, uMidCol, smoothstep(0.38, 0.7, heat));
          col = mix(col, uCoreCol, smoothstep(0.7, 0.96, heat));
          // Hot rim highlight so silhouette pops dramatically against sky & arena
          col += uMidCol * fresnel * 0.24 * smoothstep(0.18, 0.85, heat);

          // Crisp feathering at ground contact and billowing anvil top
          float vFade = smoothstep(0.0, 0.09, vH) * smoothstep(1.0, 0.82, vH);
          // Carve jagged smoky cutouts into the funnel body
          float cutout = smoothstep(0.12, 0.44, tongues * mapBoost + fresnel * 0.25);
          float alpha = uOpacity * vFade * cutout * (0.68 + fresnel * 0.32);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
  );
}

/**
 * Animated rushing flame ribbon shader for helical ribbons coiling up the Fire Tornado.
 */
export function createFireTornadoRibbonMaterial(
  coreHex = 0xfff5b8,
  outerHex = 0xff6212,
  opacity = 0.86
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edgeDist = abs(vUv.y - 0.5) * 2.0;
          float n = fbm3(vec2(vUv.x * 7.5 - uTime * 4.4, vUv.y * 4.0 + uTime * 1.2));
          float streak = pow(max(0.0, 1.0 - edgeDist * (1.08 - n * 0.48)), 1.7);
          float headTail = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float intensity = clamp(streak * (0.65 + n * 0.7), 0.0, 1.15);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.32, 0.88, intensity));
          float alpha = uOpacity * headTail * clamp(intensity, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Animated swirling ground vortex shader hugging the arena floor beneath the Fire Tornado.
 */
export function createFireTornadoGroundShaderMaterial(
  coreHex = 0xffe48a,
  outerHex = 0xff4e0a,
  opacity = 0.86
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = ang * 4.0 - r * 11.0 - uTime * 8.2;
          float arms = pow(sin(swirl) * 0.5 + 0.5, 2.2);
          float n = fbm3(vec2(cos(ang) * 2.4 + r * 3.0, sin(ang) * 2.4 - uTime * 2.1));
          float ring = exp(-pow((r - 0.58) / 0.2, 2.0)) * 0.85;
          float eye = exp(-pow(r / 0.28, 2.2)) * 1.1;
          float mask = smoothstep(1.0, 0.72, r) * (arms * (0.45 + n * 0.65) + ring * 0.6 + eye * 0.85);
          vec3 col = mix(uOuterCol, uCoreCol, clamp(eye * 0.9 + arms * 0.48 + ring * 0.35, 0.0, 1.0));
          float alpha = uOpacity * clamp(mask, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

/**
 * Custom animated Skylaunch updraft jet column shader.
 * Renders sky-cyan & radiant solar wind streams racing upward with helical shear displacement.
 */
export function createSkyLaunchColumnMaterial(opts: {
  coreHex?: number;
  skyHex?: number;
  deepHex?: number;
  opacity?: number;
  liftSpeed?: number;
  twist?: number;
  swayAmp?: number;
  streamMap?: THREE.Texture | null;
} = {}): THREE.ShaderMaterial {
  const {
    coreHex = 0xfef9c3,
    skyHex = 0x7dd3fc,
    deepHex = 0x0284c7,
    opacity = 0.86,
    liftSpeed = 3.2,
    twist = 2.8,
    swayAmp = 0.14,
    streamMap = null,
  } = opts;
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uSkyCol: { value: new THREE.Color(skyHex) },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uOpacity: { value: opacity },
        uLiftSpeed: { value: liftSpeed },
        uTwist: { value: twist },
        uSwayAmp: { value: swayAmp },
        uUseMap: { value: streamMap ? 1.0 : 0.0 },
        uMap: { value: streamMap },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uLiftSpeed;
        uniform float uSwayAmp;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying float vH;
        void main() {
          vUv = uv;
          vH = uv.y;
          vec3 p = position;
          // High-pressure upward air ripple pulsing from base throat to flared crown
          float pulse = sin(uv.y * 12.0 - uTime * (uLiftSpeed * 4.2) + uv.x * 12.56637) * 0.065;
          float flutter = cos(uv.y * 7.5 - uTime * 6.5 - uv.x * 18.8495) * 0.04;
          vec3 radialDir = normalize(vec3(p.x, 0.0, p.z) + vec3(0.0001, 0.0, 0.0));
          p += radialDir * (pulse + flutter) * (0.4 + smoothstep(0.0, 0.85, uv.y) * 0.9);
          // Crisp upward lift oscillation
          p.x += sin(uv.y * 4.2 - uTime * 4.8) * uSwayAmp * smoothstep(0.15, 0.95, uv.y);
          p.z += cos(uv.y * 4.2 - uTime * 4.4) * uSwayAmp * smoothstep(0.15, 0.95, uv.y);

          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uSkyCol;
        uniform vec3 uDeepCol;
        uniform float uOpacity;
        uniform float uLiftSpeed;
        uniform float uTwist;
        uniform float uUseMap;
        uniform sampler2D uMap;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying float vH;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 1.55);

          float ang = vUv.x * 6.2831853 - vH * uTwist - uTime * uLiftSpeed * 1.45;
          float rise = uTime * (1.25 + uLiftSpeed * 0.36);
          vec2 polarFlow = vec2(cos(ang), sin(ang)) * (1.35 + vH * 0.45);
          float n1 = fbm3(polarFlow * 2.0 + vec2(0.0, vH * 5.2 - rise * 3.8));
          float n2 = fbm3(polarFlow * 3.8 + vec2(uTime * 1.1, vH * 8.0 - rise * 5.4));
          float jets = pow(sin(ang * 4.0 + n1 * 3.6) * 0.5 + 0.5, 1.65);

          float mapBoost = 1.0;
          if (uUseMap > 0.5) {
            float spinU = fract(vUv.x * 2.0 - vH * uTwist * 0.25 - uTime * uLiftSpeed * 0.22);
            vec4 tex = texture2D(uMap, vec2(spinU, clamp(vH, 0.0, 1.0)));
            float texLuma = dot(tex.rgb, vec3(0.3, 0.4, 0.3));
            mapBoost = mix(0.55, 1.35, texLuma * tex.a);
          }

          float strength = clamp(jets * mapBoost * 0.8 + n2 * 0.32 + fresnel * 0.45, 0.0, 1.15);
          // Golden-white light lances brightest near base throat & edge ribs
          float solarLift = clamp((1.0 - smoothstep(0.0, 0.48, vH)) * 0.42 + pow(jets, 2.2) * 0.46 + fresnel * 0.35, 0.0, 1.0);

          vec3 col = mix(uDeepCol, uSkyCol, smoothstep(0.15, 0.65, strength));
          col = mix(col, uCoreCol, smoothstep(0.46, 0.96, solarLift * strength));
          col += uSkyCol * fresnel * 0.28;

          float vFade = smoothstep(0.0, 0.08, vH) * smoothstep(1.0, 0.78, vH);
          float alpha = uOpacity * vFade * smoothstep(0.1, 0.52, strength) * (0.62 + fresnel * 0.38);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Animated radiant airstream ribbon shader for Skylaunch ascending helical wings.
 */
export function createSkyLaunchRibbonMaterial(
  coreHex = 0xfef9c3,
  outerHex = 0x38bdf8,
  opacity = 0.88
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edgeDist = abs(vUv.y - 0.5) * 2.0;
          float flow = fbm3(vec2(vUv.x * 8.5 - uTime * 5.2, vUv.y * 3.5 + uTime * 1.4));
          float streak = pow(max(0.0, 1.0 - edgeDist * (1.05 - flow * 0.45)), 1.6);
          float pulse = 0.72 + 0.28 * sin(vUv.x * 18.0 - uTime * 14.0);
          float headTail = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float intensity = clamp(streak * pulse * (0.7 + flow * 0.6), 0.0, 1.15);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.35, 0.88, intensity));
          float alpha = uOpacity * headTail * clamp(intensity, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Animated radial updraft pad shader for Skylaunch ground contact.
 */
export function createSkyLaunchGroundDiscMaterial(
  coreHex = 0xfef9c3,
  outerHex = 0x38bdf8,
  opacity = 0.86
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = ang * 6.0 + r * 9.0 - uTime * 9.5;
          float blades = pow(sin(swirl) * 0.5 + 0.5, 2.0);
          float ring1 = exp(-pow((r - 0.66) / 0.14, 2.0)) * 0.9;
          float ring2 = exp(-pow((r - 0.34) / 0.1, 2.0)) * 0.75;
          float eye = exp(-pow(r / 0.24, 2.0)) * 1.1;
          float mask = smoothstep(1.0, 0.74, r) * (blades * 0.6 + ring1 * 0.7 + ring2 * 0.65 + eye * 0.8);
          vec3 col = mix(uOuterCol, uCoreCol, clamp(eye * 0.9 + ring2 * 0.48 + blades * 0.32, 0.0, 1.0));
          float alpha = uOpacity * clamp(mask, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

/**
 * Animated ancient gnarled root bark shader with directional shading, mossy Fresnel rim,
 * and glowing emerald-chartreuse sap veins surging upward from root base to tip.
 */
export function createLivingRootBarkMaterial(
  barkTex: THREE.Texture | null = null,
  sapHex = 0x4ade80,
  tipHex = 0xd9f99d,
  opacity = 1.0
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: barkTex },
        uHasMap: { value: barkTex ? 1.0 : 0.0 },
        uBarkDark: { value: new THREE.Color(0x28180d) },
        uBarkLit: { value: new THREE.Color(0x5c3c22) },
        uMossCol: { value: new THREE.Color(0x3f7d2e) },
        uSapCol: { value: new THREE.Color(sapHex) },
        uTipCol: { value: new THREE.Color(tipHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          float pulse = sin(uv.y * 9.0 - uTime * 3.8 + uv.x * 6.2831) * 0.009;
          vec3 displaced = position + normal * pulse * smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.65, uv.y);
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uBarkDark;
        uniform vec3 uBarkLit;
        uniform vec3 uMossCol;
        uniform vec3 uSapCol;
        uniform vec3 uTipCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 sunDir = normalize(vec3(0.42, 0.84, 0.35));
          float diff = clamp(dot(n, sunDir) * 0.5 + 0.5, 0.0, 1.0);
          float rim = pow(1.0 - max(0.0, dot(n, viewDir)), 2.5);

          vec2 tiledUv = vec2(vUv.x * 2.0, vUv.y * 3.2);
          float ridge = fbm3(vec2(vUv.x * 14.0, vUv.y * 5.0));
          vec3 baseCol = mix(uBarkDark, uBarkLit, diff * (0.65 + ridge * 0.55));
          float sapMask = smoothstep(0.68, 0.88, fbm3(vec2(vUv.x * 9.0 + ridge * 0.35, vUv.y * 3.5)));

          if (uHasMap > 0.5) {
            vec3 texCol = texture2D(uMap, tiledUv).rgb;
            baseCol = mix(baseCol, texCol * (0.68 + diff * 0.62), 0.78);
            // Detect painted bright green-yellow sap veins in bark texture
            float greenDom = max(0.0, texCol.g - max(texCol.r * 0.85, texCol.b * 0.95));
            sapMask = max(sapMask, smoothstep(0.14, 0.42, greenDom));
          }

          // Upward-facing moss blanket along thick root ridges
          float moss = smoothstep(0.28, 0.82, n.y) * smoothstep(0.25, 0.75, ridge) * (1.0 - vUv.y * 0.55);
          baseCol = mix(baseCol, uMossCol * (0.65 + diff * 0.55), moss * 0.62);

          // Traveling bioluminescent sap surge racing base -> tip
          float wave = 0.52 + 0.48 * sin(vUv.y * 10.0 - uTime * 5.0 + vUv.x * 3.0);
          float tipGlow = smoothstep(0.76, 0.99, vUv.y);
          vec3 sapGlow = mix(uSapCol, uTipCol, clamp(wave * 0.55 + tipGlow * 0.75, 0.0, 1.0));

          vec3 col = baseCol + sapGlow * (sapMask * (0.72 + wave * 0.65) + tipGlow * 0.65);
          col += uSapCol * rim * (0.28 + tipGlow * 0.35);

          float alpha = uOpacity;
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  );
}

/**
 * Animated radial earthen fissure & emerald ley-line pulse disc for Tree root attack ground contact.
 */
export function createRootGroundVortexMaterial(
  coreHex = 0xd9f99d,
  outerHex = 0x22c55e,
  opacity = 0.82
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float n = fbm3(vec2(ang * 2.5 + 3.0, r * 4.5 - uTime * 1.4));
          // Expanding root tremor ring
          float shock = exp(-pow((r - fract(uTime * 0.72)) / 0.11, 2.0)) * (1.0 - r * 0.55);
          // 8 spiraling ley-line tendrils reaching outward
          float tendrilWave = pow(sin(ang * 8.0 + r * 6.5 - uTime * 2.2 + n * 2.4) * 0.5 + 0.5, 4.0);
          float ring = exp(-pow((r - 0.62) / 0.08, 2.0)) * 0.75;
          float heart = exp(-pow(r / 0.24, 2.0)) * 0.95;

          float mask = smoothstep(1.0, 0.72, r) * (tendrilWave * 0.55 + shock * 0.75 + ring * 0.65 + heart * 0.85);
          vec3 col = mix(uOuterCol, uCoreCol, clamp(heart * 0.9 + shock * 0.65 + tendrilWave * 0.35, 0.0, 1.0));
          float alpha = uOpacity * clamp(mask, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

/**
 * Flowing additive emerald-gold nature energy ribbon shader wrapping the root prison.
 */
export function createRootSapRibbonMaterial(
  coreHex = 0xd9f99d,
  outerHex = 0x22c55e,
  opacity = 0.78
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edge = abs(vUv.y - 0.5) * 2.0;
          float n = fbm3(vec2(vUv.x * 7.0 - uTime * 3.4, vUv.y * 3.0 + uTime * 0.8));
          float strand = pow(max(0.0, 1.0 - edge * (1.12 - n * 0.5)), 1.8);
          float pulse = 0.7 + 0.3 * sin(vUv.x * 16.0 - uTime * 8.5);
          float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float power = clamp(strand * pulse * (0.65 + n * 0.65), 0.0, 1.15);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.32, 0.88, power));
          float alpha = uOpacity * endFade * clamp(power, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Spectral weathered-bone & abyssal phantom shader for Grave hands arms and talons.
 * Combines textured bone cracks, cool rim Fresnel glow, and upward-traveling necrotic rune veins.
 */
export function createGraveArmMaterial(
  boneTex: THREE.Texture | null = null,
  rimHex = 0xc084fc,
  veinHex = 0xe9d5ff,
  opacity = 0.96
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: boneTex },
        uHasMap: { value: boneTex ? 1.0 : 0.0 },
        uBaseDark: { value: new THREE.Color(0x160c24) },
        uBoneCol: { value: new THREE.Color(0x4c3a62) },
        uRimCol: { value: new THREE.Color(rimHex) },
        uVeinCol: { value: new THREE.Color(veinHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          float shiver = sin(uv.y * 12.0 - uTime * 6.5 + uv.x * 6.2831) * 0.008;
          vec3 displaced = position + normal * shiver * smoothstep(0.0, 0.25, uv.y);
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uBaseDark;
        uniform vec3 uBoneCol;
        uniform vec3 uRimCol;
        uniform vec3 uVeinCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 lightDir = normalize(vec3(0.35, 0.9, 0.25));
          float diff = clamp(dot(n, lightDir) * 0.5 + 0.5, 0.0, 1.0);
          float fresnel = pow(1.0 - max(0.0, dot(n, viewDir)), 2.2);

          float grain = fbm3(vec2(vUv.x * 10.0, vUv.y * 6.0));
          vec3 baseCol = mix(uBaseDark, uBoneCol, diff * (0.6 + grain * 0.6));
          float veinMask = smoothstep(0.68, 0.9, fbm3(vec2(vUv.x * 8.0 + grain * 0.3, vUv.y * 4.0)));

          if (uHasMap > 0.5) {
            vec3 texCol = texture2D(uMap, vec2(vUv.x * 1.6, vUv.y * 2.2)).rgb;
            baseCol = mix(baseCol, texCol * (0.65 + diff * 0.65), 0.74);
            float violetPeak = max(0.0, texCol.b - texCol.g * 0.75);
            veinMask = max(veinMask, smoothstep(0.28, 0.62, violetPeak));
          }

          float pulse = 0.55 + 0.45 * sin(vUv.y * 9.0 - uTime * 5.2 + vUv.x * 4.0);
          float tipFade = smoothstep(0.65, 1.0, vUv.y);
          vec3 col = baseCol;
          col += mix(uRimCol, uVeinCol, tipFade * 0.65) * fresnel * (0.72 + tipFade * 0.55);
          col += uVeinCol * veinMask * (0.45 + pulse * 0.6);
          // Eerie spectral fade right at the bottom emerging from the grave rift
          float emerge = smoothstep(0.0, 0.14, vUv.y);
          float alpha = uOpacity * (0.55 + emerge * 0.45);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  );
}

/**
 * Swirling abyssal grave sinkhole & necrotic summoning vortex shader disc.
 */
export function createGraveAbyssGroundMaterial(
  coreHex = 0xe9d5ff,
  outerHex = 0x7c3aed,
  opacity = 0.85
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float n = fbm3(vec2(ang * 2.2 + 2.0, r * 4.5 + uTime * 1.1));
          // Inward-pulling abyssal soul spiral
          float swirl = pow(sin(ang * 5.0 - r * 7.5 + uTime * 2.8 + n * 2.6) * 0.5 + 0.5, 3.0);
          float rimRing = exp(-pow((r - 0.72) / 0.1, 2.0)) * 0.92;
          float shock = exp(-pow((r - fract(uTime * 0.6)) / 0.09, 2.0)) * (1.0 - r * 0.55);
          // Dark sunken eye at dead center
          float centerHole = smoothstep(0.08, 0.32, r);
          float mask = smoothstep(1.0, 0.78, r) * (0.35 + centerHole * 0.65) * (swirl * 0.62 + rimRing * 0.75 + shock * 0.7);
          vec3 col = mix(uOuterCol, uCoreCol, clamp(rimRing * 0.58 + shock * 0.7 + swirl * 0.35, 0.0, 1.0));
          float alpha = uOpacity * clamp(mask, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

/**
 * Flowing phantom binding ribbon shader spiraling around the grasping Grave hands.
 */
export function createGraveSoulRibbonMaterial(
  coreHex = 0xf5d0fe,
  outerHex = 0x7c3aed,
  opacity = 0.78
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edge = abs(vUv.y - 0.5) * 2.0;
          float n = fbm3(vec2(vUv.x * 7.5 - uTime * 3.8, vUv.y * 3.0 - uTime * 1.1));
          float strand = pow(max(0.0, 1.0 - edge * (1.14 - n * 0.5)), 1.7);
          float pulse = 0.65 + 0.35 * sin(vUv.x * 15.0 - uTime * 9.0);
          float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float power = clamp(strand * pulse * (0.65 + n * 0.65), 0.0, 1.15);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.32, 0.88, power));
          float alpha = uOpacity * endFade * clamp(power, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Pitch-black relativistic event-horizon sphere shader with a razor-sharp turbulent
 * photon-sphere corona rim and animated theme uniformity.
 */
export function createBlackHoleEventHorizonMaterial(
  abyssHex = 0x010004,
  photonHex = 0xf5d0fe,
  coronaHex = 0x9333ea,
  opacity = 1.0
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uAbyssCol: { value: new THREE.Color(abyssHex) },
        uPhotonCol: { value: new THREE.Color(photonHex) },
        uCoronaCol: { value: new THREE.Color(coronaHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uAbyssCol;
        uniform vec3 uPhotonCol;
        uniform vec3 uCoronaCol;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 4.2);
          float outerCorona = pow(1.0 - ndotv, 2.1);
          float shear = fbm3(vec2(vUv.x * 10.0 + uTime * 3.2, vUv.y * 10.0 - uTime * 2.1));
          float ringFlare = smoothstep(0.32, 0.88, rim * (0.75 + shear * 0.65));
          vec3 col = mix(uAbyssCol, uCoronaCol, outerCorona * (0.35 + shear * 0.35));
          col = mix(col, uPhotonCol, clamp(ringFlare * 1.15, 0.0, 1.0));
          // Keep core completely pitch-black opaque to silhouette cleanly against disks behind it
          float alpha = uOpacity * clamp(0.98 - ndotv * 0.02, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  );
}

/**
 * Swirling relativistic plasma accretion disk & gravitational Einstein-ring shader
 * with spiral shear turbulence, hot inner ISCO ring, and theme-able inner/outer hues.
 */
export function createBlackHoleAccretionMaterial(
  accretionTex: THREE.Texture | null = null,
  innerHex = 0xfef0ff,
  outerHex = 0x7e22ce,
  opacity = 0.94,
  spinRate = 2.6
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: accretionTex },
        uHasMap: { value: accretionTex ? 1.0 : 0.0 },
        uInnerCol: { value: new THREE.Color(innerHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
        uSpinRate: { value: spinRate },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uInnerCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        uniform float uSpinRate;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0 || r < 0.23) discard;

          float ang = atan(p.y, p.x);
          // Differential Keplerian twist: inner gas spins dramatically faster than outer edge
          float kepler = uTime * uSpinRate / (0.28 + r * 0.85);
          float spiral = ang * 3.0 + r * 11.0 - kepler;
          float n1 = fbm3(vec2(cos(spiral) * 1.5 + r * 5.0, sin(spiral) * 1.5 - uTime * 1.2));
          float n2 = fbm3(vec2(ang * 2.5 - kepler * 0.5, r * 8.0));

          float innerRim = exp(-pow((r - 0.30) / 0.065, 2.0)) * 1.15;
          float lanes = pow(sin(spiral + n1 * 2.2) * 0.5 + 0.5, 1.8) * (0.55 + n2 * 0.75);
          float doppler = 0.76 + 0.24 * cos(ang + uTime * 0.6);

          float texLuma = 1.0;
          if (uHasMap > 0.5) {
            float rotA = kepler * 0.35;
            mat2 rot = mat2(cos(rotA), -sin(rotA), sin(rotA), cos(rotA));
            vec4 tex = texture2D(uMap, rot * p + vec2(0.5));
            texLuma = mix(0.45, 1.35, dot(tex.rgb, vec3(0.3, 0.4, 0.3)) * tex.a);
          }

          float radialEnv = smoothstep(0.23, 0.32, r) * smoothstep(1.0, 0.56, r);
          float heat = clamp((innerRim * 0.85 + lanes * 0.65) * texLuma * doppler, 0.0, 1.25);
          vec3 col = mix(uOuterCol, uInnerCol, smoothstep(0.22, 0.85, heat + innerRim * 0.55));
          float alpha = uOpacity * radialEnv * clamp(heat * 0.85 + innerRim * 0.55, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Inward-spiraling gravitational shear ribbon shader pulling stellar light toward the core.
 */
export function createBlackHoleStreamRibbonMaterial(
  coreHex = 0xf5d0fe,
  outerHex = 0x7e22ce,
  opacity = 0.82
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edge = abs(vUv.y - 0.5) * 2.0;
          float n = fbm3(vec2(vUv.x * 9.0 - uTime * 5.6, vUv.y * 3.0 + uTime * 1.3));
          float strand = pow(max(0.0, 1.0 - edge * (1.1 - n * 0.45)), 1.6);
          float pulse = 0.72 + 0.28 * sin(vUv.x * 20.0 - uTime * 12.0);
          float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float intensity = clamp(strand * pulse * (0.7 + n * 0.65), 0.0, 1.2);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.32, 0.88, intensity));
          float alpha = uOpacity * endFade * clamp(intensity, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * High-velocity relativistic cosmic laser beam cylinder shader with axial turbulence,
 * incandescent white-violet centerline, helical shear bands, and scroll speed uniform.
 */
export function createMeteoricBeamCoreMaterial(
  coreTex: THREE.Texture | null = null,
  coreHex = 0xffffff,
  midHex = 0xf0abfc,
  outerHex = 0x9333ea,
  opacity = 0.96,
  scrollSpeed = 14.0
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: coreTex },
        uHasMap: { value: coreTex ? 1.0 : 0.0 },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
        uScrollSpeed: { value: scrollSpeed },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        uniform float uScrollSpeed;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float coreMask = pow(ndotv, 1.25);
          float edgeMask = pow(ndotv, 0.55);

          float flow1 = fbm3(vec2(vUv.x * 6.0 + uTime * 2.4, vUv.y * 10.0 - uTime * uScrollSpeed));
          float flow2 = fbm3(vec2(vUv.x * 11.0 - uTime * 3.8, vUv.y * 18.0 - uTime * (uScrollSpeed * 0.72)));
          float helix = sin((vUv.y * 26.0 - uTime * 22.0) + vUv.x * 18.84955) * 0.5 + 0.5;
          float pulse = clamp(flow1 * 0.45 + flow2 * 0.35 + pow(helix, 2.2) * 0.45, 0.0, 1.2);

          float texBoost = 1.0;
          if (uHasMap > 0.5) {
            vec2 mapUv = vec2(fract(vUv.y * 2.5 - uTime * (uScrollSpeed * 0.2)), fract(vUv.x * 1.5 + uTime * 0.5));
            vec4 tex = texture2D(uMap, mapUv);
            texBoost = mix(0.62, 1.38, dot(tex.rgb, vec3(0.3, 0.4, 0.3)) * tex.a);
          }

          float heat = clamp((coreMask * 0.85 + pulse * 0.48) * texBoost, 0.0, 1.35);
          vec3 col = mix(uOuterCol, uMidCol, smoothstep(0.18, 0.65, heat));
          col = mix(col, uCoreCol, smoothstep(0.62, 1.05, heat + coreMask * 0.35));

          float alpha = uOpacity * edgeMask * clamp(0.45 + pulse * 0.65, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Corkscrew helical plasma ribbon shader that races rapidly down the Meteoric beam shaft.
 */
export function createMeteoricSheathRibbonMaterial(
  coreHex = 0xfdf4ff,
  outerHex = 0xa855f7,
  opacity = 0.86
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float edge = abs(vUv.y - 0.5) * 2.0;
          float n = fbm3(vec2(vUv.x * 14.0 - uTime * 11.5, vUv.y * 4.0 + uTime * 2.2));
          float strand = pow(max(0.0, 1.0 - edge * (1.15 - n * 0.52)), 1.45);
          float streak = 0.68 + 0.32 * sin(vUv.x * 34.0 - uTime * 24.0);
          float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float intensity = clamp(strand * streak * (0.72 + n * 0.7), 0.0, 1.25);
          vec3 col = mix(uOuterCol, uCoreCol, smoothstep(0.32, 0.88, intensity));
          float alpha = uOpacity * endFade * clamp(intensity, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Swirling radial supernova starburst vortex shader for the Meteoric beam impact crater & blast disc.
 */
export function createMeteoricImpactVortexMaterial(
  sealTex: THREE.Texture | null = null,
  coreHex = 0xffffff,
  midHex = 0xe879f9,
  outerHex = 0x6b21a8,
  opacity = 0.94
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: sealTex },
        uHasMap: { value: sealTex ? 1.0 : 0.0 },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          float n = fbm3(vec2(cos(ang * 4.0) * 1.4 + r * 6.0 - uTime * 3.8, sin(ang * 4.0) * 1.4 - uTime * 2.4));
          float spikes = pow(abs(sin(ang * 9.0 + uTime * 5.2 + n * 2.2)), 2.2) * (1.0 - r);
          float shockRing = exp(-pow((r - fract(uTime * 1.65) * 0.95) / 0.11, 2.0)) * (1.0 - r * 0.45);
          float coreHot = exp(-r * r * 7.2);

          float texLuma = 1.0;
          if (uHasMap > 0.5) {
            float rotA = -uTime * 2.2;
            mat2 rot = mat2(cos(rotA), -sin(rotA), sin(rotA), cos(rotA));
            vec4 tex = texture2D(uMap, rot * p + vec2(0.5));
            texLuma = mix(0.55, 1.35, dot(tex.rgb, vec3(0.3, 0.4, 0.3)) * tex.a);
          }

          float radialFade = smoothstep(1.0, 0.48, r);
          float heat = clamp((coreHot * 1.15 + spikes * 0.85 + shockRing * 0.72 + n * 0.25) * texLuma, 0.0, 1.35);
          vec3 col = mix(uOuterCol, uMidCol, smoothstep(0.18, 0.62, heat));
          col = mix(col, uCoreCol, smoothstep(0.65, 1.08, heat));
          float alpha = uOpacity * radialFade * clamp(heat, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Armored abyssal sea-serpent scale shader with deep oceanic trough shading,
 * bioluminescent lateral current pulses, and wet cyan Fresnel rim highlights.
 */
export function createLeviathanScaleMaterial(
  scaleTex: THREE.Texture | null = null,
  deepHex = 0x03182b,
  rimHex = 0x38bdf8,
  bioHex = 0x67e8f9,
  opacity = 0.98
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: scaleTex },
        uHasMap: { value: scaleTex ? 1.0 : 0.0 },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uRimCol: { value: new THREE.Color(rimHex) },
        uBioCol: { value: new THREE.Color(bioHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          float ripple = sin(uv.y * 12.0 - uTime * 5.2 + uv.x * 6.2831) * 0.012;
          vec3 displaced = position + normal * ripple;
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uDeepCol;
        uniform vec3 uRimCol;
        uniform vec3 uBioCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 lightDir = normalize(vec3(0.4, 0.85, 0.35));
          float diff = clamp(dot(n, lightDir) * 0.5 + 0.5, 0.0, 1.0);
          float spec = pow(max(0.0, dot(reflect(-lightDir, n), viewDir)), 18.0);
          float fresnel = pow(1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0), 2.1);

          vec3 baseCol = mix(uDeepCol * 0.65, uRimCol * 0.52, diff * 0.72);
          float bioGlow = 0.0;

          if (uHasMap > 0.5) {
            vec3 texCol = texture2D(uMap, vec2(vUv.x * 2.0, vUv.y * 2.4)).rgb;
            baseCol = mix(baseCol, texCol * (0.65 + diff * 0.7), 0.78);
            bioGlow = smoothstep(0.32, 0.72, texCol.g - texCol.r * 0.5);
          } else {
            float scales = sin(vUv.x * 32.0) * sin(vUv.y * 28.0) * 0.5 + 0.5;
            baseCol = mix(baseCol, uRimCol * 0.42, scales * 0.35);
          }

          float pulse = 0.5 + 0.5 * sin(vUv.y * 10.0 - uTime * 6.5 + vWorldPos.y * 0.8);
          vec3 col = baseCol;
          col += uRimCol * fresnel * 0.78;
          col += uBioCol * (bioGlow * (0.35 + pulse * 0.65) + spec * 0.42);
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  );
}

/**
 * Swirling sunken abyssal whirlpool trench shader with ink-black eye, logarithmic currents,
 * and outward-traveling tidal shockwaves.
 */
export function createAbyssalWhirlpoolMaterial(
  whirlTex: THREE.Texture | null = null,
  deepHex = 0x021224,
  foamHex = 0x38bdf8,
  opacity = 0.92
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: whirlTex },
        uHasMap: { value: whirlTex ? 1.0 : 0.0 },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uFoamCol: { value: new THREE.Color(foamHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uDeepCol;
        uniform vec3 uFoamCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec2 p = vUv - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          float twistAng = ang + (1.0 - r) * 3.8 - uTime * 3.2;
          float n = fbm3(vec2(cos(twistAng) * 2.2 + r * 4.5, sin(twistAng) * 2.2 + uTime * 1.4));
          float spiralFoam = pow(sin(twistAng * 6.0 + n * 2.4) * 0.5 + 0.5, 2.4) * smoothstep(0.14, 0.72, r);
          float eyeDepth = 1.0 - smoothstep(0.06, 0.34, r);
          float pulseRing = exp(-pow((r - fract(uTime * 0.75) * 0.92) / 0.08, 2.0)) * (1.0 - r * 0.4);

          vec3 col = mix(uDeepCol * 0.25, uDeepCol, smoothstep(0.08, 0.42, r));
          float alphaMask = smoothstep(1.0, 0.72, r) * (0.45 + spiralFoam * 0.55 + pulseRing * 0.4 + eyeDepth * 0.5);

          if (uHasMap > 0.5) {
            float rot = -uTime * 2.1;
            mat2 m = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
            vec4 tex = texture2D(uMap, m * p + vec2(0.5));
            col = mix(col, tex.rgb * 1.05, tex.a * 0.75);
            alphaMask = max(alphaMask, tex.a * smoothstep(1.0, 0.8, r));
          }

          col = mix(col, uFoamCol, clamp(spiralFoam * 0.52 + pulseRing * 0.65, 0.0, 0.88));
          col *= mix(1.0, 0.16, eyeDepth * 0.88);
          float alpha = uOpacity * clamp(alphaMask, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

/**
 * Swirling turbulent hydro geyser funnel shader with vertex wave-whip displacement
 * and whitewater seafoam striations.
 */
export function createLeviathanWaterSpoutMaterial(
  coreHex = 0xbae6fd,
  deepHex = 0x0284c7,
  opacity = 0.86
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          float wave = sin(uv.y * 14.0 - uTime * 11.0 + uv.x * 12.566) * 0.09 * sin(uv.y * 3.14159);
          vec3 displaced = position + normal * wave;
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uDeepCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 1.45);
          float upFlow = fbm3(vec2(vUv.x * 9.0 + uTime * 3.2, vUv.y * 8.0 - uTime * 7.8));
          float rib = pow(sin(vUv.x * 24.0 + vUv.y * 10.0 - uTime * 14.0) * 0.5 + 0.5, 2.0);
          float edgeFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float intensity = clamp(upFlow * 0.62 + rib * 0.36 + rim * 0.42, 0.0, 1.15);
          vec3 col = mix(uDeepCol, uCoreCol, smoothstep(0.32, 0.88, intensity));
          float alpha = uOpacity * edgeFade * clamp(0.32 + intensity * 0.62, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Animated boiling solar photosphere shader for Inferno Drive:
 * dual-scrolling granulation convection noise, vertex thermal pulsing,
 * physical limb darkening, and incandescent coronal edge glow.
 */
export function createSolarPhotosphereMaterial(
  photoTex: THREE.Texture | null = null,
  coreHex = 0xfffbeb,
  midHex = 0xff7a18,
  darkHex = 0x7c1200,
  opacity = 0.99
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uMap: { value: photoTex },
        uHasMap: { value: photoTex ? 1.0 : 0.0 },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uMidCol: { value: new THREE.Color(midHex) },
        uDarkCol: { value: new THREE.Color(darkHex) },
        uOpacity: { value: opacity },
        uHeat: { value: 1.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          float pulse = sin(position.x * 7.5 + uTime * 7.2)
            * cos(position.y * 8.1 - uTime * 6.4)
            * sin(position.z * 7.8 + uTime * 5.6);
          vec3 displaced = position + normal * (pulse * 0.032 * uHeat);
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform vec3 uCoreCol;
        uniform vec3 uMidCol;
        uniform vec3 uDarkCol;
        uniform float uOpacity;
        uniform float uHeat;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(vViewDir);
          float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 1.65);

          vec2 uvA = vec2(vUv.x * 2.0 + uTime * 0.16, vUv.y * 1.4 - uTime * 0.09);
          vec2 uvB = vec2(vUv.x * 2.4 - uTime * 0.12, vUv.y * 1.8 + uTime * 0.11);
          float boil = fbm3(uvA * 4.5) * 0.6 + fbm3(uvB * 6.0) * 0.4;

          float texLum = boil;
          if (uHasMap > 0.5) {
            vec3 t1 = texture2D(uMap, uvA).rgb;
            vec3 t2 = texture2D(uMap, uvB).rgb;
            vec3 blend = mix(t1, t2, 0.48);
            texLum = mix(boil, dot(blend, vec3(0.32, 0.52, 0.16)), 0.72);
          }

          float plasma = clamp(texLum * (0.85 + 0.3 * uHeat) + rim * 0.45, 0.0, 1.25);
          vec3 col = mix(uDarkCol, uMidCol, smoothstep(0.18, 0.58, plasma));
          col = mix(col, uCoreCol, smoothstep(0.62, 1.08, plasma));
          // Slight limb warmth boost
          col += uMidCol * rim * 0.38;
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: true,
      blending: THREE.NormalBlending,
    })
  );
}

/**
 * Rippling additive chromosphere / solar corona shell surrounding the thrown sun.
 */
export function createSolarCoronaMaterial(
  innerHex = 0xfef08a,
  outerHex = 0xff3b00,
  opacity = 0.72
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uInnerCol: { value: new THREE.Color(innerHex) },
        uOuterCol: { value: new THREE.Color(outerHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          float wave = sin(uv.x * 25.1327 + uTime * 8.5) * cos(uv.y * 12.566 - uTime * 6.0) * 0.045;
          vec3 displaced = position + normal * wave;
          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uInnerCol;
        uniform vec3 uOuterCol;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 1.4);
          float wisps = fbm3(vec2(vUv.x * 8.0 + uTime * 2.1, vUv.y * 6.0 - uTime * 2.9));
          float intensity = clamp(rim * 0.92 + wisps * 0.36 * rim, 0.0, 1.15);
          vec3 col = mix(uOuterCol, uInnerCol, smoothstep(0.32, 0.95, intensity));
          float alpha = uOpacity * clamp(intensity, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

/**
 * Flowing solar prominence arc & comet wake ribbon shader with rapid plasma streaming.
 */
export function createSolarProminenceMaterial(
  coreHex = 0xfffbeb,
  edgeHex = 0xff5500,
  opacity = 0.88
): THREE.ShaderMaterial {
  return trackShaderMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: currentShaderTime },
        uCoreCol: { value: new THREE.Color(coreHex) },
        uEdgeCol: { value: new THREE.Color(edgeHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreCol;
        uniform vec3 uEdgeCol;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_NOISE_HELPERS}
        void main() {
          float stream = fbm3(vec2(vUv.x * 7.0 - uTime * 5.8, vUv.y * 4.5 + uTime * 1.6));
          float ends = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float core = sin(vUv.y * 3.14159);
          float energy = clamp(core * 0.72 + stream * 0.58, 0.0, 1.15);
          vec3 col = mix(uEdgeCol, uCoreCol, smoothstep(0.45, 0.98, energy));
          float alpha = uOpacity * ends * clamp(energy * 0.95, 0.0, 1.0);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}
