"use client";

export type GoogleMapsApi = {
  Map: new (element: HTMLElement, options: object) => {
    addListener(event: string, callback: (event: { latLng?: { lat(): number; lng(): number } }) => void): void;
    panTo(position: { lat: number; lng: number }): void;
    setZoom(zoom: number): void;
  };
  Marker: new (options: object) => {
    addListener?(event: string, callback: () => void): void;
    getPosition?(): { lat(): number; lng(): number };
    setPosition(position: { lat: number; lng: number }): void;
  };
  Geocoder: new () => {
    geocode(request: object, callback: (results: Array<{ place_id?: string; formatted_address?: string }> | null, status: string) => void): void;
  };
  GeocoderStatus: { OK: string };
};

declare global {
  interface Window {
    google?: { maps?: GoogleMapsApi };
    gm_authFailure?: () => void;
  }
}

let mapsPromise: Promise<GoogleMapsApi> | null = null;

export function loadGoogleMaps(apiKey: string, timeoutMs = 10000): Promise<GoogleMapsApi> {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (mapsPromise) return mapsPromise;

  mapsPromise = new Promise((resolve, reject) => {
    const callbackName = `aocMapsReady_${crypto.randomUUID().replaceAll("-", "")}`;
    const previousAuthFailure = window.gm_authFailure;
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timeout);
      delete (window as unknown as Record<string, unknown>)[callbackName];
    };
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      mapsPromise = null;
      reject(new Error(message));
    };
    const complete = () => {
      if (settled) return;
      const maps = window.google?.maps;
      if (!maps) return fail("Google Maps loaded without the map library.");
      settled = true;
      cleanup();
      resolve(maps);
    };
    window.gm_authFailure = () => {
      fail("Google Maps could not authorise this website. Check the browser key and allowed website domains.");
      previousAuthFailure?.();
    };
    (window as unknown as Record<string, unknown>)[callbackName] = complete;
    const existing = document.querySelector<HTMLScriptElement>('script[data-aoc-google-maps="true"]');
    if (existing) {
      existing.addEventListener("load", complete, { once: true });
      existing.addEventListener("error", () => fail("Google Maps could not be downloaded."), { once: true });
    } else {
      const script = document.createElement("script");
      script.dataset.aocGoogleMaps = "true";
      script.async = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=${callbackName}&loading=async&v=weekly`;
      script.onerror = () => fail("Google Maps could not be downloaded.");
      document.head.appendChild(script);
    }
    const timeout = window.setTimeout(() => fail("Google Maps took too long to load."), timeoutMs);
  });
  return mapsPromise;
}

