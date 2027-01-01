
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
    let unsubscribeCloud = null;
    let applyingCloudState = false;
    let lastCloudState = null;
    let isFirstSnapshot = true;
    let syncInProgress = false;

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

    // Show errors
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

                case "permission-denied":
                    message = "Firestore access was denied. Check your database rules.";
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

    // Google sign-in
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
            await auth.signInWithPopup(provider);
        } catch (error) {
            showError(error);

            if (button) {
                button.disabled = false;
                button.textContent = "Continue with Google";
            }
        }
    }

    // Collect local data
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

    // Compare two states
    function statesAreEqual(a, b) {
        return STORAGE_KEYS.every(function (key) {
            return (a[key] ?? null) === (b[key] ?? null);
        });
    }

    // Apply cloud data locally
    function applyCloudState(state) {
        applyingCloudState = true;

        try {
            STORAGE_KEYS.forEach(function (key) {
                if (
                    Object.prototype.hasOwnProperty.call(state, key)
                ) {
                    if (state[key] === null) {
                        localStorage.removeItem(key);
                    } else {
                        localStorage.setItem(key, state[key]);
                    }
                }
            });
        } finally {
            applyingCloudState = false;
        }
    }

    // Get user document
    function getUserDocument(user) {
        return db
            .collection("users")
            .doc(user.uid)
            .collection("evolia")
            .doc("state");
    }

    // Upload only changed local data
    async function syncLocalToCloud() {
        if (
            !currentUser ||
            !lastCloudState ||
            applyingCloudState ||
            syncInProgress
        ) {
            return;
        }

        const localState = collectLocalState();
        const changedData = {};

        STORAGE_KEYS.forEach(function (key) {
            if (
                (localState[key] ?? null) !==
                (lastCloudState[key] ?? null)
            ) {
                changedData[key] = localState[key] ?? null;
            }
        });

        if (Object.keys(changedData).length === 0) {
            return;
        }

        syncInProgress = true;

        try {
            const newState = {
                ...lastCloudState,
                ...changedData
            };

            await getUserDocument(currentUser).set({
                ...changedData,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }, {
                merge: true
            });

            lastCloudState = newState;

            console.log("Evolia: Local changes synced to cloud.");
        } catch (error) {
            console.error("Evolia cloud upload failed:", error);
        } finally {
            syncInProgress = false;
        }
    }

    // Listen for real-time cloud changes
    function startRealtimeSync(user) {
        if (unsubscribeCloud) {
            unsubscribeCloud();
            unsubscribeCloud = null;
        }

        lastCloudState = null;
        isFirstSnapshot = true;

        const docRef = getUserDocument(user);

        unsubscribeCloud = docRef.onSnapshot(
            async function (snapshot) {
                if (!currentUser || currentUser.uid !== user.uid) {
                    return;
                }

                if (!snapshot.exists) {
                    if (isFirstSnapshot) {
                        isFirstSnapshot = false;

                        try {
                            const localState = collectLocalState();

                            await docRef.set({
                                ...localState,
                                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                            });

                            lastCloudState = localState;
                        } catch (error) {
                            console.error("Initial cloud save failed:", error);
                        }
                    }

                    return;
                }

                const data = snapshot.data() || {};
                const remoteState = {};

                STORAGE_KEYS.forEach(function (key) {
                    remoteState[key] =
                        Object.prototype.hasOwnProperty.call(data, key)
                            ? data[key]
                            : null;
                });

                // First cloud load
                if (isFirstSnapshot) {
                    isFirstSnapshot = false;

                    const localState = collectLocalState();
                    const hadDifferentData = !statesAreEqual(
                        localState,
                        remoteState
                    );

                    applyCloudState(remoteState);
                    lastCloudState = remoteState;

                    if (hadDifferentData) {
                        console.log("Evolia: Cloud data loaded.");

                        // Refresh the page so existing app scripts
                        // display the downloaded data.
                        window.location.reload();
                    }

                    return;
                }

                if (!lastCloudState) {
                    lastCloudState = remoteState;
                    return;
                }

                const localState = collectLocalState();
                const mergedState = { ...localState };
                let remoteChangesFound = false;

                // Merge changes key by key.
                STORAGE_KEYS.forEach(function (key) {
                    const oldCloudValue = lastCloudState[key] ?? null;
                    const newCloudValue = remoteState[key] ?? null;
                    const localValue = localState[key] ?? null;

                    if (newCloudValue !== oldCloudValue) {
                        remoteChangesFound = true;

                        // Accept remote changes if this device
                        // has not changed that key locally.
                        if (localValue === oldCloudValue) {
                            mergedState[key] = newCloudValue;
                        }
                    }
                });

                lastCloudState = remoteState;

                if (remoteChangesFound) {
                    const mergedDiffersFromLocal = !statesAreEqual(
                        localState,
                        mergedState
                    );

                    if (mergedDiffersFromLocal) {
                        applyCloudState(mergedState);

                        console.log("Evolia: New cloud changes received.");

                        // Refresh app UI to display remote changes.
                        window.location.reload();
                        return;
                    }
                }

                // Upload local changes that were not overwritten.
                syncLocalToCloud().catch(function (error) {
                    console.error("Evolia sync error:", error);
                });
            },
            function (error) {
                console.error("Evolia real-time listener error:", error);
                showError(error);
            }
        );
    }

    // Authentication state
    auth.onAuthStateChanged(function (user) {
        currentUser = user;

        if (syncTimer) {
            clearInterval(syncTimer);
            syncTimer = null;
        }

        if (unsubscribeCloud) {
            unsubscribeCloud();
            unsubscribeCloud = null;
        }

        lastCloudState = null;
        isFirstSnapshot = true;

        if (!user) {
            setSignedOut();
            return;
        }

        setSignedIn(user);

        startRealtimeSync(user);

        // Check local changes frequently.
        // Cloud-to-device changes are received through onSnapshot.
        syncTimer = setInterval(function () {
            syncLocalToCloud().catch(function (error) {
                console.error("Evolia sync error:", error);
            });
        }, 700);
    });

    // Initialize
    addStyles();

})();
