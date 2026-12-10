import { getUserData } from "@/app/(auth)/authController/authMethods";
import Spinner from "@/components/Spinner";
import { fontSizes } from "@/constants/fonts";
import { globalStyles } from "@/constants/globalStyle";
import { Colors } from "@/constants/theme";
import { db } from "@/firebaseConfig";
import Entypo from "@expo/vector-icons/Entypo";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";

import { useRouter } from "expo-router";
import {
    addDoc,
    collection,
    serverTimestamp,
    Timestamp,
} from "firebase/firestore";
import { useState } from "react";
import {
    Alert,
    Image,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { uploadImage } from "../../../../services/imageService";

const preference = ["Non-Veg", "Veg"];

export default function Index() {
    const [name, setName] = useState("");
    const [quantity, setQuantity] = useState(null);
    const [vegNonVeg, setVegNonVeg] = useState("");
    const [loading, setLoading] = useState(false);
    const [imageUri, setImageUri] = useState(null);
    const [price, setPrice] = useState(null);

    const router = useRouter();

    const { userData, loading: userDataLoading } = getUserData();

    const openCamera = async () => {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();

        if (status !== "granted") {
            Alert.alert("Camera Permission Requred");
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            cameraType: ImagePicker.CameraType.back,
            allowsEditing: true,
            quality: 0.8,
        });

        if (!result.canceled) {
            setImageUri(result.assets[0].uri);
        }
    };

    const openGallery = async () => {
        const { status } =
            await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (status !== "granted") {
            Alert.alert("Gallery Permission Required");
            return;
        }

        const results = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: false,
            quality: 0.8,
        });

        if (!results.canceled) {
            setImageUri(results.assets[0].uri);
        }
    };

    const selectImage = () => {
        Alert.alert(
            "Select Image",
            "Choose the source for image",
            [
                {
                    text: "Camera",
                    onPress: openCamera,
                },
                {
                    text: "Gallery",
                    onPress: openGallery,
                },
                {
                    text: "Cancel",
                    style: "cancel",
                },
            ],
            { cancelable: true },
        );
    };

    const handleAddFood = async () => {
        setLoading(true);

        if (!userData) {
            Alert.alert("User Not Found");
            return;
        }

        try {
            const restuarantId = userData.uid;

            const imageUrl = await uploadImage(imageUri, {
                bucket: "food-images",
                folder: "foods",
                prefix: "food",
            });
            const notSuitableAt = Timestamp.fromMillis(
                Date.now() + 3 * 60 * 60 * 1000,
            );

            await addDoc(collection(db, "foods"), {
                name,
                quantity: Number(quantity),
                vegNonVeg,
                restuarantId: restuarantId,
                imageUrl,
                createdAt: serverTimestamp(),
                notSuitableAt,
                unitPrice: Number(price),
            });

            Alert.alert("Food Added Sucessfully");

            setName("");
            setQuantity(null);
            setVegNonVeg("");
            setImageUri(null);
            router.navigate("/restuarant/(tabs)/home");
        } catch (error) {
            console.log(error);
        } finally {
            setLoading(false);
        }
    };

    if (userDataLoading) {
        return <Spinner />;
    }

    return (
        <SafeAreaView style={globalStyles.container}>
            <Text style={globalStyles.titleText}>Add Food</Text>
            <ScrollView>
                <TextInput
                    style={globalStyles.input}
                    placeholder="Name"
                    value={name}
                    onChangeText={setName}
                />

                <TextInput
                    style={globalStyles.input}
                    placeholder="Quantity"
                    value={quantity}
                    onChangeText={setQuantity}
                    keyboardType="numeric"
                />

                <TextInput
                    style={globalStyles.input}
                    placeholder="Set Price"
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="numeric"
                />

                <Pressable
                    onPress={selectImage}
                    style={globalStyles.cameraClick}
                >
                    {imageUri ? (
                        <Image
                            source={{ uri: imageUri }}
                            resizeMode="cover"
                            style={{ width: 100, height: 100 }}
                        />
                    ) : (
                        <Entypo
                            name="camera"
                            size={72}
                            color={Colors.default.inputText}
                        />
                    )}
                    <Text
                        style={{
                            fontSize: fontSizes.regular,
                            color: Colors.default.inputText,
                        }}
                    >
                        Upload Food Picture
                    </Text>
                </Pressable>

                <View>
                    <Picker
                        selectedValue={vegNonVeg}
                        onValueChange={(value) => setVegNonVeg(value)}
                    >
                        <Picker.Item
                            style={{ color: Colors.default.inputText }}
                            label="Veg / Non-Veg"
                        />

                        {preference.map((item, index) => (
                            <Picker.Item
                                key={index}
                                label={item}
                                value={item}
                            />
                        ))}
                    </Picker>
                </View>

                <TouchableOpacity
                    onPress={handleAddFood}
                    style={[globalStyles.button, { marginTop: "auto" }]}
                >
                    <Text style={globalStyles.buttonText}>
                        {loading ? "Adding Food..." : "Add Food"}
                    </Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}
