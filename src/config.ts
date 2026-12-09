/** World units are meters. The player stays at z=0 riding toward -z; the world flows toward +z. */
export const ROAD_HALF = 3; // bike road spans x ∈ [-3, 3]
export const PLAYER_LIMIT = 2.65; // how far the player center can move from the middle
export const PLAYER_HALF_W = 0.28;
export const PLAYER_HALF_D = 0.75;

export const SPAWN_Z = -135;
export const DESPAWN_Z = 14;

export const START_SPEED = 11; // m/s
export const MAX_SPEED = 45.5; // shown as 100 km/h
/** Distance (m) over which speed ramps from START to MAX. */
export const SPEED_RAMP = 8000;
/** m/s → the km/h shown on the HUD (game speed is exaggerated; this keeps the number bike-plausible). */
export const KMH = 2.2;

export const BEST_KEY = 'hellgang.best';
export const MUTE_KEY = 'hellgang.muted';
