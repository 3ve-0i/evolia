
(function () {
    "use strict";

    const firebaseConfig = {
        apiKey: "AIzaSyA3GkOE2AzoW44Dm53iCFEYghETxywaKrU",
        authDomain: "evolia-d143e.firebaseapp.com",
        projectId: "evolia-d143e",
        storageBucket: "evolia-d143e.firebasestorage.app",
        messagingSenderId: "1065176259578",
        appId: "1:1065176259578:web:1dc5c6f2a1bb2fa233a243",
        measurementId: "G-RFD03QL93X"
    };

    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }

    const auth = firebase.auth();
    const db = firebase.firestore();

    const STORAGE_KEYS = [
        "evoliaTasks",
        "evoliaHistory",
        "evoliaCurrentDay",
        "evoliaDeletedCurrentHistoryDate",
        "evoliaGoals",
        "evoliaGoalCategories",
        "evoliaGoalNotes"
    ];

    let currentUser = null;
    let syncTimer = null;
    let applyingCloudState = false;

    function getPanel() {
        return document.getElementById("evoliaAuthPanel");
    }

    function addStyles() {
        const style = document.createElement("style");

        style.textContent = `
            .evolia-auth-user {
                display: flex;
                align-items: center;
                gap: 12px;
                margin-bottom: 14px;
                min-width: 0;
            }

            .evolia-auth-avatar {
                width: 44px;
                height: 44px;
                flex: 0 0 44px;
                border-radius: 50%;
                object-fit: cover;
                background: #493568;
            }

            .evolia-auth-name {
                color: #E7DDF5;
                font-weight: bold;
            }

            .evolia-auth-email,
            .evolia-auth-status {
                color: #BDB4C9;
                font-size: 13px;
                margin-top: 5px;
                overflow-wrap: anywhere;
            }

            .evolia-auth-button {
                width: 100%;
                min-height: 44px;
                padding: 10px 16px;
                border: 1px solid #493568;
                border-radius: 8px;
                background: #493568;
                color: #E7DDF5;
                cursor: pointer;
                font-weight: bold;
            }

            .evolia-auth-button:hover {
                background: #9670CC;
            }

            .evolia-auth-success {
                color: #9BD6B0;
                font-size: 13px;
                margin: 10px 0;
            }

            .evolia-auth-error {
                color: #D88A9A;
                font-size: 13px;
                line-height: 1.5;
                margin: 10px 0 0;
            }
        `;

        document.head.appendChild(style);
    }

    function escapeHtml(value) {
        const element = document.createElement("div");
        element.textContent = value || "";
        return element.innerHTML;
    }

    function setSignedOut() {
        const panel = getPanel();
        if (!panel) return;

        panel.innerHTML = `
            <button type="button" class="evolia-auth-button" id="googleSignIn">
                Continue with Google
            </button>
            <p class="evolia-auth-status">
                Sign in to sync your tasks and goals across devices.
            </p>
        `;

        document.getElementById("googleSignIn")
            .addEventListener("click", signInWithGoogle);
    }

    function setSignedIn(user) {
        const panel = getPanel();
        if (!panel) return;

        const name = escapeHtml(user.displayName || "Evolia Account");
        const email = escapeHtml(user.email || "");

        let avatar;

        if (user.photoURL) {
            avatar = `
                <img
                    class="evolia-auth-avatar"
                    src="${escapeHtml(user.photoURL)}"
                    alt="Profile picture"
                >
            `;
        } else {
            avatar = `
                <div class="evolia-auth-avatar"></div>
            `;
        }

        panel.innerHTML = `
            <div class="evolia-auth-user">
                ${avatar}
                <div style="min-width:0">
                    <div class="evolia-auth-name">${name}</div>
                    <div class="evolia-auth-email">${email}</div>
                </div>
            </div>

            <p class="evolia-auth-success">
                ✓ Signed in successfully!
            </p>

            <button
                type="button"
                class="evolia-auth-button"
                id="googleSignOut"
            >
                Sign Out
            </button>
        `;

        document.getElementById("googleSignOut")
            .addEventListener("click", function () {
                auth.signOut().catch(showError);
            });
    }

    async function signInWithGoogle() {
        const provider = new firebase.auth.GoogleAuthProvider();

        provider.setCustomParameters({
            prompt: "select_account"
        });

        try {
            await auth.signInWithRedirect(provider);
        } catch (error) {
            showError(error);
        }
    }

    function showError(error) {
        console.error("Firebase Authentication Error:", error);

        const panel = getPanel();
        if (!panel) return;

        let message = "Sign in failed. Please try again.";

        if (error && error.code === "auth/unauthorized-domain") {
            message = "This website domain is not authorized in Firebase.";
        } else if (error && error.code === "auth/operation-not-allowed") {
            message = "Google sign-in is not enabled in Firebase.";
        } else if (error && error.code === "auth/network-request-failed") {
            message = "Check your internet connection and try again.";
        }

        const errorElement = document.createElement("p");
        errorElement.className = "evolia-auth-error";
        errorElement.textContent = message;

        panel.appendChild(errorElement);
    }

    function collectLocalState() {
        const state = {};

        STORAGE_KEYS.forEach(function (key) {
            const value = localStorage.getItem(key);

            if (value !== null) {
                state[key] = value;
            }
        });

        return state;
    }

    function applyCloudState(state) {
        applyingCloudState = true;

        try {
            STORAGE_KEYS.forEach(function (key) {
                if (
                    Object.prototype.hasOwnProperty.call(state, key)
                ) {
                    localStorage.setItem(key, state[key]);
                }
            });
        } finally {
            applyingCloudState = false;
        }
    }

    async function syncCloudToUser(user) {
        const docRef = db
            .collection("users")
            .doc(user.uid)
            .collection("evolia")
            .doc("state");

        const snapshot = await docRef.get();

        if (!snapshot.exists) {
            await docRef.set({
                ...collectLocalState(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            return;
        }

        const appliedKey = "evoliaCloudApplied:" + user.uid;

        if (sessionStorage.getItem(appliedKey) !== "true") {
            applyCloudState(snapshot.data());

            sessionStorage.setItem(appliedKey, "true");

            window.location.reload();
        }
    }

    async function syncLocalToCloud() {
        if (!currentUser || applyingCloudState) return;

        const docRef = db
            .collection("users")
            .doc(currentUser.uid)
            .collection("evolia")
            .doc("state");

        await docRef.set({
            ...collectLocalState(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, {
            merge: true
        });
    }

    auth.getRedirectResult().catch(showError);

    auth.onAuthStateChanged(async function (user) {
        currentUser = user;

        if (!user) {
            setSignedOut();

            if (syncTimer) {
                window.clearInterval(syncTimer);
                syncTimer = null;
            }

            return;
        }

        setSignedIn(user);

        try {
            await syncCloudToUser(user);
        } catch (error) {
            console.error("Could not load cloud data:", error);
        }

        if (syncTimer) {
            window.clearInterval(syncTimer);
        }

        syncTimer = window.setInterval(function () {
            syncLocalToCloud().catch(function (error) {
                console.error("Cloud sync failed:", error);
            });
        }, 3000);
    });

    window.addEventListener("beforeunload", function () {
        if (currentUser) {
            syncLocalToCloud().catch(function () {});
        }
    });

    addStyles();
})();
