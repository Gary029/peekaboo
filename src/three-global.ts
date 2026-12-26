// mochi.js expects three.js as a global, so set it before that file loads.
import * as THREE from 'three';

(window as unknown as { THREE: typeof THREE }).THREE = THREE;
