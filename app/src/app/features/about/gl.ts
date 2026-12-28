/** A very small WebGL renderer for flat-shaded boxes and cylinders. */

/** Column-major 4×4 matrix. */
export type Mat = number[];
export type Vec = [number, number, number];

export function mul(a: Mat, b: Mat): Mat {
  const out = new Array<number>(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      out[c * 4 + r] =
        a[r]! * b[c * 4]! +
        a[r + 4]! * b[c * 4 + 1]! +
        a[r + 8]! * b[c * 4 + 2]! +
        a[r + 12]! * b[c * 4 + 3]!;
  return out;
}

export const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const move = (x: number, y: number, z: number): Mat => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];
const size = (x: number, y: number, z: number): Mat => [
  x,
  0,
  0,
  0,
  0,
  y,
  0,
  0,
  0,
  0,
  z,
  0,
  0,
  0,
  0,
  1,
];
export const turnX = (a: number): Mat => [
  1,
  0,
  0,
  0,
  0,
  Math.cos(a),
  Math.sin(a),
  0,
  0,
  -Math.sin(a),
  Math.cos(a),
  0,
  0,
  0,
  0,
  1,
];
export const turnY = (a: number): Mat => [
  Math.cos(a),
  0,
  -Math.sin(a),
  0,
  0,
  1,
  0,
  0,
  Math.sin(a),
  0,
  Math.cos(a),
  0,
  0,
  0,
  0,
  1,
];

/** A child frame at (x, y, z) of `parent`, turned about the vertical axis. */
export const frame = (parent: Mat, x: number, y: number, z: number, yaw = 0): Mat =>
  mul(parent, mul(move(x, y, z), turnY(yaw)));

export interface Painter {
  /** A box centred on (x, y, z) of the frame `m`. */
  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, color: Vec): void;
  /** A cylinder centred on (x, y, z), standing upright or lying along z. */
  drum(
    m: Mat,
    x: number,
    y: number,
    z: number,
    radius: number,
    length: number,
    color: Vec,
    alongZ?: boolean,
  ): void;
}

export interface Camera {
  target: Vec;
  yaw: number;
  /** Half the world height that is in view. */
  zoom: number;
}

const PITCH = 0.6;
const LIGHT: Vec = [0.35, 0.82, 0.45];

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
uniform mat4 view;
uniform mat4 model;
varying float light;
void main() {
  vec3 scale = vec3(dot(model[0].xyz, model[0].xyz), dot(model[1].xyz, model[1].xyz),
    dot(model[2].xyz, model[2].xyz));
  vec3 n = normalize(mat3(model) * (normal / max(scale, vec3(0.000001))));
  light = 0.58 + 0.5 * max(dot(n, normalize(vec3(${LIGHT.join(', ')}))), 0.0);
  gl_Position = view * model * vec4(position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 color;
uniform float flatColor;
varying float light;
void main() {
  gl_FragColor = vec4(color * mix(light, 1.0, flatColor), 1.0);
}`;

/** Position and normal per vertex, as triangles. */
function cube(): number[] {
  const out: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const normal = [0, 0, 0];
      normal[axis] = side;
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = [0, 0, 0];
        p[axis] = side / 2;
        p[(axis + 1) % 3] = u! / 2;
        p[(axis + 2) % 3] = v! / 2;
        out.push(...p, ...normal);
      }
    }
  }
  return out;
}

function cylinder(sides = 14): number[] {
  const out: number[] = [];
  const at = (i: number) => {
    const a = (i / sides) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)] as const;
  };
  for (let i = 0; i < sides; i++) {
    const [ax, az] = at(i);
    const [bx, bz] = at(i + 1);
    const side = (x: number, y: number, z: number) => out.push(x, y, z, x, 0, z);
    side(ax, -0.5, az);
    side(bx, -0.5, bz);
    side(bx, 0.5, bz);
    side(ax, -0.5, az);
    side(bx, 0.5, bz);
    side(ax, 0.5, az);
    for (const y of [-0.5, 0.5]) {
      const n = Math.sign(y);
      out.push(0, y, 0, 0, n, 0, ax, y, az, 0, n, 0, bx, y, bz, 0, n, 0);
    }
  }
  return out;
}

interface Item {
  mesh: 0 | 1;
  model: Mat;
  color: Vec;
}

export class Renderer implements Painter {
  private readonly meshes: { buffer: WebGLBuffer; count: number }[];
  private readonly program: WebGLProgram;
  private items: Item[] = [];
  private view = IDENTITY;

  private constructor(
    private readonly gl: WebGLRenderingContext,
    private readonly canvas: HTMLCanvasElement,
  ) {
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? 'WebGL program did not link');
    this.program = program;
    this.meshes = [cube(), cylinder()].map((data) => {
      const buffer = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return { buffer, count: data.length / 6 };
    });
  }

  /** Null where WebGL is not available. */
  static create(canvas: HTMLCanvasElement): Renderer | null {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    return gl ? new Renderer(gl, canvas) : null;
  }

  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, color: Vec): void {
    this.items.push({ mesh: 0, model: mul(m, mul(move(x, y, z), size(w, h, d))), color });
  }

  drum(
    m: Mat,
    x: number,
    y: number,
    z: number,
    radius: number,
    length: number,
    color: Vec,
    alongZ = false,
  ): void {
    const shape = size(radius, length, radius);
    const local = alongZ ? mul(turnX(Math.PI / 2), shape) : shape;
    this.items.push({ mesh: 1, model: mul(m, mul(move(x, y, z), local)), color });
  }

  /** Draws `ground`, then the shadows of `scene` on it, then `scene`. */
  render(camera: Camera, ground: () => void, scene: () => void, shadow: Vec): void {
    const { gl, canvas } = this;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    // A narrow canvas zooms out, so the sides are not cut off.
    const aspect = width / height;
    const half = camera.zoom * Math.max(1, 1.45 / aspect);
    const [x, y, z] = camera.target;
    this.view = mul(
      size(1 / (half * aspect), 1 / half, -1 / 200),
      mul(turnX(PITCH), mul(turnY(-camera.yaw), move(-x, -y, -z))),
    );

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'view'), false, this.view);
    gl.enable(gl.DEPTH_TEST);

    this.items = [];
    ground();
    this.flush();

    this.items = [];
    scene();
    // Every shape flattened onto the floor along the light.
    const flatten: Mat = [
      1,
      0,
      0,
      0,
      -LIGHT[0] / LIGHT[1],
      0,
      -LIGHT[2] / LIGHT[1],
      0,
      0,
      0,
      1,
      0,
      0,
      0.03,
      0,
      1,
    ];
    gl.disable(gl.DEPTH_TEST);
    this.flush(flatten, shadow);
    gl.enable(gl.DEPTH_TEST);
    this.flush();
  }

  /** Where a world point lands, as percentages of the canvas. */
  project([x, y, z]: Vec): { left: number; top: number } {
    const v = this.view;
    const sx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
    const sy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
    return { left: (sx + 1) * 50, top: (1 - sy) * 50 };
  }

  private flush(flatten?: Mat, shadow?: Vec): void {
    const { gl, program } = this;
    const position = gl.getAttribLocation(program, 'position');
    const normal = gl.getAttribLocation(program, 'normal');
    const model = gl.getUniformLocation(program, 'model');
    const color = gl.getUniformLocation(program, 'color');
    gl.uniform1f(gl.getUniformLocation(program, 'flatColor'), shadow ? 1 : 0);
    for (const [index, mesh] of this.meshes.entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      gl.enableVertexAttribArray(position);
      gl.enableVertexAttribArray(normal);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
      for (const item of this.items) {
        if (item.mesh !== index) continue;
        gl.uniformMatrix4fv(model, false, flatten ? mul(flatten, item.model) : item.model);
        gl.uniform3fv(color, shadow ?? item.color);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
    }
  }
}
