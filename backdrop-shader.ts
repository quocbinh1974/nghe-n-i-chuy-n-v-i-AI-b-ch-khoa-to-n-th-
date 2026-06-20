/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
const vs = `precision highp float;

in vec3 position;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;

void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const fs = `precision highp float;

out vec4 fragmentColor;

uniform vec2 resolution;
uniform float rand;
uniform float time;

void main() {
  float aspectRatio = resolution.x / resolution.y; 
  vec2 vUv = gl_FragCoord.xy / resolution;
  float noise = (fract(sin(dot(vUv, vec2(12.9898 + rand,78.233)*2.0)) * 43758.5453));

  vUv -= .5;
  vUv.x *= aspectRatio;

  float d = length(vUv);
  
  // Create beautiful organic waves for a highly lively feel
  float angle = atan(vUv.y, vUv.x);
  float wave = sin(d * 10.0 - time * 1.5 + sin(angle * 4.0 + time * 0.8)) * 0.10;
  
  // Transition from soft light cyan-blue to vivid pastel sky blue and beautiful soft ocean blue
  vec3 colorCenter = vec3(0.72, 0.91, 1.0); // Soft glowing baby/milky blue
  vec3 colorMiddle = vec3(0.45, 0.77, 0.98); // Vivid light pastel blue
  vec3 colorEdge = vec3(0.22, 0.53, 0.88); // Soft oceanic touch on outer edges
  
  vec3 finalColor = mix(colorCenter, colorMiddle, smoothstep(0.0, 0.6, d + wave));
  finalColor = mix(finalColor, colorEdge, smoothstep(0.4, 1.2, d));

  fragmentColor = vec4(finalColor + .005 * noise, 1.);
}
`;

export {fs, vs};
