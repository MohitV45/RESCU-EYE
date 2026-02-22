import { useState, useEffect, useCallback } from "react";

export interface NearbyService {
  id: string;
  name: string;
  type: "hospital" | "police";
  phone?: string;
  lat: number;
  lng: number;
  distance?: number;
}

export function useNearbyServices(
  lat: number | undefined,
  lng: number | undefined,
) {
  const [services, setServices] = useState<NearbyService[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNearby = useCallback(async () => {
    if (!lat || !lng) return;

    setLoading(true);
    setError(null);

    // Radius in meters
    const radius = 5000;
    const query = `
      [out:json][timeout:25];
      (
        node["amenity"="hospital"](around:${radius}, ${lat}, ${lng});
        way["amenity"="hospital"](around:${radius}, ${lat}, ${lng});
        node["amenity"="police"](around:${radius}, ${lat}, ${lng});
        way["amenity"="police"](around:${radius}, ${lat}, ${lng});
      );
      out center;
    `;

    try {
      const response = await fetch(`https://overpass-api.de/api/interpreter`, {
        method: "POST",
        body: query,
      });

      if (!response.ok) throw new Error("Failed to fetch nearby services");

      const data = await response.json();

      const mapped: NearbyService[] = data.elements.map((el: any) => ({
        id: el.id.toString(),
        name:
          el.tags.name ||
          (el.tags.amenity === "hospital"
            ? "Nearby Hospital"
            : "Nearby Police Station"),
        type: el.tags.amenity as "hospital" | "police",
        phone: el.tags.phone || el.tags["contact:phone"] || "",
        lat: el.lat || el.center?.lat,
        lng: el.lon || el.center?.lon,
      }));

      // Calculate simple distance (Euclidean approx is fine for small distances)
      const sorted = mapped
        .map((s) => {
          const d = Math.sqrt(
            Math.pow(s.lat - lat, 2) + Math.pow(s.lng - lng, 2),
          );
          return { ...s, distance: d };
        })
        .sort((a, b) => (a.distance || 0) - (b.distance || 0));

      setServices(sorted);
    } catch (err: any) {
      console.error("Nearby services fetch failed:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [lat, lng]);

  useEffect(() => {
    fetchNearby();
  }, [fetchNearby]);

  return { services, loading, error, refresh: fetchNearby };
}
