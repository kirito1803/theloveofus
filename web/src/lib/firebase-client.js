
import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    connectAuthEmulator,
    browserSessionPersistence,
    setPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getFirestore,
    connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    CLOUD_CONFIG,
    EMULATOR_CONFIG,
    EMULATOR_ENDPOINTS,
    USERNAME_DOMAIN
} from "./firebase-config.js";


export { USERNAME_DOMAIN };


let initialization;


/* =========================================================
   01. Environment selection
   ========================================================= */

export function getBackendMode() {

    const url = new URL(window.location.href);

    const requestedMode =
        url.searchParams.get("backend");

    const isLocalhost = [

        "localhost",
        "127.0.0.1",
        "[::1]"

    ].includes(url.hostname);


    // Emulator is explicitly requested and only allowed locally.

    if (requestedMode === "emulator") {

        if (!isLocalhost) {

            throw new Error(
                "Emulator chỉ được sử dụng trên localhost."
            );

        }

        return "emulator";

    }


    // Cloud is the default environment.

    return "cloud";

}


/* =========================================================
   02. Username / Email normalization
   ========================================================= */

export function usernameToEmail(username) {

    const normalized = String(username ?? "")
        .trim()
        .toLowerCase();


    // Allow direct email login.

    if (normalized.includes("@")) {

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {

            throw new Error(
                "Username hoặc email không hợp lệ."
            );

        }

        return normalized;

    }


    // Convert username to internal email.

    if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(normalized)) {

        throw new Error(
            "Username phải gồm 3–32 ký tự: chữ cái, số, _ hoặc -."
        );

    }

    return `${normalized}@${USERNAME_DOMAIN}`;

}


/* =========================================================
   03. Configuration validation
   ========================================================= */

function validateCloudConfig(config) {

    const requiredFields = [

        "apiKey",
        "authDomain",
        "projectId",
        "appId"

    ];


    for (const key of requiredFields) {

        const value = config[key];

        if (
            typeof value !== "string"
            || !value.trim()
            || value.includes("YOUR_")
        ) {

            throw new Error(
                `Firebase Cloud chưa được cấu hình: ${key}`
            );

        }

    }


    if (config.projectId.startsWith("demo-")) {

        throw new Error(
            "Cloud không được sử dụng demo project."
        );

    }

}


/* =========================================================
   04. Firebase initialization
   ========================================================= */

async function initializeFirebase() {

    const mode = getBackendMode();

    const isEmulator = mode === "emulator";


    const config = isEmulator
        ? EMULATOR_CONFIG
        : CLOUD_CONFIG;


    if (!isEmulator) {

        validateCloudConfig(config);

    }


    // Initialize Firebase with the selected configuration.

    const app = initializeApp(config);


    /* Authentication */

    const auth = getAuth(app);

    if (isEmulator) {

        connectAuthEmulator(

            auth,

            EMULATOR_ENDPOINTS.auth

        );

    }


    /* Firestore */

    const db = getFirestore(app);

    if (isEmulator) {

        connectFirestoreEmulator(

            db,

            EMULATOR_ENDPOINTS.firestoreHost,

            EMULATOR_ENDPOINTS.firestorePort

        );

    }


    /* Authentication persistence */

    await setPersistence(

        auth,

        browserSessionPersistence

    );


    await auth.authStateReady();


    console.info("[FIREBASE] Initialized", {

        mode,

        projectId: config.projectId

    });


    return {

        app,

        auth,

        db,

        mode,

        projectId: config.projectId

    };

}


/* =========================================================
   05. Shared client instance
   ========================================================= */

export function getFirebaseClient() {

    if (!initialization) {

        initialization = initializeFirebase();

    }

    return initialization;

}
