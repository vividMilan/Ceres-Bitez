import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import Entypo from "@expo/vector-icons/Entypo";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import Ionicons from "@expo/vector-icons/Ionicons";

import { fonts } from "@/constants/fonts";
import { globalStyles } from "@/constants/globalStyle";
import { Colors } from "@/constants/theme";

export default function VolunteerRequestCard({
    request,
    onAccept,
    onClose,
    loading,
}) {
    if (!request) return null;

    const isHome = request.type === "home";
    const isPrepared = isHome && request.status === "prepared";

    const sourceName = isPrepared
        ? request.NGO?.ngoName
        : request.restuarant?.restaurantName;

    const destinationName = isPrepared
        ? request.home?.name
        : isHome
          ? request.NGO?.ngoName
          : request.student?.name;

    return (
        <View style={styles.container}>
            <View style={styles.card}>
                <View style={styles.header}>
                    <View style={styles.typeBadge}>
                        {isHome ? (
                            <Entypo name="home" size={14} color="white" />
                        ) : (
                            <FontAwesome6
                                name="graduation-cap"
                                size={14}
                                color="white"
                            />
                        )}

                        <Text style={styles.typeText}>
                            {isHome ? "Home Request" : "Student Request"}
                        </Text>
                    </View>

                    <TouchableOpacity onPress={onClose}>
                        <FontAwesome name="close" size={24} color="#d41515" />
                    </TouchableOpacity>
                </View>

                <View style={styles.locationRow}>
                    {isPrepared ? (
                        <FontAwesome6
                            name="building-ngo"
                            size={22}
                            color="black"
                        />
                    ) : (
                        <Ionicons name="restaurant" size={22} color="black" />
                    )}

                    <Text style={styles.locationText}>
                        {sourceName || "Pickup location"}
                    </Text>
                </View>

                <View style={styles.locationRow}>
                    <FontAwesome6 name="location-dot" size={22} color="black" />

                    <Text style={styles.locationText}>
                        {destinationName || "Destination"}
                    </Text>
                </View>

                <Text style={styles.distance}>
                    {request.distance.toFixed(2)} km away
                </Text>

                <TouchableOpacity
                    onPress={onAccept}
                    disabled={loading}
                    style={[
                        globalStyles.button,
                        loading && styles.disabledButton,
                    ]}
                >
                    <Text style={globalStyles.buttonText}>
                        {loading ? "Accepting..." : "Accept"}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: "absolute",
        zIndex: 100,
        bottom: 20,
        width: "90%",
        alignSelf: "center",
    },
    card: {
        backgroundColor: "#ffffffeF",
        gap: 12,
        padding: 15,
        borderRadius: 12,
        elevation: 5,
    },
    header: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    typeBadge: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: Colors.default.primary,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 5,
        gap: 5,
    },
    typeText: {
        fontFamily: fonts.semiBold,
        color: "white",
        fontSize: 12,
    },
    locationRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    locationText: {
        fontFamily: fonts.regular,
        fontSize: 14,
        color: "black",
    },
    distance: {
        fontFamily: fonts.regular,
        color: "#666",
        fontSize: 12,
    },
    disabledButton: {
        opacity: 0.5,
    },
});
