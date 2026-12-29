// Chaîne d'image « cinéma » : occlusion ambiante, rayons du soleil, halo, courbe de film.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, GodRaysEffect, ToneMappingEffect, ToneMappingMode, Effect, EffectAttribute, BlendFunction, KernelSize } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/** Lumière diffusée par l'air marin, plus forte en direction du soleil. */
class Atmosphere extends Effect {
  constructor() {
    super('Atmosphere', `
      uniform mat4 uInv; uniform mat4 uVue; uniform vec3 uSoleil, uCouleur; uniform float uForce;
      void mainImage(const in vec4 c, const in vec2 uv, const in float depth, out vec4 o) {
        vec4 v = uInv * vec4(vec3(uv, depth) * 2. - 1., 1.); v.xyz /= v.w;
        float dist = depth > .99999 ? 2500. : length(v.xyz);
        vec3 dir = normalize((uVue * vec4(v.xyz, 0.)).xyz);
        float m = max(dot(dir, uSoleil), 0.);
        float air = (1. - exp(-dist * .0045)) * (depth > .99999 ? .35 : 1.);
        o = vec4(min(c.rgb, vec3(9.)) + uCouleur * uForce * air * (pow(m, 5.) * .35 + pow(m, 40.) * .5), c.a);
      }`, { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC,
      uniforms: new Map([['uInv', new THREE.Uniform(new THREE.Matrix4())], ['uVue', new THREE.Uniform(new THREE.Matrix4())], ['uSoleil', new THREE.Uniform(new THREE.Vector3())], ['uCouleur', new THREE.Uniform(new THREE.Color())], ['uForce', new THREE.Uniform(0)]]) });
  }
}

/** Étalonnage : ombres légèrement bleutées, hautes lumières chaudes, vignette et grain discrets. */
class Etalonnage extends Effect {
  constructor() {
    super('Etalonnage', `
      void mainImage(const in vec4 c, const in vec2 uv, out vec4 o) {
        vec3 x = clamp(c.rgb, 0., 1.); float l = dot(x, vec3(.2126, .7152, .0722));
        x = mix(vec3(l), x, 1.14);
        x = mix(x, x * x * (3. - 2. * x), .28);
        x += mix(vec3(-.006, .002, .014), vec3(.014, .005, -.012), smoothstep(.1, .8, l));
        vec2 q = uv - .5; x *= 1. - dot(q, q) * .42;
        x += (fract(sin(dot(uv * resolution + fract(time) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014 * smoothstep(-.05, .35, l);
        o = vec4(clamp(x, 0., 1.), c.a);
      }`, { blendFunction: BlendFunction.SRC });
  }
}

export class Rendu {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera });
    this.disque = new THREE.Mesh(new THREE.SphereGeometry(170, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }));
    this.disque.frustumCulled = false; this.disque.matrixAutoUpdate = true;
  }

  regler({ ms, ao, rayons }) {
    this.composer?.dispose();
    const c = this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: ms });
    c.addPass(new RenderPass(this.scene, this.camera));
    if (ao) {
      const n = new N8AOPostPass(this.scene, this.camera, 1, 1);
      Object.assign(n.configuration, { aoRadius: 1.8, distanceFalloff: 0.6, intensity: 2.6, color: new THREE.Color(0x0b1018), halfRes: true, depthAwareUpsampling: true, gammaCorrection: false });
      n.setQualityMode(ao);
      c.addPass(n);
    }
    this.air = new Atmosphere();
    this.rayons = rayons ? new GodRaysEffect(this.camera, this.disque, { resolutionScale: 0.5, density: 0.95, decay: 0.94, weight: 0.3, exposure: 0.2, samples: 50, clampMax: 1, kernelSize: KernelSize.SMALL, blur: true }) : null;
    this.halo = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 3, luminanceSmoothing: 0.6, intensity: 0.32, radius: 0.66 });
    c.addPass(new EffectPass(this.camera, this.air));
    c.addPass(new EffectPass(this.camera, ...(this.rayons ? [this.rayons] : []), this.halo, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new Etalonnage()));
  }

  soleil(dir, couleur, force, visible) {
    this.dir = dir;
    this.forceAir = force; this.couleurAir = couleur;
    this.disque.material.color.copy(couleur).multiplyScalar(visible);
  }

  dessiner(dt) {
    const cam = this.camera, U = this.air.uniforms;
    U.get('uInv').value.copy(cam.projectionMatrixInverse); U.get('uVue').value.copy(cam.matrixWorld);
    U.get('uSoleil').value.copy(this.dir); U.get('uCouleur').value.copy(this.couleurAir); U.get('uForce').value = this.forceAir;
    if (this.rayons) {
      this.disque.position.copy(cam.position).addScaledVector(this.dir, 7500);
      this.disque.updateMatrixWorld(true);
      const face = this.dir.dot(cam.getWorldDirection(new THREE.Vector3()));
      this.rayons.blendMode.opacity.value = Math.max(0, Math.min(1, (face - 0.55) * 4));
    }
    this.composer.render(dt);
  }

  taille(w, h) { this.composer?.setSize(w, h, false); }
}
