// Loading and material patching shared by the main viewer and the asset viewers.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Shared with every patched material: when on, faces seen from behind (the inside of a cut wall)
// draw in solid ink, like poché on a drawn section.
export const pocheUniform = { value: 0 }
export function patchMaterial (material) {
  if (material.userData.scPatched) return material
  material.userData.scPatched = true
  material.side = THREE.DoubleSide
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer)
    shader.uniforms.uPoche = pocheUniform
    shader.fragmentShader = 'uniform float uPoche;\n' + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n\tif ( uPoche > 0.5 && ! gl_FrontFacing ) gl_FragColor = vec4( 0.165, 0.141, 0.125, 1.0 );'
    )
  }
  material.customProgramCacheKey = () => 'sc-poche'
  material.needsUpdate = true
  return material
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const loadGlb = (url, onProgress) => new Promise((resolve, reject) => loader.load(url, resolve, onProgress, reject))
