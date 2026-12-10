import {
    collection,
    deleteField,
    doc,
    onSnapshot,
    query,
    runTransaction,
    updateDoc,
    where,
} from "firebase/firestore";

import { db } from "@/firebaseConfig";

const REQUEST_COLLECTION = "requests";
const VOLUNTEER_COLLECTION = "volunteer";

export const updateRequestStatus = async (requestId, newStatus) => {
    const requestRef = doc(db, REQUEST_COLLECTION, requestId);

    await runTransaction(db, async (transaction) => {
        const requestSnapshot = await transaction.get(requestRef);

        if (!requestSnapshot.exists()) {
            throw new Error("Request no longer exists");
        }

        const request = requestSnapshot.data();

        const updates = {
            status: newStatus,
            lastUpdated: new Date(),
        };

        // Remove volunteerId when a home request reaches checking
        if (request.type === "home" && newStatus === "checking") {
            updates.volunteerId = deleteField();
        }

        transaction.update(requestRef, updates);
    });
};

export const subscribeToRequests = (callback, onError) => {
    const requestsQuery = query(
        collection(db, REQUEST_COLLECTION),
        where("status", "in", ["packed", "prepared"]),
    );

    return onSnapshot(
        requestsQuery,
        (snapshot) => {
            const requests = snapshot.docs.map((item) => ({
                requestId: item.id,
                ...item.data(),
            }));

            callback(requests);
        },
        onError,
    );
};

export const subscribeToRequest = (requestId, callback, onError) => {
    if (!requestId) return () => {};

    return onSnapshot(
        doc(db, REQUEST_COLLECTION, requestId),
        (snapshot) => {
            if (!snapshot.exists()) {
                callback(null);
                return;
            }

            callback({
                requestId: snapshot.id,
                ...snapshot.data(),
            });
        },
        onError,
    );
};

// Accept a request safely using a Firestore transaction.
export const acceptRequest = async (requestId, volunteerId, acceptedStatus) => {
    const requestRef = doc(db, REQUEST_COLLECTION, requestId);

    const volunteerRef = doc(db, VOLUNTEER_COLLECTION, volunteerId);

    await runTransaction(db, async (transaction) => {
        const requestSnapshot = await transaction.get(requestRef);
        const volunteerSnapshot = await transaction.get(volunteerRef);

        if (!requestSnapshot.exists()) {
            throw new Error("Request no longer exists");
        }

        if (!volunteerSnapshot.exists()) {
            throw new Error("Volunteer profile not found");
        }

        const request = requestSnapshot.data();
        const volunteer = volunteerSnapshot.data();

        if (!["packed", "prepared"].includes(request.status)) {
            throw new Error("This request is no longer available");
        }

        if (request.volunteerId) {
            throw new Error(
                "This request has already been accepted by another volunteer",
            );
        }

        if (!volunteer.isOnline || volunteer.isBusy) {
            throw new Error("You are not available");
        }

        if (!acceptedStatus) {
            throw new Error("You must accept the request to proceed");
        }

        //Update request document
        transaction.update(requestRef, {
            status: acceptedStatus,
            volunteerId: volunteerId,
            lastUpdated: new Date(),
        });

        // Update volunteer document
        transaction.update(volunteerRef, {
            isOnline: false,
            isBusy: true,
            lastUpdated: new Date(),
        });
    });
};

export const updateVolunteerStatus = async (volunteerId, updates) => {
    await updateDoc(doc(db, VOLUNTEER_COLLECTION, volunteerId), {
        ...updates,
        lastUpdated: new Date(),
    });
};

export const finishVolunteerDelivery = async (
    requestId,
    volunteerId,
    newStatus,
) => {
    const requestRef = doc(db, REQUEST_COLLECTION, requestId);

    const volunteerRef = doc(db, VOLUNTEER_COLLECTION, volunteerId);

    await runTransaction(db, async (transaction) => {
        const requestSnapshot = await transaction.get(requestRef);
        const volunteerSnapshot = await transaction.get(volunteerRef);

        if (!requestSnapshot.exists()) {
            throw new Error("Request no longer exists");
        }

        if (!volunteerSnapshot.exists()) {
            throw new Error("Volunteer profile not found");
        }

        const request = requestSnapshot.data();

        const requestUpdates = {
            status: newStatus,
            lastUpdated: new Date(),
        };

        // Remove volunteerId when a home request reaches checking
        if (request.type === "home" && newStatus === "checking") {
            requestUpdates.volunteerId = deleteField();
        }

        // Update request document
        transaction.update(requestRef, requestUpdates);

        // Update volunteer document
        transaction.update(volunteerRef, {
            isOnline: true,
            isBusy: false,
            lastUpdated: new Date(),
        });
    });
};
