export type Rotation = 0 | 90 | 180 | 270;

export interface PageInfo {
  width: number;
  height: number;
  rotation: Rotation;
}

export interface OpenResult {
  pageCount: number;
  pages: PageInfo[];
}

export interface RenderResult {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface RenderRequestOptions {
  width: number;
  rotate?: Rotation;
  background?: "white" | "transparent";
}
