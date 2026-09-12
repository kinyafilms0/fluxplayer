import type { Option } from 'artplayer';

export interface AnalyticsOptions {
  enabled: boolean;
  videoId: string;
  userId?: string;
  endpoint?: string;
  heartbeatInterval?: number;
  metadata?: Record<string, any>;
}

export interface FluxPlayerOptions extends Partial<Option> {
  container: string | HTMLDivElement;
  url: string;
  /**
   * Branding. Accepted, and currently not drawn anywhere.
   *
   * These fed a bottom-left lockup in the three-layer UI that 2.0 replaced with
   * a single control bar, which has no room for it. They are kept rather than
   * removed so existing callers still type-check, but passing them has no
   * effect — deliberately, pending a decision on whether branding belongs in
   * the new bar at all.
   */
  logoUrl?: string;
  logoAlt?: string;
  logoLabel?: string;
  analytics?: AnalyticsOptions;
}

export type FluxEvents = {
  play: void;
  pause: void;
  timeupdate: { currentTime: number; duration: number };
  ended: void;
  error: any;
  qualityChange: { level: number; name: string };
  loadStart: string;
  'analytics:event': { event: string; data: any };
};
