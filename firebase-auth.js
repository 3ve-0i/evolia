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

    firebase.initializeApp(firebaseConfig);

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

    function addStyles() {
        const style = document.createElement("style");
        style.textContent = `
            .evolia-auth-panel {
                margin-top: 18px;
                padding: 12px;
                border: 1px solid #493568;
                border-radius: 10px;
                background: rgba(18, 16, 24, 0.42);
            }
            .evolia-auth-user {
                display: flex;
                align-items: center;
                gap: 9px;
                margin-bottom: 10px;
                min-width: 0;
            }
            .evolia-auth-avatar {
                width: 34px;
                height: 34px;
                border-radius: 50%;
                object-fit: cover;
                background: #493568;
            }
            .evolia-auth-name {
                color: #E7DDF5;
                font-size: 13px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .evolia-auth-email {
                color: #BDB4C9;
                font-size: 11px;
                margin-top: 2px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .evolia-auth-button {
                width: 100%;
                min-height: 40px;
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
            .evolia-auth-status {
                color: #BDB4C9;
                font-size: 11px;
                margin: 8px 0 0;
                text-align: center;
            }
            .evolia-auth-error {
                color: #D88A9A;
                font-size: 11px;
                line-height: 1.5;
                margin: 8px 0 0;
                text-align: center;
            }
        `;
        document.head.appendChild(style);
    }

    function createAuthPanel() {
        return document.getElementById("evoliaAuthPanel");
    }

    function setAuthPanelSignedOut() {
        const panel = createAuthPanel();
        if (!panel) return;

        panel.innerHTML = `
            <button type="button" class="evolia-auth-button" id="googleSignIn">
                Continue with Google
            </button>
            <p class="evolia-auth-status">Sign in to sync across devices</p>
        `;

        document.getElementById("googleSignIn").addEventListener("click", signInWithGoogle);
    }

    function setAuthPanelSignedIn(user) {
        const panel = createAuthPanel();
        if (!panel) return;

        const displayName = user.displayName || "Evolia Account";
        const email = user.email || "";
        const photo = user.photoURL
            ? `<img class="evolia-auth-avatar" src="${escapeHtml(user.photoURL)}" alt="">`
            : `<span class="evolia-auth-avatar" aria-hidden="true"></span>`;

        panel.innerHTML = `
            <div class="evolia-auth-user">
                ${photo}
                <div style="min-width:0">
                    <div class="evolia-auth-name">${escapeHtml(displayName)}</div>
                    <div class="evolia-auth-email">${escapeHtml(email)}</div>
                </div>
            </div>
            <button type="button" class="evolia-auth-button" id="googleSignOut">
                Sign Out
            </button>
        `;

        document.getElementById("googleSignOut").addEventListener("click", function () {
            auth.signOut();
        });
    }

    function escapeHtml(value) {
        const element = document.createElement("div");
        element.textContent = value;
        return element.innerHTML;
    }

    async function signInWithGoogle() {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });

        try {
            await auth.signInWithRedirect(provider);
        } catch (error) {
            showAuthError(error);
        }
    }

    function showAuthError(error) {
        const panel = createAuthPanel();
        if (!panel) return;

        const message = getAuthErrorMessage(error);
        const existing = panel.querySelector(".evolia-auth-error");
        if (existing) existing.remove();

        const errorElement = document.createElement("p");
        errorElement.className = "evolia-auth-error";
        errorElement.textContent = message;
        panel.appendChild(errorElement);
        console.error("Google sign-in failed:", error);
    }

    function getAuthErrorMessage(error) {
        switch (error && error.code) {
            case "auth/unauthorized-domain":
                return "This website domain is not authorized in Firebase. Add " +
                    window.location.hostname +
                    " under Authentication > Settings > Authorized domains.";
            case "auth/operation-not-allowed":
                return "Google sign-in is not enabled in Firebase Authentication.";
            case "auth/network-request-failed":
                return "A network error occurred. Check your internet connection.";
            case "auth/popup-blocked":
            case "auth/popup-closed-by-user":
                return "The sign-in window was blocked or closed.";
            case "auth/invalid-api-key":
                return "Firebase API key is invalid or missing.";
            case "auth/invalid-credential":
                return "Google OAuth credentials are invalid or not configured.";
            case "auth/configuration-not-found":
                return "Authentication configuration was not found in the Firebase project.";
            case "auth/redirect-cancelled-by-user":
                return "Google sign-in was cancelled.";
            case "auth/redirect-operation-pending":
                return "A sign-in operation is already in progress. Reload and try again.";
            default:
                return "Google sign-in failed (" +
                    (error && error.code ? error.code : "unknown-error") +
                    "). Please try again.";
        }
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
        STORAGE_KEYS.forEach(function (key) {
            if (Object.prototype.hasOwnProperty.call(state, key)) {
                localStorage.setItem(key, state[key]);
            }
        });
        applyingCloudState = false;
    }

    async function syncCloudToUser(user) {
        const docRef = db.collection("users").doc(user.uid).collection("evolia").doc("state");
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
            return;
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
        }, { merge: true });
    }

    auth.getRedirectResult().catch(function (error) {
        showAuthError(error);
    });

    auth.onAuthStateChanged(async function (user) {
        currentUser = user;

        if (!user) {
            setAuthPanelSignedOut();
            if (syncTimer) {
                window.clearInterval(syncTimer);
                syncTimer = null;
            }
            return;
        }

        setAuthPanelSignedIn(user);

        try {
            await syncCloudToUser(user);
        } catch (error) {
            console.error("Could not load Evolia cloud data:", error);
        }

        if (syncTimer) {
            window.clearInterval(syncTimer);
        }

        syncTimer = window.setInterval(function () {
            syncLocalToCloud().catch(function (error) {
                console.error("Could not sync Evolia cloud data:", error);
            });
        }, 3000);
    });

    window.addEventListener("beforeunload", function () {
        if (!currentUser) return;
        syncLocalToCloud().catch(function () {});
    });

    addStyles();
})();
