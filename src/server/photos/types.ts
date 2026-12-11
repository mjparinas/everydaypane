/** One photo a source listed; shared across photo source modules. */
export interface Listed {
  id: string;
  /** Where the full image is; proxied at display size. */
  url: string;
  w: number;
  h: number;
  taken: string | null;
  /** Camera RAW; the proxy serves the camera's embedded JPEG (as-shot white balance). */
  raw?: boolean;
  /** Lowercase basename without extension, used to prefer JPEG over a RAW twin. */
  stem?: string;
  /** A library video. Kept out of the photo list so a frame never tries to draw it as a picture. */
  video?: boolean;
}

export const MAX_PHOTOS = 1500;
