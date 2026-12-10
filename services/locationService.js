import * as Location from "expo-location";

const API_KEY = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY;

export const getCurrentLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();

    if (status !== "granted") {
        throw new Error("Location permission not granted");
    }

    const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
    });

    return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
    };
};

// Calculate straight-line distance using Haversine formula
export const getDistanceKM = (start, end) => {
    if (!start || !end) {
        throw new Error("Start and end locations are required");
    }

    const toRadians = (degrees) => degrees * (Math.PI / 180);

    const earthRadius = 6371; // km

    const lat1 = toRadians(start.latitude);
    const lat2 = toRadians(end.latitude);

    const latDifference = toRadians(end.latitude - start.latitude);

    const lngDifference = toRadians(end.longitude - start.longitude);

    const a =
        Math.sin(latDifference / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(lngDifference / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return earthRadius * c;
};

export const isNear = (current, destination, threshold = 50) => {
    const distance = getDistanceKM(current, destination);

    return distance * 1000 <= threshold;
};

// Convert Firestore GeoPoint or plain coordinates to a normal object.
export const formatLocation = (point) => {
    if (!point) return null;

    const latitude = point.latitude || point.lat;
    const longitude = point.longitude || point.lng;

    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
    ) {
        console.log("Invalid coordinates: ", point);
        return null;
    }

    return { latitude, longitude };
};

// Check whether volunteer has arrived
export const getRoute = async (start, end) => {
    const origin = formatLocation(start);
    const destination = formatLocation(end);

    if (!origin || !destination) {
        throw new Error("Start and end locations must be provided");
    }

    if (!API_KEY) {
        throw new Error("Geoapify API key is not set");
    }

    const url =
        `https://api.geoapify.com/v1/routing?` +
        `waypoints=${start.latitude},${start.longitude}` +
        `|${end.latitude},${end.longitude}` +
        `&mode=drive&apiKey=${API_KEY}`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Error fetching route: ${response.statusText}`);
    }

    const data = await response.json();

    if (!data.features || data.features.length === 0) {
        throw new Error("No route found");
    }

    const route = data.features[0];

    // GeoJSON
    const coordinates = route.geometry.coordinates.flatMap((line) =>
        line.map(([longitude, latitude]) => ({
            latitude,
            longitude,
        })),
    );

    if (coordinates.length === 0) {
        throw new Error("No valid route coordinates found");
    }

    return {
        coordinates,
        distance: route.properties.distance / 1000, // in KM
        duration: route.properties.time / 60, // in minutes
    };
};
