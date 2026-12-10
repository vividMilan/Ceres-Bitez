import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";

import { db } from "@/firebaseConfig";
import { doc, updateDoc } from "firebase/firestore";

export const useVolunteerLocation = (volunteerId) => {
    const [location, setLocation] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const locationRef = useRef(null);

    useEffect(() => {
        let active = true;
        let locationSubscription = null;

        const startTracking = async () => {
            try {
                const { status } =
                    await Location.requestForegroundPermissionsAsync();

                if (status !== "granted") {
                    throw new Error("Location permission not granted.");
                }

                const initial = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.High,
                });

                if (!active) return;

                const initialLocation = {
                    latitude: initial.coords.latitude,
                    longitude: initial.coords.longitude,
                };

                locationRef.current = initialLocation;
                setLocation(initialLocation);

                if (volunteerId) {
                    await updateDoc(doc(db, "volunteer", volunteerId), {
                        location: initialLocation,
                        lastUpdated: new Date(),
                    });
                }

                if (!active) return;

                locationSubscription = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.Balanced,
                        timeInterval: 5000,
                        distanceInterval: 10,
                    },
                    async (position) => {
                        if (!active) return;

                        const coords = {
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                        };

                        locationRef.current = coords;
                        setLocation(coords);

                        if (volunteerId) {
                            try {
                                await updateDoc(
                                    doc(db, "volunteer", volunteerId),
                                    {
                                        location: coords,
                                        lastUpdated: new Date(),
                                    },
                                );
                            } catch (error) {
                                console.error(
                                    "Firestore location update failed:",
                                    error,
                                );
                            }
                        }
                    },
                );
            } catch (err) {
                if (active) {
                    setError(err.message);
                    console.error("GPS error:", err);
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        startTracking();

        return () => {
            active = false;
            locationSubscription?.remove();
        };
    }, [volunteerId]);

    return {
        location,
        locationRef,
        loading,
        error,
    };
};
