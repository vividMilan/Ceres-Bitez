import { GeoPoint, Timestamp } from "firebase/firestore";

export type RequestType = "home" | "student";

export type RequestStatus =
    | "packed"
    | "prepared"
    | "rv-accepted"
    | "r-picked-up"
    | "checking"
    | "nv-accepted"
    | "n-picked-up"
    | "v-accepted"
    | "picked"
    | "delivered"
    | "h-delivered";

export interface NGO {
    imageUrl: string;
    location: GeoPoint;
    name: string;
}

export interface Home {
    address: string;
    city: string;
    homeId: string;
    location: GeoPoint;
    name: string;
    qty: number;
}

export interface RestaurantDetails {
    id: string;
    image: string;
    name: string;
}

export interface Restaurant {
    createdAt: Timestamp;
    email: string;
    imageUrl: string;
    location: GeoPoint;
    mobile: string;
    name: string;
    role: string;
}

export interface SelectedFood {
    id: string;
    imageUrl: string;
    name: string;
    createdAt: Timestamp;
    notSuitableAt: Timestamp;
    quantity: number;
    restuarantId: string;
    unitPrice: number;
    vegNonVeg: "Veg" | "Non-Veg";
}

export interface DeliveryRequest {
    requestId: string;

    NGO?: NGO;
    home?: Home;

    restaurantDetails: RestaurantDetails;
    restuarant: Restaurant;

    selectedFood: SelectedFood;

    createdAt: Timestamp;
    date: Timestamp;
    description: string;

    type: RequestType;
    status: RequestStatus;

    volunteerId?: string | null;
    veg: boolean;
}
