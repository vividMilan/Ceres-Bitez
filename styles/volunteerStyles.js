import { fonts } from "@/constants/fonts";
import { Colors } from "@/constants/theme";
import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
    container: {
        flex: 1,
    },

    menuButton: {
        position: "absolute",
        top: "5%",
        left: "5%",
        zIndex: 10,
        backgroundColor: "white",
        padding: 15,
        borderRadius: 100,
        overflow: "hidden",
    },

    goButton: {
        position: "absolute",
        zIndex: 10,
        bottom: "7%",
        alignSelf: "center",
        width: 85,
        height: 85,
        borderWidth: 5,
        borderColor: "white",
        backgroundColor: Colors.default.primary,
        borderRadius: 100,
        justifyContent: "center",
        alignItems: "center",
    },

    stopButton: {
        position: "absolute",
        zIndex: 10,
        bottom: "7%",
        alignSelf: "center",
        width: 85,
        height: 85,
        borderWidth: 5,
        borderColor: "white",
        backgroundColor: "red",
        borderRadius: 100,
        justifyContent: "center",
        alignItems: "center",
    },

    buttonText: {
        color: "white",
        fontSize: 20,
        fontFamily: fonts.semiBold,
    },

    statusCard: {
        position: "absolute",
        bottom: 130,
        left: 15,
        right: 15,
        padding: 16,
        borderRadius: 12,
        backgroundColor: "white",
        elevation: 5,
    },

    statusTitle: {
        fontFamily: fonts.semiBold,
        fontSize: 17,
        color: "black",
    },

    statusText: {
        fontFamily: fonts.regular,
        fontSize: 14,
        color: "#555",
        marginTop: 5,
    },
});
