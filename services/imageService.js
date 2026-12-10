import { decode } from "base64-arraybuffer";
import * as FileSystem from "expo-file-system/legacy";

import { supabase } from "@/supabaseConfig";

export const uploadImage = async (imageUri, { bucket, folder, prefix }) => {
    if (!imageUri) {
        throw new Error("Please select an image.");
    }

    try {
        const extension = imageUri.split("?")[0].split(".").pop().toLowerCase();

        const mimeTypes = {
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
            heic: "image/heic",
        };

        const contentType = mimeTypes[extension] || "image/jpeg";
        const fileExtension = mimeTypes[extension] ? extension : "jpg";

        // Read image as Base64
        const base64 = await FileSystem.readAsStringAsync(imageUri, {
            encoding: FileSystem.EncodingType.Base64,
        });

        // Convert Base64 to binary
        const arrayBuffer = decode(base64);

        // Generate unique filename
        const fileName = `${prefix}_${Date.now()}.${fileExtension}`;
        const filePath = `${folder}/${fileName}`;

        // Upload image
        const { data, error } = await supabase.storage
            .from(bucket)
            .upload(filePath, arrayBuffer, {
                contentType,
                upsert: true,
            });

        if (error) {
            throw error;
        }

        console.log("Uploaded image:", data);

        // Get public URL
        const { data: publicData } = supabase.storage
            .from(bucket)
            .getPublicUrl(filePath);

        return publicData.publicUrl;
    } catch (error) {
        console.error("Image upload failed:", error);
        throw error;
    }
};
