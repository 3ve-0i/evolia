
(function () {
    "use strict";

    // Firebase Configuration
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

    // Get authentication panel
    function getPanel() {
        return document.getElementById("evoliaAuthPanel");
    }

    // Add styles
    function addStyles() {
        const style = document.createElement("style");

        style.textContent = `
            .evolia-auth-user {
                display: flex;
                align-items: center;
                gap: 12px;
                margin-bottom: 14px;
            }

            .evolia-auth-avatar {
                width: 44px;
                height: 44px;
                border-radius: 50%;
                object-fit: cover;
                background: #493568;
                flex-shrink: 0;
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

            .evolia-auth-button:disabled {
                opacity: 0.6;
                cursor: wait;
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
                margin-top: 10px;
            }
        `;

        document.head.appendChild(style);
    }

    // Escape HTML
    function escapeHtml(value) {
        const element = document.createElement("div");
        element.textContent = value || "";
        return element.innerHTML;
    }

    // Display errors
    function showError(error) {
        console.error("Firebase Error:", error);

        const panel = getPanel();
        if (!panel) return;

        let message = "Something went wrong. Please try again.";

        if (error && error.code) {
            switch (error.code) {
                case "auth/popup-blocked":
                    message = "Your browser blocked the Google sign-in window.";
                    break;

                case "auth/popup-closed-by-user":
                    message = "The sign-in window was closed before completion.";
                    break;

                case "auth/unauthorized-domain":
                    message = "This website domain is not authorized in Firebase.";
                    break;

                case "auth/operation-not-allowed":
                    message = "Google sign-in is not enabled in Firebase.";
                    break;

                case "auth/network-request-failed":
                    message = "Please check your internet connection.";
                    break;

                case "auth/account-exists-with-different-credential":
                    message = "An account already exists with a different sign-in method.";
                    break;
            }
        }

        let errorElement = panel.querySelector(".evolia-auth-error");

        if (!errorElement) {
            errorElement = document.createElement("p");
            errorElement.className = "evolia-auth-error";
            panel.appendChild(errorElement);
        }

        errorElement.textContent = message;
    }

    // Signed-out interface
    function setSignedOut() {
        const panel = getPanel();
        if (!panel) return;

        panel.innerHTML = `
            <button
                type="button"
                class="evolia-auth-button"
                id="googleSignIn"
            >
                Continue with Google
            </button>

            <p class="evolia-auth-status">
                Sign in to sync your tasks and goals across devices.
            </p>
        `;

        document
            .getElementById("googleSignIn")
            .addEventListener("click", signInWithGoogle);
    }

    // Signed-in interface
    function setSignedIn(user) {
        const panel = getPanel();
        if (!panel) return;

        const name = escapeHtml(user.displayName || "Evolia Account");
        const email = escapeHtml(user.email || "");

        const avatar = user.photoURL
            ? `<img
                    class="evolia-auth-avatar"
                    src="${escapeHtml(user.photoURL)}"
                    alt="Profile picture"
               >`
            : `<div class="evolia-auth-avatar"></div>`;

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

        document
            .getElementById("googleSignOut")
            .addEventListener("click", async function () {
                try {
                    await auth.signOut();
                } catch (error) {
                    showError(error);
                }
            });
    }

    // Google sign-in using popup
    async function signInWithGoogle() {
        const button = document.getElementById("googleSignIn");

        if (button) {
            button.disabled = true;
            button.textContent = "Connecting...";
        }

        const provider = new firebase.auth.GoogleAuthProvider();

        provider.setCustomParameters({
            prompt: "select_account"
        });

        try {
            const result = await auth.signInWithPopup(provider);

            console.log("Google sign-in successful:", result.user);

            currentUser = result.user;
            setSignedIn(result.user);

        } catch (error) {
            showError(error);

            if (button) {
                button.disabled = false;
                button.textContent = "Continue with Google";
            }
        }
    }

    // Read local data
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

    // Apply cloud data to local storage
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

    // Load data from Firestore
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

    // Upload local data to Firestore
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

    // Listen for authentication changes
    auth.onAuthStateChanged(async function (user) {
        currentUser = user;

        if (!user) {
            setSignedOut();

            if (syncTimer) {
                clearInterval(syncTimer);
                syncTimer = null;
            }

            return;
        }

        setSignedIn(user);

        try {
            await syncCloudToUser(user);
        } catch (error) {
            console.error("Cloud loading error:", error);
        }

        if (syncTimer) {
            clearInterval(syncTimer);
        }

        syncTimer = setInterval(function () {
            syncLocalToCloud().catch(function (error) {
                console.error("Cloud sync error:", error);
            });
        }, 3000);
    });

    // Initialize
    addStyles();

})();
