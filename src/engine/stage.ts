import type { PerspectiveCamera, Scene } from "three";

/**
 * A chapter's world. World3D renders `scene` from `camera` through the shared post stack while a stage is presented.
 * A stage may reuse the room's own scene and camera (the sniper chapter does): then the room keeps animating
 * but its camera rig stops, and the stage moves the camera itself.
 */
export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** seconds; already scaled by the assist game speed */
  update(dt: number): void;
  resize?(w: number, h: number): void;
  dispose(): void;
}
