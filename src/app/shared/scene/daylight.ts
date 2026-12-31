import { DirectionalLight, HemisphereLight, type Scene, Vector3, type Vector4 } from 'three';
import { type Eye } from './eye';
import { clamp, mix } from './motion';

/** What comes through the window, or from the candle when it is night, and the shadows that it makes on the table. */
export class Daylight {
  private readonly sun = new DirectionalLight('#fff', 0);
  private readonly sky = new HemisphereLight('#fff', '#d9cdb8', 0);

  constructor(private readonly scene: Scene) {
    const { sun, sky } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.blurSamples = 14;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.01;
    scene.add(sun, sun.target, sky);
  }

  /** The night goes from 0 to 1, and so does how much the map is on the table and not on a page. */
  shine(night: number, standing: number, eye: Eye, half: Vector4): void {
    this.sun.intensity = mix(2.5, 1.75, night) * Math.max(standing, 0.001);
    this.sky.intensity = mix(0.95, 1.35, night);
    this.scene.environmentIntensity = mix(0.75, 0.5, night);
    if (standing > 0) {
      this.from(night, eye, half);
    }
  }

  /** The shadows are only kept around what is seen, so that they are sharp from near. */
  private from(night: number, eye: Eye, { x, y }: Vector4): void {
    const { sun } = this;
    const reach = Math.min(26, eye.far * 0.52);
    sun.target.position.set(clamp(eye.target.x, -x, x), 0, clamp(eye.target.z, -y, y));
    const way = new Vector3(mix(-7, 6, night), 9, 9).normalize();
    sun.position.copy(sun.target.position).addScaledVector(way, 40);
    sun.shadow.radius = mix(3.2, 6, night) * clamp(20 / eye.far, 0.7, 2.4);
    Object.assign(sun.shadow.camera, {
      ...{ left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 },
    });
    sun.shadow.camera.updateProjectionMatrix();
  }
}
