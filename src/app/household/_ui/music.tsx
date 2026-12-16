"use client";

import { statusStore } from "./statusStore";

// Spotify and Sonos signed in directly (Melvin, 2026-11-18): their status and the Sonos speakers, loaded once per page
// and shared by Settings › Music and the music widget's speaker picker.

export interface ServiceStatus {
  configured: boolean;
  connected: boolean;
  expired?: boolean;
  error?: string;
}
export interface MusicStatus {
  spotify: ServiceStatus;
  sonos: ServiceStatus & { players: { id: string; name: string }[] };
}

const failed: MusicStatus = {
  spotify: { configured: false, connected: false, error: "Couldn't ask the server" },
  sonos: { configured: false, connected: false, error: "Couldn't ask the server", players: [] },
};

const store = statusStore<MusicStatus>("/api/household/music/", failed);
export const loadMusic = store.load;
export const useMusic = store.use;
