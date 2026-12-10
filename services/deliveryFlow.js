export const getAcceptedStatus = (request) => {
    if (request.type === "home") {
        if (request.status === "packed") return "rv-accepted";
        if (request.status === "prepared") return "nv-accepted";
    }

    if (request.type === "student" && request.status === "packed") {
        return "v-accepted";
    }

    return null;
};

export const getDeliveryDestination = (request) => {
    if (!request) return null;

    if (request.type === "home") {
        switch (request.status) {
            case "rv-accepted":
                return request.restuarant?.location;
            case "r-picked-up":
                return request.NGO?.location;
            case "nv-accepted":
                return request.NGO?.location;
            case "n-picked-up":
                return request.home?.location;

            default:
                return null;
        }
    }

    if (request.type === "student") {
        switch (request.status) {
            case "v-accepted":
                return request.restuarant?.location;

            case "picked":
                return request.student?.location;

            default:
                return null;
        }
    }

    return null;
};

export const getNextStatus = (request) => {
    if (!request) return null;

    const transitions = {
        home: {
            "rv-accepted": "r-picked-up",
            "r-picked-up": "checking",
            "nv-accepted": "n-picked-up",
            "n-picked-up": "delivered",
        },

        student: {
            "v-accepted": "picked",
            picked: "delivered",
        },
    };

    return transitions[request.type]?.[request.status] ?? null;
};

// The volunteer's delivery stage ends at checking or delivered.
export const isVolunteerTripFinished = (status) => {
    return ["checking", "delivered"].includes(status);
};

export const getArrivalPrompt = (request) => {
    const prompts = {
        "rv-accepted": {
            title: "Pickup Confirmation",
            message: "Have you picked up the food from the restaurant?",
        },

        "r-picked-up": {
            title: "Drop-off Confirmation",
            message: "Has the NGO collected the food?",
        },

        "nv-accepted": {
            title: "Pickup Confirmation",
            message: "Have you picked up the food from the NGO?",
        },

        "n-picked-up": {
            title: "Delivery Confirmation",
            message: "Have you delivered the food to the home?",
        },

        "v-accepted": {
            title: "Pickup Confirmation",
            message: "Have you picked up the food from the restaurant?",
        },

        picked: {
            title: "Delivery Confirmation",
            message: "Have you delivered the food to the student?",
        },
    };

    return (
        prompts[request?.status] ?? {
            title: "Delivery Confirmation",
            message: "Have you completed this delivery stage?",
        }
    );
};
