import { useEffect, useMemo, useState } from "react";

import { getDistanceKM } from "@/services/locationService";
import { subscribeToRequests } from "../services/requestService";

const getDestination = (request) => {
    if (request.type === "home") {
        if (request.status === "packed") {
            return request.restuarant?.location;
        }

        if (request.status === "prepared") {
            return request.NGO?.location;
        }
    }

    if (request.type === "student" && request.status === "packed") {
        return request.restuarant?.location;
    }

    return null;
};

export const useNearbyRequests = (location, isOnline) => {
    const [subscription, setSubscription] = useState({
        session: null,
        requests: null,
        error: null,
    });

    const [nearbyRequests, setNearbyRequests] = useState([]);

    const session = useMemo(() => ({}), []);

    useEffect(() => {
        if (!isOnline) return;

        const unsubcribe = subscribeToRequests(
            (requests) => {
                setSubscription({
                    session,
                    requests,
                    error: null,
                });
            },
            (error) => {
                console.error("Request subscription error: " + error);

                setSubscription({
                    session,
                    requests: [],
                    error,
                });
            },
        );

        return unsubcribe;
    }, [isOnline, session]);

    const requests =
        subscription.session === session ? subscription.requests : null;

    const error = subscription.session === session ? subscription.error : null;

    // Only use requests belonging to the current session
    useEffect(() => {
        if (!isOnline || !location || !requests) {
            return;
        }

        let cancelled = false;

        const findNearbyRequests = async () => {
            try {
                const results = await Promise.all(
                    requests.map(async (request) => {
                        try {
                            const destination = getDestination(request);

                            if (!destination) return null;

                            const distance = getDistanceKM(
                                location,
                                destination,
                            );

                            if (!Number.isFinite(distance) || distance > 100) {
                                return null;
                            }

                            return {
                                ...request,
                                distance,
                            };
                        } catch (error) {
                            console.error(
                                `Distance calculation failed for ${request.requestId}: `,
                                error,
                            );

                            return null;
                        }
                    }),
                );

                if (cancelled) return;

                const filteredRequests = results
                    .filter(Boolean)
                    .sort((a, b) => a.distance - b.distance);

                setNearbyRequests(filteredRequests);
            } catch (error) {
                console.error(`Error finding nearby requests`, error);

                return null;
            }
        };

        findNearbyRequests();

        return () => {
            cancelled = true;
        };
    }, [requests, location, isOnline]);

    return {
        nearbyRequests,
        loading: isOnline && requests === null,
        error,
    };
};
