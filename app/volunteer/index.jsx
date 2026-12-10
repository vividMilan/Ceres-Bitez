import { useCallback, useEffect, useRef, useState } from "react";

import VolunteerRequestCard from "@/components/VolunteerRequestCard";
import { auth } from "@/firebaseConfig";
import { useNearbyRequests } from "@/hooks/useNearbyRequests";
import { useVolunteerLocation } from "@/hooks/useVolunteerLocation";
import {
    getAcceptedStatus,
    getArrivalPrompt,
    getDeliveryDestination,
    getNextStatus,
    isVolunteerTripFinished,
} from "@/services/deliveryFlow";
import {
    formatLocation,
    getDistanceKM,
    getRoute,
    isNear,
} from "@/services/locationService";
import {
    acceptRequest,
    finishVolunteerDelivery,
    subscribeToRequest,
    updateRequestStatus,
    updateVolunteerStatus,
} from "@/services/requestService";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
    ActivityIndicator,
    Alert,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import MapView, { AnimatedRegion, Marker, Polyline } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "../../styles/volunteerStyles";

export default function Index() {
    const mapRef = useRef(null);
    const arrivalAlertRef = useRef(null);
    const routeKeyRef = useRef(null);
    const lastRouteLocationRef = useRef(null);

    const volunteerId = auth.currentUser.uid;

    const animatedMarker = useRef(
        new AnimatedRegion({
            latitude: 6.9271,
            longitude: 79.8612,
        }),
    ).current;

    // States
    const [isOnline, setIsOnline] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    const [loading, setLoading] = useState(false);

    const [activeRequestId, setActiveRequestId] = useState(null);
    const [currentRequest, setCurrentRequest] = useState(null);

    const [routeCoords, setRouteCoords] = useState([]);
    const [routeInfo, setRouteInfo] = useState(null);

    const [dismissedRequestIds, setDismissedRequestIds] = useState([]);

    // Custom Hooks
    const {
        location,
        locationRef,
        loading: locationLoading,
        error: locationError,
    } = useVolunteerLocation(volunteerId);

    const {
        nearbyRequests,
        loading: requestLoading,
        error: requestError,
    } = useNearbyRequests(location, isOnline);

    const selectedRequest =
        nearbyRequests.find(
            (request) => !dismissedRequestIds.includes(request.requestId),
        ) ?? null;

    const [simulatedLocation, setSimulatedLocation] = useState(null);

    const activeLocation = simulatedLocation || location;

    // Initial Map Position
    useEffect(() => {
        if (!location || !mapRef.current) return;

        mapRef.current.animateToRegion(
            {
                ...location,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
            },
            500,
        );
    }, [location]);

    // Location Errors
    useEffect(() => {
        if (!locationError) return;

        Alert.alert("Location Error", locationError);
    }, [locationError]);

    const handleOnlineToggle = async () => {
        if (!volunteerId || loading || isBusy) return;

        const nextOnlineStatus = !isOnline;

        try {
            setLoading(true);

            await updateVolunteerStatus(volunteerId, {
                isOnline: nextOnlineStatus,
                isBusy: false,
            });

            setIsOnline(nextOnlineStatus);

            if (nextOnlineStatus) {
                setDismissedRequestIds([]);
            }
        } catch (error) {
            console.error("Online status error", error);

            Alert.alert("Error", "Unable to update your online status");
        } finally {
            setLoading(false);
        }
    };

    // Dismiss Request
    const handleCloseRequest = () => {
        if (!selectedRequest) return;

        setDismissedRequestIds((previous) => [
            ...previous,
            selectedRequest.requestId,
        ]);
    };

    // Accept Request
    const handleAccept = async () => {
        if (!selectedRequest || !volunteerId || loading || isBusy) {
            return;
        }

        console.log("Hello World ", selectedRequest);

        const acceptedStatus = getAcceptedStatus(selectedRequest);

        if (!acceptedStatus) {
            Alert.alert("Error", "Invalid deliver request");
            return;
        }

        try {
            setLoading(true);

            await acceptRequest(
                selectedRequest.requestId,
                volunteerId,
                acceptedStatus,
            );

            setActiveRequestId(selectedRequest.requestId);
            setCurrentRequest(null);

            setIsBusy(true);
            setIsOnline(false);

            setRouteCoords([]);
            setRouteInfo(false);

            routeKeyRef.current = null;
            arrivalAlertRef.current = null;
        } catch (error) {
            console.error("Accept request error", error);

            Alert.alert(
                "Unable to accept request",
                error.message || "Please try again",
            );
        } finally {
            setLoading(false);
        }
    };

    // Active request subscription
    useEffect(() => {
        if (!activeRequestId) {
            return;
        }

        const unsubscribe = subscribeToRequest(
            activeRequestId,
            (request) => {
                setCurrentRequest(request);
            },
            (error) => {
                console.error("Active request subscription error", error);
            },
        );

        return unsubscribe;
    }, [activeRequestId]);

    // Route Calculation
    useEffect(() => {
        if (!isBusy || !currentRequest || !location) return;

        const destination = formatLocation(
            getDeliveryDestination(currentRequest),
        );

        if (!destination) {
            return;
        }

        const routeKey = `${currentRequest.requestId}-${currentRequest.status}`;

        // Avoid calling Geoapify on every GPS Update
        if (routeKeyRef.current === routeKey) return;

        let cancelled = false;

        const calculateRoute = async () => {
            try {
                const startLocation =
                    lastRouteLocationRef.current ??
                    locationRef.current ??
                    location;

                const result = await getRoute(startLocation, destination);

                if (cancelled) return;

                setRouteCoords(result.coordinates);

                setRouteInfo({
                    distance: result.distance,
                    duration: result.duration,
                });

                routeKeyRef.current = routeKey;
            } catch (error) {
                console.error("Route calculation failed: ", error);

                if (!cancelled) {
                    setRouteCoords([]);
                    setRouteInfo(null);
                }
            }
        };

        calculateRoute();

        return () => {
            cancelled = true;
        };
    }, [
        isBusy,
        currentRequest?.requestId,
        currentRequest?.status,
        location,
        locationRef,
    ]);

    //  DELIVERY STATUS UPDATE
    const changeRequestStatus = useCallback(
        async (newStatus) => {
            if (!activeRequestId || !volunteerId) return;

            try {
                if (isVolunteerTripFinished(newStatus)) {
                    // Final destination: complete delivery and release volunteer
                    await finishVolunteerDelivery(
                        activeRequestId,
                        volunteerId,
                        newStatus,
                    );

                    setActiveRequestId(null);
                    setCurrentRequest(null);

                    setIsBusy(false);
                    setIsOnline(true);

                    setRouteCoords([]);
                    setRouteInfo(null);

                    routeKeyRef.current = null;
                    arrivalAlertRef.current = null;
                } else {
                    // Intermediate destination: update request status only
                    await updateRequestStatus(activeRequestId, newStatus);

                    // Allow a new route to be calculated for the next stage
                    routeKeyRef.current = null;
                }
            } catch (error) {
                console.error("Status update error: ", error);

                // Allow the arrival alert to be triggered again after failure
                arrivalAlertRef.current = null;

                Alert.alert(
                    "Update Failed",
                    error.message || "Unable to update delivery status",
                );
            }
        },
        [activeRequestId, volunteerId],
    );

    // Arrival Detection
    useEffect(() => {
        if (!isBusy || !location || !currentRequest) return;

        let cancelled = false;

        const checkArrival = async () => {
            try {
                const currentLocation = formatLocation(
                    simulatedLocation || location,
                );

                const destination = formatLocation(
                    getDeliveryDestination(currentRequest),
                );

                if (!currentLocation || !destination) {
                    console.log("Invalid arrval coordinates");
                    console.log("Current:", currentLocation);
                    console.log("Destination:", destination);
                    return;
                }

                const distance = getDistanceKM(currentLocation, destination);

                const distanceMeters = distance * 1000;

                const arrived = isNear(currentLocation, destination, 50);

                console.log("========== ARRIVAL DEBUG ==========");
                console.log("Status:", currentRequest.status);
                console.log("Current:", currentLocation);
                console.log("Destination:", destination);
                console.log("Distance:", distanceMeters.toFixed(2), "meters");
                console.log("Arrived:", arrived);
                console.log("===================================");

                if (arrived) {
                    lastRouteLocationRef.current = currentLocation;
                }

                if (cancelled || !arrived) return;

                const alertKey = `${currentRequest.requestId}-${currentRequest.status}`;

                if (arrivalAlertRef.current === alertKey) return;

                const nextStatus = getNextStatus(currentRequest);

                if (!nextStatus) return;

                arrivalAlertRef.current = alertKey;

                const prompt = getArrivalPrompt(currentRequest);

                Alert.alert(
                    prompt.title,
                    prompt.message,
                    [
                        {
                            text: "Not Yet",
                            style: "cancel",
                            onPress: () => {
                                arrivalAlertRef.current = null;
                            },
                        },
                        {
                            text: "Yes",
                            onPress: async () => {
                                await changeRequestStatus(nextStatus);
                            },
                        },
                    ],
                    {
                        cancelable: false,
                    },
                );
            } catch (error) {
                console.error("Arrival check failed: ", error);
            }
        };

        checkArrival();

        return () => {
            cancelled = true;
        };
    }, [isBusy, simulatedLocation, currentRequest, changeRequestStatus]);

    // animatedMarker
    useEffect(() => {
        if (!isBusy && location) {
            animatedMarker.setValue(location);
        }
    }, [location, isBusy, animatedMarker]);

    // Animate volunteer marker along the route
    useEffect(() => {
        if (!isBusy || routeCoords.length < 2) return;

        let cancelled = false;

        const animatedAlongRoute = async () => {
            const startLocation = routeCoords[0];

            // Start at the beginning of the route
            animatedMarker.setValue(startLocation);

            for (let i = 1; i < routeCoords.length; i++) {
                if (cancelled) return;

                const point = routeCoords[i];

                const finished = await new Promise((resolve) => {
                    animatedMarker
                        .timing({
                            latitude: point.latitude,
                            longitude: point.longitude,
                            duration: 80,
                            useNativeDriver: false,
                        })
                        .start(({ finished }) => resolve(finished));
                });

                if (!finished || cancelled) return;

                lastRouteLocationRef.current = point;
                setSimulatedLocation(point);
            }
        };

        animatedAlongRoute();

        return () => {
            ((cancelled = true), animatedMarker.stopAnimation());
        };
    }, [isBusy, routeCoords, animatedMarker]);

    // LOADING UI
    if (locationLoading && !location) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.statusCard}>
                    <ActivityIndicator size={"large"} />
                    <Text style={styles.statusText}>
                        Getting current location...
                    </Text>
                </View>
            </SafeAreaView>
        );
    }

    // Main UI
    return (
        <SafeAreaView style={styles.container}>
            <MapView
                ref={mapRef}
                style={{ flex: 1 }}
                initialRegion={{
                    latitude: location?.latitude ?? 6.9271,
                    longitude: location?.longitude ?? 79.8612,
                    latitudeDelta: 0.05,
                    longitudeDelta: 0.05,
                }}
                showsUserLocation
                showsCompass
            >
                {isBusy && routeCoords.length > 0 ? (
                    <Marker.Animated coordinate={animatedMarker}>
                        <View
                            style={{
                                backgroundColor: "white",
                                padding: 8,
                                borderRadius: 25,
                                elevation: 5,
                            }}
                        >
                            <Ionicons name="bicycle" size={25} color="blue" />
                        </View>
                    </Marker.Animated>
                ) : (
                    location && <Marker coordinate={location} />
                )}

                {routeCoords.length > 0 && (
                    <Polyline
                        coordinates={routeCoords}
                        strokeWidth={5}
                        strokeColor="blue"
                    />
                )}
            </MapView>

            <Ionicons
                style={styles.menuButton}
                name="menu"
                size={24}
                color="black"
            />

            {!isBusy && (
                <TouchableOpacity
                    onPress={handleOnlineToggle}
                    disabled={loading}
                    style={isOnline ? styles.stopButton : styles.goButton}
                >
                    {loading ? (
                        <ActivityIndicator color="white" />
                    ) : (
                        <Text style={styles.buttonText}>
                            {isOnline ? "Stop" : "GO"}
                        </Text>
                    )}
                </TouchableOpacity>
            )}

            {isOnline && requestLoading && !isBusy && (
                <View style={styles.statusCard}>
                    <ActivityIndicator />

                    <Text style={styles.statusText}>
                        Finding nearby requests...
                    </Text>
                </View>
            )}

            {requestError && isOnline && (
                <View style={styles.statusCard}>
                    <Text style={styles.statusText}>
                        Unable to load nearby requests
                    </Text>
                </View>
            )}

            {isOnline && !isBusy && !requestLoading && !selectedRequest && (
                <View style={styles.statusCard}>
                    <Text style={styles.statusText}>
                        No nearby requests found.
                    </Text>
                </View>
            )}

            {isOnline && !isBusy && selectedRequest && (
                <VolunteerRequestCard
                    request={selectedRequest}
                    onAccept={handleAccept}
                    onClose={handleCloseRequest}
                    loading={loading}
                />
            )}

            {isBusy && currentRequest && (
                <View style={styles.statusCard}>
                    <Text style={styles.statusTitle}>Active Delivery</Text>

                    <Text style={styles.statusText}>
                        {currentRequest.type === "home"
                            ? "Home Request"
                            : "Student Request"}
                    </Text>

                    <Text style={styles.statusText}>
                        Status: {currentRequest.status}
                    </Text>

                    {routeInfo && (
                        <Text style={styles.statusText}>
                            Route: {routeInfo.distance.toFixed(2)} km .{" "}
                            {Math.round(routeInfo.duration)} minutes
                        </Text>
                    )}
                </View>
            )}
        </SafeAreaView>
    );
}

// export default function Index() {
//     const mapRef = useRef(null);
//     const [currentRegion, setCurrentRegion] = useState(null);
//     const [currentLocation, setCurrentLocation] = useState(null);
//     const currentLocationRef = useRef(null);

//     const fakeGPS = useRef(null);
//     const [routeCoords, setRouteCoords] = useState([]);

//     const [isOnline, setIsOnline] = useState(false);
//     const [showRequestCard, setShowRequestCard] = useState(true);
//     const [loading, setLoading] = useState(false);
//     const [nearbyRequests, setNearbyRequests] = useState([]);
//     const [currentRequestId, setCurrentRequestId] = useState(null);
//     const [currentRequest, setCurrentRequest] = useState(null);
//     const [isBusy, setIsBusy] = useState(false);

//     const acceptTimeout = useRef(null);

//     const volunteerId = auth.currentUser.uid;

//     const updateLocation = (coords) => {
//         setCurrentLocation(coords);
//         currentLocationRef.current = coords;
//     };

//     const formatLocation = (geoPoint) => {
//         if (!geoPoint) return null;

//         return {
//             latitude: geoPoint.latitude,
//             longitude: geoPoint.longitude,
//         };
//     };

//     useEffect(() => {
//         const getCurrentLocation = async () => {
//             try {
//                 const { status } =
//                     await Location.requestForegroundPermissionsAsync();

//                 if (status !== "granted") {
//                     Alert.alert("Location Permission is required");
//                     return;
//                 }

//                 const location = await Location.getCurrentPositionAsync({
//                     accuracy: Location.Accuracy.High,
//                 });

//                 const { latitude, longitude } = location.coords;

//                 const region = {
//                     latitude,
//                     longitude,
//                     latitudeDelta: 0.1,
//                     longitudeDelta: 0.1,
//                 };

//                 setCurrentRegion(region);
//                 updateLocation({ latitude, longitude });

//                 const volunteerRef = doc(db, "volunteer", volunteerId);

//                 await updateDoc(volunteerRef, {
//                     location: {
//                         latitude,
//                         longitude,
//                     },
//                 });

//                 mapRef.current?.animateToRegion(region, 500);
//             } catch (error) {
//                 console.log("From getCurrentLocation : ", error);
//             }
//         };

//         getCurrentLocation();
//     }, []);

//     useEffect(() => {
//         if (!currentRequestId) return;

//         const fetchRequest = async () => {
//             const requestSnap = await getDoc(
//                 doc(db, "requests", currentRequestId),
//             );

//             const request = {
//                 requestId: requestSnap.id,
//                 ...requestSnap.data(),
//             };

//             setCurrentRequest(request);
//         };

//         fetchRequest();
//     }, [currentRequestId]);

//     const handleButton = async () => {
//         try {
//             const volunteerRef = doc(db, "volunteer", auth.currentUser.uid);

//             if (volunteerRef) {
//                 await updateDoc(volunteerRef, {
//                     isOnline: isOnline,
//                 });
//                 setIsOnline(!isOnline);
//             }
//         } catch (error) {
//             console.log("from: handleButton: ", error);
//         }
//     };

//     const handleAccept = async () => {
//         let newStatus = null;

//         const requestRef = doc(db, "requests", currentRequestId);

//         const request = (await getDoc(requestRef)).data();

//         if (request.type === "home") {
//             if (request.status === "packed") {
//                 newStatus = "rv-accepted";
//             }

//             if (request.status === "prepared") {
//                 newStatus = "nv-accepted";
//             }
//         }

//         if (request.type === "student") {
//             if (request.status === "packed") {
//                 newStatus = "v-accepted";
//             }
//         }

//         if (!newStatus) return;

//         await updateDoc(requestRef, {
//             status: newStatus,
//             volunteerId: volunteerId,
//         });

//         setIsBusy(true);
//         setShowRequestCard(false);
//         setIsOnline(false);
//     };

//     useEffect(() => {
//         if (isOnline === false) return;

//         const q = query(
//             collection(db, "requests"),
//             where("status", "in", readyForDelivery),
//         );

//         const unsubscribe = onSnapshot(q, (snapshot) => {
//             const requests = [];
//             snapshot.forEach((doc) => {
//                 requests.push({
//                     requestId: doc.id,
//                     ...doc.data(),
//                 });
//             });

//             filterNearbyRequests(requests);
//         });

//         return () => unsubscribe();
//     }, [isOnline]);

//     useEffect(() => {
//         if (!currentRequestId) return;

//         const requestRef = doc(db, "requests", currentRequestId);

//         const unsubscribe = onSnapshot(requestRef, (snapshot) => {
//             if (!snapshot.exists()) return;

//             const request = {
//                 requestId: snapshot.id,
//                 ...snapshot.data(),
//             };

//             setCurrentRequest(request);

//             if (request.type === "home") {
//                 if (request.status === "rv-accepted") {
//                     navigateToRestaurant(request);
//                 }

//                 if (request.status === "r-picked-up") {
//                     navigateToNGO(request);
//                 }

//                 if (request.status === "nv-accepted") {
//                     navigateToNGO(request);
//                 }

//                 if (request.status === "n-picked-up") {
//                     navigateToHome(request);
//                 }
//             }

//             if (request.type === "student") {
//                 if (request.status === "v-accepted") {
//                     navigateToRestaurant(request);
//                 }

//                 if (request.status === "picked") {
//                     navigateToStudent(request);
//                 }
//             }
//         });

//         return () => unsubscribe();
//     }, [currentRequestId]);

//     const getRoute = async (start, end) => {
//         if (!start || !end) return;

//         try {
//             const apiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY;

//             const url = `https://api.geoapify.com/v1/routing?waypoints=${start.latitude},${start.longitude}|${end.latitude},${end.longitude}&mode=drive&apiKey=${apiKey}`;

//             const res = await fetch(url);
//             const data = await res.json();

//             const route = data.features[0].geometry.coordinates[0].map(
//                 ([lng, lat]) => ({
//                     latitude: lat,
//                     longitude: lng,
//                 }),
//             );

//             setRouteCoords(route);
//         } catch (error) {
//             console.log(error.message);
//         }
//     };

//     /*---------------------- Navigation Handling ----------------------*/

//     const navigateToRestaurant = (request) => {
//         getRoute(currentLocationRef.current, request.restuarant.location);
//     };

//     const navigateToNGO = (request) => {
//         getRoute(currentLocationRef.current, request.NGO.location);
//     };

//     const navigateToHome = (request) => {
//         getRoute(currentLocationRef.current, request.home.location);
//     };

//     const navigateToStudent = (request) => {
//         getRoute(currentLocationRef.current, request.student.location);
//     };

//     const filterNearbyRequests = async (requests) => {
//         if (!requests || !currentLocation) return;

//         const nearby = [];

//         for (const request of requests) {
//             let destination = null;

//             if (request.type === "home") {
//                 if (request.status === "packed") {
//                     destination = formatLocation(request.restuarant.location);
//                 }

//                 if (request.status === "prepared") {
//                     destination = formatLocation(request.NGO.location);
//                 }
//             }

//             if (request.type === "student") {
//                 if (request.status === "packed") {
//                     destination = formatLocation(request.restuarant.location);
//                 }

//                 if (request.status === "picked") {
//                     destination = formatLocation(request.student.location);
//                 }
//             }

//             if (!destination) continue;

//             const distance = await getDistanceKM(currentLocation, destination);

//             if (distance < 10) {
//                 nearby.push({
//                     requestId: request.requestId,
//                     distance: distance,
//                     ...request,
//                 });
//             }
//         }

//         // Sort the nearbyRequests distance acsending
//         nearby.sort((a, b) => a.distance - b.distance);

//         const formattedNearby = nearby.map((item) => ({
//             ...item,
//             distance: item.distance.toFixed(2),
//         }));

//         setNearbyRequests(formattedNearby);

//         console.log(formattedNearby);

//         if (nearby.length) {
//             setCurrentRequestId(formattedNearby[0].requestId);

//             if (!currentRequestId) {
//                 setCurrentRequestId(formattedNearby[0].requestId);
//                 setShowRequestCard(true);
//             }
//         }
//     };

//     const getDistanceKM = async (start, end) => {
//         try {
//             const apiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY;

//             const url = `https://api.geoapify.com/v1/routing?waypoints=${start.latitude},${start.longitude}|${end.latitude},${end.longitude}&mode=drive&apiKey=${apiKey}`;

//             const response = await fetch(url);

//             const data = await response.json();

//             return data.features[0].properties.distance / 1000;
//         } catch (error) {
//             console.log("getDistanceKM : ", error, "start & End", start, end);
//         }
//     };

//     /*-------------------------------- GPS Simulation --------------------*/

//     // Simulate Rider
//     useEffect(() => {
//         if (routeCoords.length > 0) {
//             simulateRider();
//         }

//         return () => stopFakeTracking();
//     }, [routeCoords]);

//     const simulateRider = async () => {
//         let index = 0;

//         fakeGPS.current = setInterval(async () => {
//             if (index >= routeCoords.length) {
//                 clearInterval(fakeGPS.current);
//                 return;
//             }

//             const point = routeCoords[index];
//             setCurrentLocation({
//                 latitude: point.latitude,
//                 longitude: point.longitude,
//             });

//             const volunteerRef = doc(db, "volunteer", volunteerId);

//             await updateDoc(volunteerRef, {
//                 location: point,
//                 lastUpdated: new Date(),
//             });

//             updateLocation(point);

//             index++;
//         }, 200);
//     };

//     const stopFakeTracking = () => {
//         if (fakeGPS.current) {
//             clearInterval(fakeGPS.current);
//             fakeGPS.current = null;
//         }
//     };

//     /*------------------------- checking proximity ----------------------------*/

//     const isNear = (a, b, threshold = 0.0005) => {
//         if (!a || !b) return false;

//         return (
//             Math.abs(a.latitude - b.latitude) < threshold &&
//             Math.abs(a.longitude - b.longitude) < threshold
//         );
//     };

//     useEffect(() => {
//         if (!currentLocation || !currentRequest) return;

//         let destination = null;

//         if (currentRequest.type === "home") {
//             if (currentRequest.status === "rv-accepted") {
//                 destination = currentRequest.restuarant.location;
//                 const arrived = isNear(currentLocation, destination);

//                 if (arrived) {
//                     Alert.alert(
//                         "Pick up conformation",
//                         "Picked up the food ?",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () =>
//                                     changeRequestStatus("r-picked-up"),
//                             },
//                         ],
//                     );
//                 }
//             }

//             if (currentRequest.status === "r-picked-up") {
//                 destination = currentRequest.NGO.location;
//                 const arrived = isNear(currentLocation, destination);

//                 if (arrived) {
//                     Alert.alert(
//                         "Drop Conformation",
//                         "Did the NGO collected the food",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () => changeRequestStatus("checking"),
//                             },
//                         ],
//                     );

//                     setIsBusy(false);
//                     setRouteCoords([]);
//                     setIsOnline(true);
//                     setShowRequestCard(false);
//                 }
//             }

//             if (currentRequest.status === "nv-accepted") {
//                 destination = currentRequest.NGO.location;
//                 const arrived = isNear(currentLocation, destination);

//                 if (arrived) {
//                     Alert.alert(
//                         "Pick up confirmation",
//                         "Did you picked up the food ??",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () =>
//                                     changeRequestStatus("n-picked-up"),
//                             },
//                         ],
//                     );

//                     setIsBusy(false);
//                     setRouteCoords([]);
//                     setIsOnline(true);
//                     setShowRequestCard(false);
//                 }
//             }

//             if (currentRequest.status === "n-picked-up") {
//                 destination = currentRequest.home.location;
//                 const arrived = isNear(currentLocation, destination);

//                 console.log(arrived);

//                 if (arrived) {
//                     Alert.alert(
//                         "Delivery Notification",
//                         "Did you deliver the food ?",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () => changeRequestStatus("delivered"),
//                             },
//                         ],
//                     );
//                     setIsBusy(false);
//                     setRouteCoords([]);
//                     setIsOnline(true);
//                     setShowRequestCard(false);
//                 }
//             }
//         }

//         if (currentRequest.type === "student") {
//             if (currentRequest.status === "v-accepted") {
//                 destination = currentRequest.restuarant.location;
//                 const arrived = isNear(currentLocation, destination);

//                 console.log("student : ", arrived);

//                 if (arrived) {
//                     Alert.alert(
//                         "Pick Up Notification",
//                         "Did you picked the food ?",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () => changeRequestStatus("picked"),
//                             },
//                         ],
//                     );
//                     setIsBusy(false);
//                     setRouteCoords([]);
//                     setIsOnline(true);
//                     setShowRequestCard(false);
//                 }
//             }

//             if (currentRequest.status === "picked") {
//                 destination = currentRequest.student.location;
//                 const arrived = isNear(currentLocation, destination);
//                 console.log("student : ", arrived);

//                 if (arrived) {
//                     Alert.alert(
//                         "Delivery Notification",
//                         "Did you deliver the food ?",
//                         [
//                             {
//                                 text: "Yes",
//                                 onPress: () => changeRequestStatus("delivered"),
//                             },
//                         ],
//                     );
//                     setIsBusy(false);
//                     setRouteCoords([]);
//                     setIsOnline(true);
//                     setShowRequestCard(false);
//                 }
//             }
//         }

//         if (!destination) return;
//     }, [currentLocation]);

//     const changeRequestStatus = async (newStatus) => {
//         const requestRef = doc(db, "requests", currentRequestId);

//         await updateDoc(requestRef, {
//             status: newStatus,
//         });
//     };

//     const handleCloseRequest = () => {
//         if (nearbyRequests.length === 0) return;

//         const updatedRequests = nearbyRequests.slice(1); // remove the first element

//         setNearbyRequests(updatedRequests);

//         if (updatedRequests.length > 0) {
//             setCurrentRequestId(updatedRequests[0].requestId);
//             setShowRequestCard(true);
//         } else {
//             setCurrentRequestId(null);
//             setShowRequestCard(false);
//         }
//     };

//     return (
//         <SafeAreaView style={{ flex: 1 }}>
//             <MapView
//                 ref={mapRef}
//                 initialRegion={currentRegion}
//                 style={StyleSheet.absoluteFillObject}
//             >
//                 {routeCoords.length > 0 && (
//                     <Polyline
//                         coordinates={routeCoords}
//                         strokeWidth={5}
//                         strokeColor="blue"
//                     />
//                 )}

//                 {currentLocation && <Marker coordinate={currentLocation} />}
//             </MapView>
//             <Ionicons
//                 style={styles.menuButton}
//                 name="menu"
//                 size={24}
//                 color="black"
//             />

//             {isBusy === false && (
//                 <TouchableOpacity
//                     onPress={handleButton}
//                     style={isOnline ? styles.stopButton : styles.goButton}
//                 >
//                     <Text
//                         style={[
//                             { color: Colors.default.background, fontSize: 20 },
//                         ]}
//                     >
//                         {isOnline ? "Stop" : "GO"}
//                     </Text>
//                 </TouchableOpacity>
//             )}

//             {currentRequest?.type === "home" &&
//                 currentRequest.status === "packed" &&
//                 showRequestCard && (
//                     <View style={styles.cardContainer}>
//                         <View style={styles.requestCard}>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "space-between",
//                                 }}
//                             >
//                                 <View
//                                     style={{
//                                         flexDirection: "row",
//                                         alignItems: "center",
//                                         backgroundColor: Colors.default.primary,
//                                         borderRadius: 10,
//                                         paddingHorizontal: 12,
//                                         paddingVertical: 4,
//                                         alignSelf: "flex-start",
//                                         justifyContent: "center",
//                                         gap: 4,
//                                     }}
//                                 >
//                                     <Entypo
//                                         name="home"
//                                         size={12}
//                                         color="white"
//                                     />
//                                     <Text
//                                         style={{
//                                             fontFamily: fonts.semiBold,
//                                             color: "white",
//                                             fontSize: 12,
//                                         }}
//                                     >
//                                         Home Request
//                                     </Text>
//                                 </View>
//                                 <FontAwesome
//                                     name="close"
//                                     size={24}
//                                     color="#d41515ff"
//                                     onPress={handleCloseRequest}
//                                 />
//                             </View>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "center",
//                                     gap: "8",
//                                     alignItems: "center",
//                                     alignSelf: "flex-start",
//                                 }}
//                             >
//                                 <Ionicons
//                                     name="restaurant"
//                                     size={24}
//                                     color="black"
//                                 />
//                                 <Text style={{ fontFamily: fonts.regular }}>
//                                     {currentRequest.restuarant?.restaurantName}
//                                 </Text>
//                             </View>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "center",
//                                     gap: "8",
//                                     alignItems: "center",
//                                     alignSelf: "flex-start",
//                                 }}
//                             >
//                                 <FontAwesome6
//                                     name="location-dot"
//                                     size={24}
//                                     color="black"
//                                 />
//                                 <Text style={{ fontFamily: fonts.regular }}>
//                                     {currentRequest.NGO?.ngoName}
//                                 </Text>
//                             </View>
//                             <TouchableOpacity
//                                 onPress={handleAccept}
//                                 style={globalStyles.button}
//                             >
//                                 <Text style={globalStyles.buttonText}>
//                                     Accept
//                                 </Text>
//                             </TouchableOpacity>
//                         </View>
//                     </View>
//                 )}

//             {currentRequest?.type === "home" &&
//                 currentRequest.status === "prepared" &&
//                 showRequestCard && (
//                     <View style={styles.cardContainer}>
//                         <View style={styles.requestCard}>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "space-between",
//                                 }}
//                             >
//                                 <View
//                                     style={{
//                                         flexDirection: "row",
//                                         alignItems: "center",
//                                         backgroundColor: Colors.default.primary,
//                                         borderRadius: 10,
//                                         paddingHorizontal: 12,
//                                         paddingVertical: 4,
//                                         alignSelf: "flex-start",
//                                         justifyContent: "center",
//                                         gap: 4,
//                                     }}
//                                 >
//                                     <Entypo
//                                         name="home"
//                                         size={12}
//                                         color="white"
//                                     />
//                                     <Text
//                                         style={{
//                                             fontFamily: fonts.semiBold,
//                                             color: "white",
//                                             fontSize: 12,
//                                         }}
//                                     >
//                                         Home Request
//                                     </Text>
//                                 </View>
//                                 <FontAwesome
//                                     name="close"
//                                     size={24}
//                                     color="#d41515ff"
//                                     onPress={handleCloseRequest}
//                                 />
//                             </View>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "center",
//                                     gap: "8",
//                                     alignItems: "center",
//                                     alignSelf: "flex-start",
//                                 }}
//                             >
//                                 <FontAwesome6
//                                     name="building-ngo"
//                                     size={24}
//                                     color="black"
//                                 />
//                                 <Text style={{ fontFamily: fonts.regular }}>
//                                     {currentRequest.NGO?.ngoName}
//                                 </Text>
//                             </View>
//                             <View
//                                 style={{
//                                     display: "flex",
//                                     flexDirection: "row",
//                                     justifyContent: "center",
//                                     gap: "8",
//                                     alignItems: "center",
//                                     alignSelf: "flex-start",
//                                 }}
//                             >
//                                 <FontAwesome6
//                                     name="location-dot"
//                                     size={24}
//                                     color="black"
//                                 />
//                                 <Text style={{ fontFamily: fonts.regular }}>
//                                     {currentRequest.home?.name}
//                                 </Text>
//                             </View>
//                             <TouchableOpacity
//                                 onPress={handleAccept}
//                                 style={globalStyles.button}
//                             >
//                                 <Text style={globalStyles.buttonText}>
//                                     Accept
//                                 </Text>
//                             </TouchableOpacity>
//                         </View>
//                     </View>
//                 )}

//             {currentRequest?.type === "student" && showRequestCard && (
//                 <View style={styles.cardContainer}>
//                     <View style={styles.requestCard}>
//                         <View
//                             style={{
//                                 display: "flex",
//                                 flexDirection: "row",
//                                 justifyContent: "space-between",
//                             }}
//                         >
//                             <View
//                                 style={{
//                                     flexDirection: "row",
//                                     alignItems: "center",
//                                     backgroundColor: Colors.default.primary,
//                                     borderRadius: 10,
//                                     paddingHorizontal: 12,
//                                     paddingVertical: 4,
//                                     alignSelf: "flex-start",
//                                     justifyContent: "center",
//                                     gap: 4,
//                                 }}
//                             >
//                                 <FontAwesome6
//                                     name="graduation-cap"
//                                     size={24}
//                                     color="white"
//                                 />
//                                 <Text
//                                     style={{
//                                         fontFamily: fonts.semiBold,
//                                         color: "white",
//                                         fontSize: 12,
//                                     }}
//                                 >
//                                     Student Request
//                                 </Text>
//                             </View>
//                             <FontAwesome
//                                 name="close"
//                                 size={24}
//                                 color="#d41515ff"
//                                 onPress={handleCloseRequest}
//                             />
//                         </View>
//                         <View
//                             style={{
//                                 display: "flex",
//                                 flexDirection: "row",
//                                 justifyContent: "center",
//                                 gap: "8",
//                                 alignItems: "center",
//                                 alignSelf: "flex-start",
//                             }}
//                         >
//                             <Ionicons
//                                 name="restaurant"
//                                 size={24}
//                                 color="black"
//                             />
//                             <Text style={{ fontFamily: fonts.regular }}>
//                                 {currentRequest.restuarant?.restaurantName}
//                             </Text>
//                         </View>
//                         <View
//                             style={{
//                                 display: "flex",
//                                 flexDirection: "row",
//                                 justifyContent: "center",
//                                 gap: "8",
//                                 alignItems: "center",
//                                 alignSelf: "flex-start",
//                             }}
//                         >
//                             <FontAwesome6
//                                 name="location-dot"
//                                 size={24}
//                                 color="black"
//                             />
//                             <Text style={{ fontFamily: fonts.regular }}>
//                                 {currentRequest.student?.name}
//                             </Text>
//                         </View>
//                         <TouchableOpacity
//                             onPress={handleAccept}
//                             style={globalStyles.button}
//                         >
//                             <Text style={globalStyles.buttonText}>Accept</Text>
//                         </TouchableOpacity>
//                     </View>
//                 </View>
//             )}
//         </SafeAreaView>
//     );
// }

// const styles = StyleSheet.create({
//     menuButton: {
//         backgroundColor: "white",
//         position: "absolute",
//         padding: 15,
//         borderRadius: 100,
//         top: "5%",
//         left: "5%",
//         zIndex: 1,
//     },
//     goButton: {
//         padding: 30,
//         position: "absolute",
//         zIndex: 1,
//         bottom: "7%",
//         left: "50%",
//         borderColor: "white",
//         borderWidth: 5,
//         marginInline: "auto",
//         transform: [{ translateX: "-50%" }],
//         backgroundColor: Colors.default.primary,
//         borderRadius: 100,
//     },
//     stopButton: {
//         padding: 30,
//         position: "absolute",
//         zIndex: 1,
//         bottom: "7%",
//         left: "50%",
//         borderColor: "white",
//         borderWidth: 5,
//         marginInline: "auto",
//         transform: [{ translateX: "-50%" }],
//         backgroundColor: "red",
//         borderRadius: 100,
//     },
//     cardContainer: {
//         position: "absolute",
//         zIndex: 100,
//         bottom: 20,
//         width: "90%",
//         alignSelf: "center",
//     },
//     requestCard: {
//         backgroundColor: "#ffffffe2",
//         gap: 12,
//         padding: 15,
//         borderRadius: 12,
//     },
// });
